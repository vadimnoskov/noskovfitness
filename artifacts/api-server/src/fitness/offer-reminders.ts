/**
 * Emails to people who joined through the no-card group link (decision 0048): their free access is ending, add a card to
 * keep going. Three times, 15, 8 and 3 days before billing would start (January 17, 24 and 29 for February 1), from 9 AM
 * New York time, in the app's language. Nobody with a subscription (also a cancelled one) or a comp gets them.
 *
 * Each one is written down before it is sent, so two servers never send it twice; a failed send is taken back and tried
 * again at the next check.
 */
import { sql } from '@workspace/fitness-db';
import { lastFreeDay, nyDate, nyHour, offerReminderDue, toRussian } from '@workspace/fitness-core';
import { billingEnabled, currentPlan, PLANS } from './billing';
import { GROUP_ID } from './data';
import { emailEnabled, sendEmail } from './email';
import { logger } from '../lib/logger';

const EVERY_MS = 30 * 60 * 1000;
let last = 0;
let running = false;

/** Checks at most every half hour, in the background; never fails a request. */
export function tick() {
  if (running || Date.now() - last < EVERY_MS - 1000) return;
  last = Date.now();
  running = true;
  sendDue().then((n) => { if (n) logger.info({ sent: n }, 'Sent add-a-card reminders'); })
    .catch((err) => logger.error({ err: String(err) }, 'Add-a-card reminders failed'))
    .finally(() => { running = false; });
}

export async function sendDue(now = new Date()): Promise<number> {
  // Without a way to pay (or to email, in production) a reminder would only confuse.
  if (!billingEnabled() || (!emailEnabled() && process.env.NODE_ENV === 'production') || nyHour(now) < 9) return 0;
  const today = nyDate(now);
  const people = await sql`SELECT a.id, a.name, a.email, a.language, a.offer_code, a.offer_at, c.trial_until::text AS until
    FROM athletes a JOIN invites i ON i.code = a.offer_code JOIN challenges c ON c.id = i.challenge_id LEFT JOIN memberships m ON m.athlete_id = a.id
    WHERE a.email IS NOT NULL AND a.archived_at IS NULL AND NOT a.is_coach AND c.trial_until > ${today} AND NOT coalesce(m.comped, false) AND m.stripe_subscription_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.athlete_id = a.id AND gm.group_id = ${GROUP_ID})
    ORDER BY a.id`;
  const price = PLANS[await currentPlan()].label.replace(/^Founding member, /, '');
  let sent = 0;
  for (const p of people) {
    const stage = offerReminderDue(p.until as string, today, nyDate(new Date(p.offer_at as string)));
    if (!stage) continue;
    const [mine] = await sql`INSERT INTO offer_reminders (athlete_id, offer_code, stage) VALUES (${p.id}, ${p.offer_code}, ${stage}) ON CONFLICT DO NOTHING RETURNING stage`;
    if (!mine) continue;
    const m = reminder({ name: (p.name as string).split(' ')[0]!, until: p.until as string, price, last: stage === 3, ru: p.language === 'ru' });
    try { await sendEmail(p.email as string, m.subject, m.text); sent++; }
    catch (err) {
      await sql`DELETE FROM offer_reminders WHERE athlete_id = ${p.id} AND offer_code = ${p.offer_code} AND stage = ${stage}`;
      logger.warn({ err: String(err), athleteId: p.id }, 'add-a-card reminder not sent; will try again');
    }
  }
  return sent;
}

/** Links in these emails come from PUBLIC_APP_URL only: there is no request here to take the address from. */
const appUrl = () => `${(process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/$/, '')}/app/membership`;
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const dayRu = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('ru-RU', { month: 'long', day: 'numeric', timeZone: 'UTC' });

export function reminder(i: { name: string; until: string; price: string; last: boolean; ru: boolean }): { subject: string; text: string } {
  const free = lastFreeDay(i.until);
  if (i.ru) return {
    subject: i.last ? `Последнее напоминание: бесплатный доступ до ${dayRu(free)}` : `Продолжим тренироваться после ${dayRu(free)}?`,
    text: `Привет, ${i.name}!

Бесплатный доступ к Noskov Fitness для группы Ольги действует до ${dayRu(free)} включительно.

Хочешь тренироваться с нами дальше? Добавь карту здесь:
${appUrl()}

Это ${toRussian(i.price)}. Первое списание будет ${dayRu(i.until)}, не раньше. Отменить можно в любой момент в приложении.

Если не хочешь продолжать, ничего делать не нужно: мы ничего не спишем, а доступ закроется ${dayRu(i.until)}. Твои тренировки и результаты сохранятся.

Ольга и Вадим, Noskov Fitness`,
  };
  return {
    subject: i.last ? `Last reminder: your free access ends ${day(free)}` : `Keep training after ${day(free)}?`,
    text: `Hi ${i.name},

Your free access to Noskov Fitness through Olga's group runs through ${day(free)}.

Want to keep training with us? Add a card here:
${appUrl()}

It's ${i.price}. The first charge is on ${day(i.until)}, not before, and you can cancel any time in the app.

If you'd rather stop, you don't need to do anything: you won't be charged, and your access closes on ${day(i.until)}. Your workouts and results stay saved.

Olga and Vadim, Noskov Fitness`,
  };
}
