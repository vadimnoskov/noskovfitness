/**
 * Sign-in with an email code, sign-up with an invite, and invite links (decision 0033).
 *
 * - Sign-in: email -> a 6-digit code by email (10 minutes, 5 tries) -> a session token, like the password sign-in. Asking
 *   for another code keeps the earlier one working (decision 0084).
 * - Sign-up is by invite only until subscriptions exist: a member's own link puts the friend in the inviter's pod; a
 *   coach's link can name the program, the pod, the trial length and how many people may use it.
 * - Someone new gives a name and a mobile phone (decision 0048). The challenge's group link needs no card and works
 *   until its last day, which the coach can move.
 * - Name and password sign-in stays for the family and coaches.
 */
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { sql } from '@workspace/fitness-db';
import { cleanPhone, nyDate, showPhone } from '@workspace/fitness-core';
import * as accounts from './accounts';
import { InputError } from './logging';
import { sendEmail, emailEnabled, notifyOwner } from './email';
import { podOf } from './pods';
import { programOfAthlete, GROUP_ID } from './data';
import * as challenge from './challenge';
import { rejoinWith } from './archive';
import { PLANS, currentPlan } from './billing';

const CODE_MINUTES = 10, MAX_TRIES = 5, CODES_PER_HOUR = 5;
const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/i;
const clean = (email: string) => email.trim().toLowerCase();
const hash = (email: string, code: string) => createHash('sha256').update(`${email}:${code}`).digest('hex');
/** Invite codes: 8 letters and digits people can read out (no 0/O/1/I/L). */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export async function athleteByEmail(email: string) {
  const [r] = await sql`SELECT id FROM athletes WHERE email = ${clean(email)}`;
  return r ? await accounts.getAthlete(r.id as string) : undefined;
}

type Invite = { to_pod: boolean; challenge_id: string | null; code: string; kind: string; inviter_id: string; inviter_name: string; label: string | null; program_id: string | null; pod_id: string | null; trial_days: number; max_uses: number | null; uses: number; disabled: boolean; no_card: boolean; works_until: string | null };
async function inviteOf(code: string | undefined | null): Promise<Invite | null> {
  if (!code) return null;
  const [r] = await sql`SELECT i.*, i.expires_on::text AS works_until, a.name AS inviter_name FROM invites i JOIN athletes a ON a.id = i.inviter_id WHERE i.code = ${code.trim().toUpperCase()}`;
  return (r as Invite | undefined) ?? null;
}
/** Who coach links say the invitation is from (Olga, the face of Noskov Fitness). */
const HOST_ID = 'olga';
const usable = (i: Invite | null) => !!i && !i.disabled && (!i.works_until || nyDate() <= i.works_until) && (i.max_uses === null || i.uses < i.max_uses);

/** What the join screen shows for a link. */
export async function invitePublic(code: string) {
  const i = await inviteOf(code);
  const c = i ? await challengeOfInvite(i) : undefined;
  // A coach's link (the challenge link) is Olga's invitation, whoever made it: she is the face of Noskov Fitness.
  const host = i?.kind === 'coach' ? (await sql`SELECT name FROM athletes WHERE id = ${HOST_ID}`)[0]?.name as string | undefined : undefined;
  return { valid: usable(i), inviter: i ? (host ?? i.inviter_name).split(' ')[0]! : null, label: i?.label ?? null, trialDays: i?.trial_days ?? 0, noCard: !!i?.no_card,
    challenge: c ? { name: c.name, start: c.starts, end: c.ends, trialEnd: c.trial_until, priceLabel: PLANS[await currentPlan()].label } : null };
}

/** The challenge a link joins: its own, or (a member's link) the challenge the member is in, if not over (decision 0041). */
async function challengeOfInvite(i: Invite) {
  if (i.challenge_id) { const c = await challenge.challengeById(i.challenge_id); return c && c.ends >= new Date().toISOString().slice(0, 10) ? c : undefined; }
  return i.kind === 'member' ? challenge.openChallengeOf(i.inviter_id) : undefined;
}

/** Step 1: send a code. Someone new needs a working invite. */
export async function requestCode(input: { email: string; invite?: string }) {
  const email = clean(input.email);
  if (!EMAIL.test(email)) throw new InputError('Check the email address.');
  if (!emailEnabled() && process.env.NODE_ENV === 'production') throw new InputError("Email sign-in isn't switched on yet. Sign in with your name and password.", 503);
  const existing = await athleteByEmail(email);
  if (!existing) {
    const invite = await inviteOf(input.invite);
    if (!input.invite) throw new InputError("We don't have that email yet. If you were invited, open the invite link first; or ask Olga or Vadim to add your email.", 404);
    if (!usable(invite)) throw new InputError('That invite link has expired. Ask the person who sent it for a new one.');
  }
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM login_codes WHERE email = ${email} AND created_at > now() - interval '1 hour'` as unknown as [{ n: number }];
  if (n >= CODES_PER_HOUR) throw new InputError('Too many codes. Wait a little and try again.', 429);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await sql`INSERT INTO login_codes (email, code_hash, expires_at) VALUES (${email}, ${hash(email, code)}, now() + ${`${CODE_MINUTES} minutes`}::interval)`;
  await sql`DELETE FROM login_codes WHERE expires_at < now() - interval '1 day'`;
  await sendEmail(email, `${code} is your Noskov Fitness code`,
    `Your sign-in code is ${code}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.\n\nNoskov Fitness`);
  return { ok: true, isNew: !existing, ...(!emailEnabled() && process.env.NODE_ENV !== 'production' ? { devCode: code } : {}) };
}

/** Step 2: check the code; sign in, or (new, with an invite) create the account. */
export async function verifyCode(input: { email: string; code: string; invite?: string; name?: string; sex?: string; phone?: string; language?: 'en' | 'ru' }) {
  const email = clean(input.email);
  // Every code still in its 10 minutes works: emails come late or out of order, and people type the first one they see.
  const rows = await sql`SELECT id, code_hash FROM login_codes WHERE email = ${email} AND expires_at > now() ORDER BY created_at DESC`;
  const row = rows[0];
  if (!row) throw new InputError('That code has expired. Ask for a new one.');
  let user = await athleteByEmail(email);
  // A name or phone to correct says nothing about the code, so it's answered before a try is counted.
  const details = user ? null : newDetails(input);
  // The try is counted before the code is compared, so guesses sent at the same moment can't get past the limit.
  const [counted] = await sql`UPDATE login_codes SET tries = tries + 1 WHERE id = ${row.id} AND tries < ${MAX_TRIES} RETURNING id`;
  if (!counted) throw new InputError('Too many tries. Ask for a new code.', 429);
  const got = Buffer.from(hash(email, (input.code ?? '').replace(/\D/g, '')), 'hex');
  if (!rows.filter((r) => timingSafeEqual(Buffer.from(r.code_hash as string, 'hex'), got)).length) throw new InputError("That code didn't match. Check the email and try again.");
  let created = false;
  if (!user) {
    user = await join(email, input, details!);
    created = true;
  } else if (input.invite && !user.isCoach) {
    // Someone with an account opening a challenge link joins the challenge (the family program stays theirs).
    const i = await inviteOf(input.invite);
    const c = i && usable(i) ? await challengeOfInvite(i) : undefined;
    // An archived person stays archived with a link to a challenge they were already in; a new one brings them back into it.
    const back = c && user.archived ? await rejoinWith(user.id, c.id) : true;
    if (back) user = (await accounts.getAthlete(user.id))!;
    if (c && back && i!.no_card) await takeOffer(user.id, i!.code);
    if (c && back && !(await sql`SELECT 1 FROM challenge_members WHERE challenge_id = ${c.id} AND athlete_id = ${user.id}`).length) {
      await sql.begin((tx) => challenge.enroll(user!.id, c.id, tx as unknown as typeof sql));
    }
  }
  await sql`DELETE FROM login_codes WHERE email = ${email}`;
  // Through the group link: no card asked, now or at a later sign-in; nor (this once) for family who only opened it.
  const [o] = await sql`SELECT offer_code FROM athletes WHERE id = ${user.id}`;
  const opened = await inviteOf(input.invite);
  const noCard = !!o?.offer_code || (!!opened?.no_card && usable(opened));
  return { token: await accounts.createSession(user.id), user, created, noCard };
}

/**
 * Someone who already has an account opens the group link: free without a card like the rest of the group. Not for
 * people who never pay (family, coaches, added by a coach) or who already have a subscription.
 */
async function takeOffer(athleteId: string, code: string) {
  await sql`UPDATE athletes a SET offer_code = ${code}, offer_at = now(), sunday_park = true WHERE a.id = ${athleteId} AND a.offer_code IS NULL AND NOT a.is_coach AND a.joined_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.athlete_id = a.id AND gm.group_id = ${GROUP_ID})
    AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.athlete_id = a.id AND m.status IN ('trialing','active','past_due','unpaid','paused'))`;
}

/**
 * The group link goes to the Sunday park group, so its people see the Sunday park workout (they can turn it off in
 * Profile). Those who joined before this rule get it once, at the first start with it.
 */
export async function parkForGroupLink(): Promise<number> {
  return sql.begin(async (tx) => {
    const [first] = await tx`INSERT INTO app_meta (key, value) VALUES ('group_link_sunday_park', 'done') ON CONFLICT (key) DO NOTHING RETURNING key`;
    return first ? (await tx`UPDATE athletes SET sunday_park = true WHERE offer_code IS NOT NULL AND NOT sunday_park RETURNING id`).length : 0;
  });
}

/** A new person's name and phone aren't right yet: not a wrong guess, so it doesn't count toward any limit. */
export class DetailsError extends InputError {}
function newDetails(input: { name?: string; phone?: string }): { name: string; phone: string } {
  const name = (input.name ?? '').trim().replace(/\s+/g, ' ');
  // First and last name are both required (decision 0072); an older app has one field, where both can be typed.
  if (!/^\S*\p{L}\S* .*\p{L}/u.test(name) || name.length > 60) throw new DetailsError('Enter your first and last name.');
  const phone = cleanPhone(input.phone ?? '');
  if (!phone) throw new DetailsError('Enter your mobile phone number, like 561-555-0123. Outside the US, start with + and the country code.');
  return { name, phone };
}

/** A new member from an invite: on the invite's program (or Minimal Equipment), in the inviter's pod. */
async function join(email: string, input: { invite?: string; sex?: string; language?: 'en' | 'ru' }, { name, phone }: { name: string; phone: string }) {
  const invite = await inviteOf(input.invite);
  if (!usable(invite)) throw new InputError('That invite link has expired. Ask the person who sent it for a new one.');
  const sex = input.sex === 'male' ? 'male' : 'female';
  const i = invite!;
  const ch = await challengeOfInvite(i);
  // Friends of a member go to the home track unless the inviter is on it already; the family program stays family.
  let programId = ch?.group_id ?? i.program_id;
  if (!programId) {
    const inviterProgram = await programOfAthlete(i.inviter_id);
    const [g] = await sql`SELECT id, track FROM groups WHERE id = ${inviterProgram}`;
    programId = g?.track === 'minimal' ? (g.id as string) : ((await sql`SELECT id FROM groups WHERE track = 'minimal' ORDER BY id LIMIT 1`)[0]?.id as string | undefined) ?? inviterProgram;
  }
  // Their pod: the challenge's or the invite's, else the inviter's pod (any pod, the family's too) when the link says so
  // (decision 0044). A link without the pod leaves them in no pod; the coach places them from the console.
  let podId = ch?.pod_id ?? i.pod_id;
  if (!podId && i.kind === 'member' && i.to_pod) podId = await podOf(i.inviter_id);
  const base = name.split(' ')[0]!.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'member';
  const taken = new Set((await sql`SELECT id FROM athletes WHERE id LIKE ${`${base}%`}`).map((r) => r.id as string));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  await sql.begin(async (tx) => {
    const [u] = await tx`UPDATE invites SET uses = uses + 1 WHERE code = ${i.code} AND NOT disabled AND (max_uses IS NULL OR uses < max_uses) RETURNING code`;
    if (!u) throw new InputError('That invite link has just been used up. Ask for a new one.');
    await tx`INSERT INTO athletes (id, name, sex, units, is_coach, can_log_for_others, email, phone, language, invited_by, joined_at, offer_code, offer_at, sunday_park)
      VALUES (${id}, ${name}, ${sex}, 'lb', false, false, ${email}, ${phone}, ${input.language ?? 'en'}, ${i.code}, now(), ${i.no_card ? i.code : null}, ${i.no_card ? new Date() : null}, ${i.no_card})`;
    await tx`INSERT INTO group_members (group_id, athlete_id) VALUES (${programId!}, ${id})`;
    if (podId) await tx`INSERT INTO pod_members (pod_id, athlete_id) VALUES (${podId}, ${id}) ON CONFLICT DO NOTHING`;
    if (ch) await tx`INSERT INTO challenge_members (challenge_id, athlete_id) VALUES (${ch.id}, ${id}) ON CONFLICT DO NOTHING`;
  });
  const [inviter] = await sql`SELECT name FROM athletes WHERE id = ${i.inviter_id}`;
  void notifyOwner(`new sign-up, ${name}`, [
    `${name} (${email}, ${showPhone(phone)}) just made an account in the app.`,
    ch ? `Challenge: ${String(ch.name)}` : null,
    `Invite: ${String(i.label || i.code)}${inviter ? `, from ${String(inviter.name)}` : ''}`,
    i.no_card ? 'No card needed: free until the challenge ends, then they add a card to continue.'
      : ch ? 'Next step for them: card on file in Stripe (you get another email when that happens).' : null,
  ]);
  return (await accounts.getAthlete(id))!;
}

const linkFor = (base: string, code: string) => `${base.replace(/\/$/, '')}/app/join?i=${code}`;

/**
 * Your own invite link (made the first time you ask) and who joined with it. Each member has two: one that puts friends
 * in their pod (Pod's Invite; "Also add them to my Pod") and one that doesn't (decision 0044). "Joined" lists both.
 */
export async function myInvite(user: accounts.User, base: string, toPod = true) {
  let [i] = await sql`SELECT code, trial_days FROM invites WHERE inviter_id = ${user.id} AND kind = 'member' AND to_pod = ${toPod} AND NOT disabled ORDER BY created_at LIMIT 1`;
  if (!i) [i] = await sql`INSERT INTO invites (code, kind, inviter_id, to_pod) VALUES (${newCode()}, 'member', ${user.id}, ${toPod}) RETURNING code, trial_days`;
  const joined = await sql`SELECT a.name FROM athletes a JOIN invites v ON v.code = a.invited_by WHERE v.inviter_id = ${user.id} AND v.kind = 'member' ORDER BY a.joined_at`;
  const c = await challenge.openChallengeOf(user.id);
  return { code: i!.code as string, url: linkFor(base, i!.code as string), toPod, trialDays: i!.trial_days as number, joined: joined.map((r) => (r.name as string).split(' ')[0]!),
    freeDays: i!.trial_days as number, challenge: c ? { name: c.name, trialEnd: c.trial_until } : null };
}

/** The console's invite links. */
export async function coachInvites(base: string) {
  const rows = await sql`SELECT i.code, i.kind, i.label, i.program_id, g.name AS program, i.pod_id, p.name AS pod, i.trial_days, i.max_uses, i.uses, i.disabled, i.no_card, i.expires_on::text AS expires_on, i.created_at, a.name AS inviter
    FROM invites i JOIN athletes a ON a.id = i.inviter_id LEFT JOIN groups g ON g.id = i.program_id LEFT JOIN pods p ON p.id = i.pod_id
    ORDER BY i.disabled, i.created_at DESC LIMIT 200`;
  return {
    invites: rows.map((r) => ({
      code: r.code as string, url: linkFor(base, r.code as string), kind: r.kind as 'member' | 'coach', label: (r.label as string | null) ?? null,
      inviter: r.inviter as string, program: (r.program as string | null) ?? null, pod: (r.pod as string | null) ?? null,
      trialDays: r.trial_days as number, maxUses: (r.max_uses as number | null) ?? null, uses: r.uses as number, disabled: !!r.disabled, noCard: !!r.no_card, expiresOn: (r.expires_on as string | null) ?? null,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  };
}

export async function coachInviteAction(user: accounts.User, a: { action: string; code?: string; label?: string; programId?: string | null; podId?: string | null; trialDays?: number; maxUses?: number | null }, base: string) {
  if (a.action === 'create') {
    const trial = Math.round(Number(a.trialDays ?? 30));
    if (!(trial >= 0 && trial <= 365)) throw new InputError('Trial: 0 to 365 days.');
    const max = a.maxUses === null || a.maxUses === undefined ? null : Math.round(Number(a.maxUses));
    if (max !== null && !(max >= 1 && max <= 1000)) throw new InputError('Uses: 1 to 1,000, or leave empty for no limit.');
    if (a.programId && !(await sql`SELECT 1 FROM groups WHERE id = ${a.programId}`).length) throw new InputError('Program not found.');
    if (a.podId && !(await sql`SELECT 1 FROM pods WHERE id = ${a.podId}`).length) throw new InputError('Pod not found.');
    await sql`INSERT INTO invites (code, kind, inviter_id, label, program_id, pod_id, trial_days, max_uses)
      VALUES (${newCode()}, 'coach', ${user.id}, ${(a.label ?? '').trim().slice(0, 80) || null}, ${a.programId || null}, ${a.podId || null}, ${trial}, ${max})`;
  } else if (a.action === 'disable' || a.action === 'enable') {
    if (!a.code) throw new InputError('Invite not found.');
    await sql`UPDATE invites SET disabled = ${a.action === 'disable'} WHERE code = ${a.code}`;
  } else throw new InputError('Unknown action.');
  return coachInvites(base);
}

/** A coach adds or changes someone's sign-in email. */
export async function setEmail(athleteId: string, email: string | null) {
  const e = email ? clean(email) : null;
  if (e && !EMAIL.test(e)) throw new InputError('Check the email address.');
  if (e) {
    const [other] = await sql`SELECT name FROM athletes WHERE email = ${e} AND id <> ${athleteId}`;
    if (other) throw new InputError(`${other.name} already uses that email.`);
  }
  await sql`UPDATE athletes SET email = ${e} WHERE id = ${athleteId}`;
  return { email: e };
}

