/**
 * Membership and Stripe subscriptions (decision 0034).
 *
 * - Web checkout (Stripe Checkout) and Stripe's customer portal for cancel and card changes: no in-app purchase.
 * - Prices are found by lookup key and created the first time they're needed: founders $19/month
 *   (noskov_founders_monthly), standard $29/month (noskov_standard_monthly). New subscriptions use the plan in
 *   app_meta 'price_plan' (founders until the coach switches it); people keep the price they signed up with.
 * - Access: the family and coaches free; comped by a coach; a live subscription; or within the free days from their
 *   invite (7 without one). People the coach added by hand before billing don't need to pay unless they subscribe.
 *   Nothing locks unless BILLING_REQUIRED=1, except people from the no-card group link (decision 0048): they are free
 *   until the challenge's trial date and locked from that day unless they added a card.
 * - A membership pause pauses billing (pause_collection) until the pause ends.
 *
 * Replit Secrets: STRIPE_SECRET_KEY (sk_test_… first), STRIPE_WEBHOOK_SECRET (whsec_…), optional BILLING_REQUIRED.
 */
import Stripe from 'stripe';
import { sql } from '@workspace/fitness-db';
import { lastFreeDay } from '@workspace/fitness-core';
import type { User } from './accounts';
import { InputError } from './logging';
import { GROUP_ID } from './data';
import { challengeTrialOf } from './challenge';
import { restore } from './archive';
import { logger } from '../lib/logger';
import { notifyOwner } from './email';

const env = process.env;
let client: Stripe | null = null;
export const billingEnabled = () => !!env.STRIPE_SECRET_KEY;
const stripe = () => {
  if (!env.STRIPE_SECRET_KEY) throw new InputError("Payments aren't set up yet.", 503);
  return (client ??= new Stripe(env.STRIPE_SECRET_KEY));
};

export const PLANS = {
  founders: { lookupKey: 'noskov_founders_monthly', cents: 1900, label: 'Founding member, $19 a month' },
  standard: { lookupKey: 'noskov_standard_monthly', cents: 2900, label: '$29 a month' },
} as const;
type Plan = keyof typeof PLANS;
const DEFAULT_FREE_DAYS = 7;
const DAY = 86400000;

/**
 * Stripe ids from test mode don't exist in live mode (and back). The first time the server runs with a key of the other
 * mode, it forgets every stored Stripe customer/subscription once (comps, notes and free days stay), so checkout and the
 * portal make fresh live customers instead of failing with "No such customer". The mode last seen is in app_meta 'stripe_mode'.
 */
let modeChecked: Promise<void> | null = null;
export function stripeModeOf(key: string | undefined): 'live' | 'test' | null {
  if (!key) return null;
  return /^(sk|rk)_live_/.test(key) ? 'live' : 'test';
}
function ensureStripeMode(): Promise<void> {
  const mode = stripeModeOf(env.STRIPE_SECRET_KEY);
  if (!mode) return Promise.resolve();
  modeChecked ??= (async () => {
    const [r] = await sql`SELECT value FROM app_meta WHERE key = 'stripe_mode'`;
    const before = (r?.value as string | undefined) ?? 'test';
    if (before !== mode) {
      const gone = await sql`UPDATE memberships SET stripe_customer_id = NULL, stripe_subscription_id = NULL, status = NULL, plan = NULL,
        trial_end = NULL, period_end = NULL, cancel_at_period_end = false, updated_at = now()
        WHERE stripe_customer_id IS NOT NULL OR stripe_subscription_id IS NOT NULL`;
      logger.info({ from: before, to: mode, cleared: gone.count }, 'Stripe mode changed: cleared old Stripe ids');
    }
    await sql`INSERT INTO app_meta (key, value) VALUES ('stripe_mode', ${mode}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  })().catch((err) => { modeChecked = null; throw err; });
  return modeChecked;
}

export async function currentPlan(): Promise<Plan> {
  const [r] = await sql`SELECT value FROM app_meta WHERE key = 'price_plan'`;
  return r?.value === 'standard' ? 'standard' : 'founders';
}

/** The Stripe price for a plan, made (with its product) the first time. */
async function priceId(plan: Plan): Promise<string> {
  const s = stripe(), p = PLANS[plan];
  const found = await s.prices.list({ lookup_keys: [p.lookupKey], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const products = await s.products.search({ query: "metadata['app']:'noskov-membership'", limit: 1 });
  const product = products.data[0] ?? await s.products.create({ name: 'Noskov Fitness membership', metadata: { app: 'noskov-membership' } });
  const price = await s.prices.create({ product: product.id, currency: 'usd', unit_amount: p.cents, recurring: { interval: 'month' }, lookup_key: p.lookupKey, nickname: p.label });
  return price.id;
}

type Row = { athlete_id: string; stripe_customer_id: string | null; stripe_subscription_id: string | null; status: string | null; plan: string | null; trial_end: Date | null; period_end: Date | null; cancel_at_period_end: boolean; comped: boolean; comp_note: string | null };

export type Membership = {
  state: 'family' | 'comped' | 'subscribed' | 'past_due' | 'free' | 'added' | 'ended';
  label: string; detail: string; daysLeft: number | null; locked: boolean; canSubscribe: boolean; canManage: boolean; price: string; compNote: string | null;
  /** Console: what they pay now each month, in cents (0 during a Stripe trial, when paused, comped or free). */
  monthlyCents: number;
  /** Console: subscribed but still in the free days (Stripe trial). */
  trialing: boolean;
  /** Free through a challenge until this date (billing starts that day). */
  trialUntil?: string | null;
  /** Free without a card through the group link (decision 0048): the day billing would start. Null once they add a card. */
  offerUntil?: string | null;
};

const niceDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

/** What someone's membership is now, in words, and whether the app is locked for them. */
export async function membershipOf(athleteId: string, now = new Date()): Promise<Membership> {
  await ensureStripeMode();
  const [a] = await sql`SELECT a.is_coach, a.joined_at, a.archived_at, i.trial_days, oc.trial_until::text AS offer_until,
      EXISTS (SELECT 1 FROM group_members gm WHERE gm.athlete_id = a.id AND gm.group_id = ${GROUP_ID}) AS family
    FROM athletes a LEFT JOIN invites i ON i.code = a.invited_by
      LEFT JOIN invites o ON o.code = a.offer_code LEFT JOIN challenges oc ON oc.id = o.challenge_id WHERE a.id = ${athleteId}`;
  const [m] = await sql`SELECT * FROM memberships WHERE athlete_id = ${athleteId}` as unknown as [Row | undefined];
  const plan = await currentPlan();
  const price = PLANS[(m?.plan as Plan) ?? plan]?.label ?? PLANS[plan].label;
  const required = env.BILLING_REQUIRED === '1';
  const base = { daysLeft: null, locked: false, canSubscribe: false, canManage: !!m?.stripe_customer_id && billingEnabled(), price, compNote: m?.comp_note ?? null, monthlyCents: 0, trialing: false };
  if (a?.is_coach || a?.family) return { ...base, state: 'family', label: a?.is_coach ? 'Coach' : 'Family', detail: 'No payment needed.' };
  // Archived by a coach (decision 0069): closed until they pay again (or a coach brings them back), whatever else they had.
  if (a?.archived_at && !['trialing', 'active', 'past_due', 'unpaid'].includes(m?.status ?? '')) return { ...base, state: 'ended', label: 'Your membership has ended',
    detail: `Your workouts and results are saved. Subscribe to pick up where you left off: ${price.replace(/^Founding member, /, '')}.`, locked: true, canSubscribe: billingEnabled() };
  if (m?.comped && !a?.archived_at) return { ...base, state: 'comped', label: 'On the house', detail: m.comp_note ? `Comped by your coach: ${m.comp_note}` : 'Comped by your coach. No payment needed.' };
  if (m?.status === 'trialing' || m?.status === 'active') {
    const when = m.status === 'trialing' && m.trial_end ? `Free until ${niceDate(m.trial_end)}, then ${price.replace(/^Founding member, /, '')}.` : m.period_end ? `${m.cancel_at_period_end ? 'Ends' : 'Renews'} on ${niceDate(m.period_end)}.` : '';
    const cents = PLANS[(m.plan as Plan) ?? plan]?.cents ?? PLANS[plan].cents;
    return { ...base, state: 'subscribed', label: price, detail: `${when}${m.cancel_at_period_end ? ' You cancelled; you keep access until then.' : ''}`.trim(),
      monthlyCents: m.status === 'active' && !m.cancel_at_period_end ? cents : 0, trialing: m.status === 'trialing' };
  }
  if (m?.status === 'past_due' || m?.status === 'unpaid') return { ...base, state: 'past_due', label: 'Payment problem', detail: 'Your last payment didn\'t go through. Update your card to keep training.', locked: !!a?.archived_at };
  if (m?.status === 'paused') return { ...base, state: 'subscribed', label: price, detail: 'Billing is paused with your membership.' };
  // Came through the no-card group link (decision 0048): free until midnight (New York) when billing would start, then
  // locked until they subscribe, whatever BILLING_REQUIRED says. Never locked while there is no way to pay.
  const offerUntil = a?.offer_until as string | null | undefined;
  if (offerUntil) {
    const amount = price.replace(/^Founding member, /, '');
    const left = Math.ceil((Date.parse(`${offerUntil}T05:00:00Z`) - now.getTime()) / DAY);
    const day = (d: string) => niceDate(new Date(`${d}T12:00:00Z`));
    if (left > 0) return { ...base, state: 'free', label: `Free until ${day(lastFreeDay(offerUntil))}`, detail: `No card needed. To keep training from ${day(offerUntil)}, add a card any time: ${amount}.`,
      daysLeft: left, canSubscribe: billingEnabled(), trialUntil: offerUntil, offerUntil };
    return { ...base, state: 'ended', label: 'Free days are over', detail: `Subscribe to keep training with your pod: ${amount}.`, locked: required || billingEnabled(), canSubscribe: billingEnabled() };
  }
  // Joined through a challenge (decision 0041): free until its trial date, whatever day they joined.
  const until = await challengeTrialOf(athleteId);
  if (until) {
    const left = Math.max(1, Math.ceil((Date.parse(`${until}T05:00:00Z`) - now.getTime()) / DAY));
    const last = new Date(Date.parse(`${until}T12:00:00Z`) - DAY);
    return { ...base, state: 'free', label: `Free until ${niceDate(last)}`, detail: `Then ${price.replace(/^Founding member, /, '')} unless you cancel.`, daysLeft: left, canSubscribe: billingEnabled(), trialUntil: until };
  }
  if (a?.joined_at) {
    const days = (a.trial_days as number | null) ?? DEFAULT_FREE_DAYS;
    const left = Math.ceil((new Date(a.joined_at).getTime() + days * DAY - now.getTime()) / DAY);
    if (left > 0) return { ...base, state: 'free', label: `${left} free day${left === 1 ? '' : 's'} left`, detail: `Subscribe any time; you keep your free days.`, daysLeft: left, canSubscribe: billingEnabled() };
    return { ...base, state: 'ended', label: 'Free days are over', detail: `Subscribe to keep training with your pod: ${price.replace(/^Founding member, /, '')}.`, locked: required, canSubscribe: billingEnabled() };
  }
  return { ...base, state: 'added', label: 'Added by your coach', detail: 'No payment needed.', canSubscribe: false };
}

async function customerFor(user: User): Promise<string> {
  await ensureStripeMode();
  const [m] = await sql`SELECT stripe_customer_id FROM memberships WHERE athlete_id = ${user.id}`;
  if (m?.stripe_customer_id) return m.stripe_customer_id as string;
  const [a] = await sql`SELECT email FROM athletes WHERE id = ${user.id}`;
  const c = await stripe().customers.create({ name: user.name, ...(a?.email ? { email: a.email as string } : {}), metadata: { athleteId: user.id } });
  await sql`INSERT INTO memberships (athlete_id, stripe_customer_id) VALUES (${user.id}, ${c.id})
    ON CONFLICT (athlete_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id, updated_at = now()`;
  return c.id;
}

/** A Stripe Checkout page for the current plan; free days left carry over as the trial. */
export async function checkout(user: User, base: string, opts: { successPath?: string; cancelPath?: string } = {}): Promise<{ url: string }> {
  const m = await membershipOf(user.id);
  if (!m.canSubscribe && m.state !== 'ended') throw new InputError(m.state === 'subscribed' ? "You're already subscribed." : 'No payment needed.');
  const plan = await currentPlan();
  const until = m.trialUntil ? Math.floor(Date.parse(`${m.trialUntil}T05:00:00Z`) / 1000) : null;
  const trialEnd = until && until > Date.now() / 1000 + 2 * 86400 + 3600 ? until : null;
  const session = await stripe().checkout.sessions.create({
    mode: 'subscription', customer: await customerFor(user), client_reference_id: user.id,
    line_items: [{ price: await priceId(plan), quantity: 1 }],
    // A challenge's trial ends on a fixed date (Stripe needs it at least 2 days ahead); otherwise free days left carry over.
    subscription_data: { metadata: { athleteId: user.id, plan }, ...(trialEnd ? { trial_end: trialEnd } : m.daysLeft && m.daysLeft > 0 ? { trial_period_days: m.daysLeft } : {}) },
    allow_promotion_codes: true,
    success_url: `${base}${opts.successPath ?? '/app/membership?done=1'}`, cancel_url: `${base}${opts.cancelPath ?? '/app/membership'}`,
  });
  return { url: session.url! };
}

/** Stripe's customer portal: cancel, change card, invoices. */
export async function portal(user: User, base: string): Promise<{ url: string }> {
  await ensureStripeMode();
  const [m] = await sql`SELECT stripe_customer_id FROM memberships WHERE athlete_id = ${user.id}`;
  if (!m?.stripe_customer_id) throw new InputError("You don't have a subscription yet.");
  const s = await stripe().billingPortal.sessions.create({ customer: m.stripe_customer_id as string, return_url: `${base}/app/membership` });
  return { url: s.url };
}

/** Keeps our copy of a subscription in step (webhooks). */
async function saveSubscription(sub: Stripe.Subscription) {
  const athleteId = sub.metadata?.athleteId
    ?? ((await sql`SELECT athlete_id FROM memberships WHERE stripe_customer_id = ${typeof sub.customer === 'string' ? sub.customer : sub.customer.id}`)[0]?.athlete_id as string | undefined);
  // Also when the account was deleted: Stripe still reports the subscription it just ended.
  if (!athleteId || !(await sql`SELECT 1 FROM athletes WHERE id = ${athleteId}`).length) { logger.warn({ sub: sub.id }, 'stripe subscription without an athlete'); return; }
  const item = sub.items?.data?.[0];
  const periodEnd = item?.current_period_end ?? null;
  const status = sub.pause_collection ? 'paused' : sub.status;
  await sql`INSERT INTO memberships (athlete_id, stripe_customer_id, stripe_subscription_id, status, plan, trial_end, period_end, cancel_at_period_end)
    VALUES (${athleteId}, ${typeof sub.customer === 'string' ? sub.customer : sub.customer.id}, ${sub.id}, ${status}, ${sub.metadata?.plan ?? null},
      ${sub.trial_end ? new Date(sub.trial_end * 1000) : null}, ${periodEnd ? new Date(periodEnd * 1000) : null}, ${!!sub.cancel_at_period_end})
    ON CONFLICT (athlete_id) DO UPDATE SET stripe_customer_id = EXCLUDED.stripe_customer_id, stripe_subscription_id = EXCLUDED.stripe_subscription_id,
      status = EXCLUDED.status, plan = COALESCE(EXCLUDED.plan, memberships.plan), trial_end = EXCLUDED.trial_end, period_end = EXCLUDED.period_end,
      cancel_at_period_end = EXCLUDED.cancel_at_period_end, updated_at = now()`;
  // Someone archived who pays again is back where they were (decision 0069).
  if (status === 'active' || status === 'trialing') await restore(athleteId);
}

/** POST /api/stripe/webhook with the raw body. */
export async function webhook(raw: Buffer, signature: string | undefined) {
  if (!env.STRIPE_WEBHOOK_SECRET) throw new InputError('Webhook secret not set.', 503);
  let event: Stripe.Event;
  try { event = stripe().webhooks.constructEvent(raw, signature ?? '', env.STRIPE_WEBHOOK_SECRET); }
  catch { throw new InputError('Bad signature.', 400); }
  await ensureStripeMode();
  switch (event.type) {
    case 'checkout.session.completed': {
      const s = event.data.object as Stripe.Checkout.Session;
      if (s.subscription) {
        const sub = await stripe().subscriptions.retrieve(typeof s.subscription === 'string' ? s.subscription : s.subscription.id);
        await saveSubscription(sub);
        await tellOwner('card on file', sub, (who) => [
          `${who} just put a card on file in Stripe.`,
          sub.trial_end ? `Free until ${dayOf(sub.trial_end)}, then ${planLabel(sub)}.` : `Plan: ${planLabel(sub)}.`,
        ]);
      }
      break;
    }
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      await saveSubscription(sub);
      const before = (event.data.previous_attributes ?? {}) as Partial<Stripe.Subscription>;
      if (sub.cancel_at_period_end && before.cancel_at_period_end === false) {
        await tellOwner('cancellation', sub, (who) => [`${who} canceled. The membership ends ${sub.cancel_at ? dayOf(sub.cancel_at) : 'at the end of the period'}.`]);
      }
      break;
    }
    case 'customer.subscription.created': case 'customer.subscription.deleted':
    case 'customer.subscription.paused': case 'customer.subscription.resumed':
      await saveSubscription(event.data.object as Stripe.Subscription);
      break;
    default: break;
  }
  return { received: true };
}

const dayOf = (sec: number) => new Date(sec * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
const planLabel = (sub: Stripe.Subscription) => {
  const p = sub.items.data[0]?.price;
  return p?.unit_amount ? `$${(p.unit_amount / 100).toFixed(0)} a month` : 'the monthly plan';
};
/** Emails the owner about a subscription (who it is: the athlete id on the subscription, or our copy). */
async function tellOwner(what: string, sub: Stripe.Subscription, lines: (who: string) => string[]) {
  try { await tellOwnerNow(what, sub, lines); } catch (err) { logger.warn({ err: String(err) }, 'owner notification failed'); }
}
async function tellOwnerNow(what: string, sub: Stripe.Subscription, lines: (who: string) => string[]) {
  const customer = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
  const id = (sub.metadata?.athleteId as string | undefined)
    ?? ((await sql`SELECT athlete_id FROM memberships WHERE stripe_customer_id = ${customer}`)[0]?.athlete_id as string | undefined);
  const [a] = id ? await sql`SELECT name, email FROM athletes WHERE id = ${id}` : [];
  const who = a ? `${String(a.name)}${a.email ? ` (${String(a.email)})` : ''}` : 'Someone';
  await notifyOwner(`${what}, ${a ? String(a.name) : 'a member'}`, lines(who));
}

/** A membership pause pauses billing until `resumesOn` (YYYY-MM-DD); null resumes it. Quietly does nothing without a subscription. */
/** Deleting an account: end any live subscription now (no further charges, no refund of the current month). */
export async function cancelNow(athleteId: string, failed = "We couldn't cancel your subscription just now, so nothing was deleted. Try again in a minute.") {
  const [m] = await sql`SELECT stripe_subscription_id, status FROM memberships WHERE athlete_id = ${athleteId}`;
  if (!billingEnabled() || !m?.stripe_subscription_id || ['canceled', 'incomplete_expired'].includes(m.status as string)) return;
  try {
    await stripe().subscriptions.cancel(m.stripe_subscription_id as string);
  } catch (err) {
    if ((err as { code?: string }).code === 'resource_missing') return;
    logger.error({ err: (err as Error).message }, 'could not cancel subscription before deleting an account');
    throw new InputError(failed, 502);
  }
}

export async function syncPause(athleteId: string, resumesOn: string | null) {
  if (!billingEnabled()) return;
  const [m] = await sql`SELECT stripe_subscription_id, status FROM memberships WHERE athlete_id = ${athleteId}`;
  if (!m?.stripe_subscription_id || ['canceled', 'incomplete_expired'].includes(m.status as string)) return;
  try {
    const sub = await stripe().subscriptions.update(m.stripe_subscription_id as string, {
      pause_collection: resumesOn ? { behavior: 'void', resumes_at: Math.floor(Date.parse(`${resumesOn}T12:00:00Z`) / 1000) } : '',
    });
    await saveSubscription(sub);
  } catch (e) { logger.error({ err: e, athleteId }, 'could not sync the pause to Stripe'); }
}

/** The coach comps someone (or stops it). */
export async function setComp(athleteId: string, comped: boolean, note: string | null) {
  await sql`INSERT INTO memberships (athlete_id, comped, comp_note) VALUES (${athleteId}, ${comped}, ${note?.trim().slice(0, 200) || null})
    ON CONFLICT (athlete_id) DO UPDATE SET comped = EXCLUDED.comped, comp_note = EXCLUDED.comp_note, updated_at = now()`;
  return membershipOf(athleteId);
}

/** The head coach switches new sign-ups from the founders price to the standard one. */
export async function setPlan(user: User, plan: Plan) {
  if (!user.isCoach) throw new InputError('Only the head coach can change the price.', 403);
  await sql`INSERT INTO app_meta (key, value) VALUES ('price_plan', ${plan}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return { plan, label: PLANS[plan].label };
}
