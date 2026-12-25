/**
 * What the Food Journal does by itself (decision 0055): the evening email on days with nothing written, alert emails
 * that failed, "Your week" on Mondays, and entries Claude couldn't read. Checked on requests and every ten minutes, like the card reminders;
 * Replit stops an idle server, so an email can come late, and after two hours it isn't sent at all.
 */
import { sql } from '@workspace/fitness-db';
import { checkInDue, localClock, shownName } from '@workspace/fitness-core';
import { allSettings, emailAlert, stateOf } from './companion';
import { warnOfLimit } from './food-test';
import { makeWeeks } from './food-week';
import { emailEnabled, sendEmail } from './email';
import { read } from './journal-ai';
import { currentPause } from './pause';
import { logger } from '../lib/logger';

const EVERY_MS = 10 * 60 * 1000;
let last = 0, running = false;
export function tick() {
  if (running || Date.now() - last < EVERY_MS - 1000) return;
  last = Date.now(); running = true;
  run().catch((err) => { if (err?.code !== '42P01') logger.error({ err: String(err) }, 'Food journal check failed'); }).finally(() => { running = false; });
}

export async function run(now = new Date()): Promise<{ emails: number }> {
  const on = (await allSettings()).filter((s) => stateOf(s, now) === 'on');
  // Nobody has it: nothing more to look at.
  if (!on.length) return { emails: 0 };
  if (emailEnabled()) for (const a of await sql`SELECT id FROM journal_alerts WHERE emailed_at IS NULL AND handled_at IS NULL AND created_at > now() - interval '3 days'`) await emailAlert(a.id as string);
  for (const e of await sql`SELECT id FROM journal_entries WHERE status IN ('pending', 'failed') AND tries < 3 AND at < now() - interval '2 minutes' AND at > now() - interval '7 days' ORDER BY at LIMIT 10`) await read(e.id as string);
  if (on.some((s) => s.test)) { await warnOfLimit(now); await makeWeeks(on, now); }
  if (!emailEnabled() && process.env.NODE_ENV === 'production') return { emails: 0 };
  let emails = 0;
  for (const s of on) {
    const clock = localClock(now, s.timeZone);
    const [a] = await sql`SELECT a.name, a.email, a.language, c.name AS coach,
        EXISTS (SELECT 1 FROM journal_entries e WHERE e.athlete_id = a.id AND e.date = ${clock.date}) AS wrote,
        EXISTS (SELECT 1 FROM journal_events v WHERE v.athlete_id = a.id AND v.type = 'evening_email_sent' AND v.detail->>'date' = ${clock.date}) AS sent,
        (SELECT count(*)::int FROM journal_events v WHERE v.athlete_id = a.id AND v.type = 'evening_email_sent' AND v.at > coalesce((SELECT max(at) FROM journal_entries e WHERE e.athlete_id = a.id), 'epoch')) AS unanswered
      FROM athletes a LEFT JOIN athletes c ON c.id = ${s.coachId} WHERE a.id = ${s.athleteId}`;
    if (!a?.email) continue;
    if (!checkInDue({ on: s.checkIns && s.checkInsChoice, hold: !!s.hold, paused: !!(await currentPause(s.athleteId, clock.date)), hour: s.checkInHour, localHour: clock.hour, wroteToday: !!a.wrote, sentToday: !!a.sent, unanswered: a.unanswered as number })) continue;
    // Written down first, under a lock, so two servers never both send it.
    const mine = await sql.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(hashtext(${`journal-email:${s.athleteId}`}))`;
      return (await tx`INSERT INTO journal_events (athlete_id, actor, type, detail) SELECT ${s.athleteId}, 'system', 'evening_email_sent', ${tx.json({ date: clock.date })}
        WHERE NOT EXISTS (SELECT 1 FROM journal_events WHERE athlete_id = ${s.athleteId} AND type = 'evening_email_sent' AND detail->>'date' = ${clock.date}) RETURNING id`)[0]?.id as string | undefined;
    });
    if (!mine) continue;
    const m = eveningEmail(String(a.name).split(' ')[0]!, shownName(a.coach ?? 'Olga', a.language === 'ru'), a.language === 'ru');
    try { await sendEmail(a.email as string, m.subject, m.text); emails++; }
    catch (err) { await sql`DELETE FROM journal_events WHERE id = ${mine}`; logger.warn({ err: String(err) }, 'evening email not sent; will try again'); }
  }
  return { emails };
}

const url = () => `${(process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/$/, '')}/app/journal`;
export function eveningEmail(name: string, coach: string, ru: boolean): { subject: string; text: string } {
  if (ru) return { subject: 'Как прошёл день?', text: `Привет, ${name}!

Сегодня в дневнике пока пусто. Пары слов хватит, например «овсянка, суп, рыба с рисом». Можно и просто отметить, как прошёл день.

${url()}

Не хочется сегодня? Ничего страшного, завтра новый день. Эти письма можно выключить в разделе «Еда», внизу, в «Настройках еды».

Noskov Fitness, для ${coach} и тебя` };
  return { subject: 'How was today?', text: `Hi ${name},

Your journal is still empty today. A few words are enough, like "oatmeal, soup, fish with rice". Or just mark how the day went.

${url()}

Not today? That's fine, tomorrow is a new day. You can turn these emails off in Food, at the bottom under "Food settings".

Noskov Fitness, for you and ${coach}` };
}
