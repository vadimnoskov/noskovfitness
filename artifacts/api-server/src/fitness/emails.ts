/**
 * Emails from the console (decision 0081): written once, sent to one list on one day, counted afterwards. Separate from
 * what the app sends by itself (sign-in codes, card reminders), which people keep getting after they unsubscribe here.
 *
 * Checked on requests and every five minutes, because Replit stops an idle server. Each person's row is written before
 * their email goes out and is unique, so two servers, a retry or a restart can't send someone the same email twice.
 */
import { sql } from '@workspace/fitness-db';
import { emailLinks, emailProblems, renderEmail, type EmailLang } from '@workspace/fitness-core';
import type { CoachEmail, CoachEmailDetail, CoachEmails, SaveCoachEmailInput } from '@workspace/api-zod';
import type { User } from './accounts';
import { GROUP_ID } from './data';
import { bulkReady, emailEnabled, mailboxOnly, sendFromOlga, senderName } from './email';
import { InputError } from './logging';
import { logger } from '../lib/logger';

const EVERY_MS = 5 * 60 * 1000, TRIES = 3;
/** Later than this, a scheduled email is not sent: "the challenge starts today" must not arrive tomorrow. */
const LATE_HOURS = 6;
/** Olga's ordinary mailbox is for a small group. More people need the sending service (Amazon). */
const MAILBOX_MAX = 200;
/** Opening the app or training counts for an email when it happens within three days of it. */
const AFTER = '3 days';

const appUrl = () => (process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/+$/, '');

type List = { list: string; challengeId: string | null; who: string };
interface Reader { id: string; name: string; address: string; lang: EmailLang }

/** Who is on a list right now. Never coaches, family, children, archived people, or anyone who unsubscribed. */
async function readers(l: List): Promise<Reader[]> {
  if (l.list === 'challenge' && !l.challengeId) return [];
  const rows = await sql`
    SELECT a.id, a.name, a.email, a.language,
      (EXISTS (SELECT 1 FROM results r WHERE r.athlete_id = a.id)
        OR EXISTS (SELECT 1 FROM app_visits v WHERE v.athlete_id = a.id AND (v.from_icon OR v.platform <> 'web' OR a.joined_at IS NULL OR v.started_at > a.joined_at + interval '1 hour'))) AS been_in,
      EXISTS (SELECT 1 FROM memberships m WHERE m.athlete_id = a.id AND (m.comped OR m.status IN ('trialing','active','past_due','paused'))) AS card
    FROM athletes a
    WHERE a.email IS NOT NULL AND a.archived_at IS NULL AND NOT a.is_coach
      AND NOT coalesce(a.birth_date > current_date - interval '18 years', a.birth_year > extract(year FROM current_date) - 18, false)
      AND NOT EXISTS (SELECT 1 FROM group_members g WHERE g.athlete_id = a.id AND g.group_id = ${GROUP_ID})
      AND NOT EXISTS (SELECT 1 FROM email_stops s WHERE s.address = lower(a.email))
      AND ${l.list === 'challenge' ? sql`EXISTS (SELECT 1 FROM challenge_members c WHERE c.athlete_id = a.id AND c.challenge_id = ${l.challengeId})` : sql`EXISTS (SELECT 1 FROM group_members g WHERE g.athlete_id = a.id)`}
    ORDER BY a.name, a.id`;
  return rows.filter((r) => l.who === 'in' ? r.been_in : l.who === 'out' ? !r.been_in : l.who === 'card' ? r.card : l.who === 'nocard' ? !r.card : true)
    .map((r) => ({ id: r.id as string, name: r.name as string, address: r.email as string, lang: r.language === 'ru' ? 'ru' as const : 'en' as const }));
}

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);
const COUNTS = sql`
  SELECT s.email_id, count(*) FILTER (WHERE s.status = 'sent')::int AS sent, count(*) FILTER (WHERE s.status = 'failed')::int AS failed,
    count(s.clicked_at)::int AS clicked, count(s.unsubscribed_at)::int AS unsubscribed,
    count(*) FILTER (WHERE s.status = 'sent' AND EXISTS (SELECT 1 FROM app_visits v WHERE v.athlete_id = s.athlete_id AND v.started_at BETWEEN s.at AND s.at + ${AFTER}::interval))::int AS opened_app,
    count(*) FILTER (WHERE s.status = 'sent' AND EXISTS (SELECT 1 FROM results r WHERE r.athlete_id = s.athlete_id AND r.created_at BETWEEN s.at AND s.at + ${AFTER}::interval))::int AS trained
  FROM email_sends s GROUP BY s.email_id`;

const shape = (r: Record<string, any>, n: number | null): CoachEmail => ({
  id: r.id, series: r.series, subject: r.subject, body: r.body, subjectRu: r.subject_ru, bodyRu: r.body_ru,
  list: r.list, challengeId: r.challenge_id, who: r.who, sendAt: iso(r.send_at), status: r.status, sentAt: iso(r.sent_at ?? r.started_at),
  people: n, results: r.sent === null || r.sent === undefined ? null : { sent: r.sent, failed: r.failed, clicked: r.clicked, unsubscribed: r.unsubscribed, openedApp: r.opened_app, trained: r.trained },
});

export async function list(): Promise<CoachEmails> {
  const [rows, challenges, [stops]] = await Promise.all([
    sql`SELECT e.*, c.sent, c.failed, c.clicked, c.unsubscribed, c.opened_app, c.trained FROM emails e LEFT JOIN (${COUNTS}) c ON c.email_id = e.id ORDER BY e.send_at NULLS LAST, e.created_at`,
    sql`SELECT id, name FROM challenges ORDER BY starts DESC`,
    sql`SELECT count(*)::int AS n FROM email_stops`,
  ]);
  const sizes = new Map<string, Promise<number>>();
  const size = (l: List) => { const k = `${l.list}|${l.challengeId}|${l.who}`; if (!sizes.has(k)) sizes.set(k, readers(l).then((x) => x.length)); return sizes.get(k)!; };
  return {
    canSend: emailEnabled() || bulkReady(), from: senderName(), mailboxMax: mailboxOnly() ? MAILBOX_MAX : null, unsubscribed: (stops?.n as number | undefined) ?? 0,
    challenges: challenges.map((c) => ({ id: c.id as string, name: c.name as string })),
    emails: await Promise.all(rows.map(async (r) => shape(r, ['draft', 'scheduled', 'missed'].includes(r.status) ? await size({ list: r.list, challengeId: r.challenge_id, who: r.who }) : null))),
  };
}

async function find(id: string) {
  const [r] = await sql`SELECT e.*, c.sent, c.failed, c.clicked, c.unsubscribed, c.opened_app, c.trained FROM emails e LEFT JOIN (${COUNTS}) c ON c.email_id = e.id WHERE e.id = ${id}`;
  if (!r) throw new InputError("That email isn't here any more.", 404);
  return r;
}

export async function detail(id: string): Promise<CoachEmailDetail> {
  const r = await find(id);
  if (['draft', 'scheduled', 'missed'].includes(r.status as string)) {
    const people = await readers({ list: r.list, challengeId: r.challenge_id, who: r.who });
    return { email: shape(r, people.length), people: people.map((p) => ({ id: p.id, name: p.name, lang: p.lang, status: null, problem: null, clicked: false, unsubscribed: false, openedApp: false, trained: false })) };
  }
  const sent = await sql`SELECT a.id, a.name, s.language, s.status, s.problem, s.clicked_at, s.unsubscribed_at,
      EXISTS (SELECT 1 FROM app_visits v WHERE v.athlete_id = s.athlete_id AND v.started_at BETWEEN s.at AND s.at + ${AFTER}::interval) AS opened_app,
      EXISTS (SELECT 1 FROM results x WHERE x.athlete_id = s.athlete_id AND x.created_at BETWEEN s.at AND s.at + ${AFTER}::interval) AS trained
    FROM email_sends s JOIN athletes a ON a.id = s.athlete_id WHERE s.email_id = ${id} ORDER BY a.name, a.id`;
  return { email: shape(r, null), people: sent.map((p) => ({ id: p.id as string, name: p.name as string, lang: p.language as EmailLang, status: p.status as 'sent', problem: (p.problem as string | null) ?? null,
    clicked: !!p.clicked_at, unsubscribed: !!p.unsubscribed_at, openedApp: !!p.opened_app, trained: !!p.trained })) };
}

/** Makes a new draft, or changes one. An email that is scheduled or sent can't be changed: take it off the schedule first. */
export async function save(user: User, d: SaveCoachEmailInput): Promise<CoachEmailDetail> {
  const at = d.sendAt ? new Date(d.sendAt) : null;
  if (at && Number.isNaN(at.getTime())) throw new InputError('Choose a valid day and time.');
  if (d.list === 'challenge') {
    if (!d.challengeId) throw new InputError('Choose a challenge.');
    if (!(await sql`SELECT 1 FROM challenges WHERE id = ${d.challengeId}`).length) throw new InputError("That challenge isn't here any more.");
  }
  const row = { series: d.series?.trim() || null, subject: d.subject.trim(), body: d.body, subject_ru: d.subjectRu.trim(), body_ru: d.bodyRu, list: d.list, challenge_id: d.list === 'challenge' ? d.challengeId : null, who: d.who, send_at: at };
  const [r] = d.id
    ? await sql`UPDATE emails SET ${sql({ ...row, status: 'draft', updated_at: new Date() })} WHERE id = ${d.id} AND status IN ('draft', 'missed') RETURNING id`
    : await sql`INSERT INTO emails ${sql({ ...row, created_by: user.id })} RETURNING id`;
  if (!r) { await find(d.id!); throw new InputError('This email is scheduled or already sent. To change it, take it off the schedule first.'); }
  return detail(r.id as string);
}

/** The version someone gets: Russian if they use the app in Russian and there is one. */
const versionFor = (e: Record<string, any>, lang: EmailLang): EmailLang => (lang === 'ru' && e.body_ru.trim() && e.subject_ru.trim() ? 'ru' : 'en');
const words = (e: Record<string, any>, v: EmailLang) => (v === 'ru' ? { subject: e.subject_ru as string, body: e.body_ru as string } : { subject: e.subject as string, body: e.body as string });
function problems(e: Record<string, any>): string[] {
  const ru = e.subject_ru.trim() || e.body_ru.trim() ? emailProblems(e.subject_ru, e.body_ru).map((p) => `Russian: ${p}`) : [];
  return [...emailProblems(e.subject, e.body), ...ru];
}

/** `people` is the number the coach saw when they confirmed; if the list has changed since, they are asked again. */
export async function schedule(id: string, sendAt: string, people: number, now = new Date()): Promise<CoachEmailDetail> {
  const e = await find(id), at = new Date(sendAt), wrong = problems(e);
  if (wrong.length) throw new InputError(wrong[0]!);
  if (!emailEnabled() && !bulkReady() && process.env.NODE_ENV === 'production') throw new InputError('Email is not set up yet.');
  if (Number.isNaN(at.getTime())) throw new InputError('Choose a valid day and time.');
  if (at.getTime() < now.getTime() - 10 * 60 * 1000) throw new InputError('That time has passed. Choose a later one.');
  const n = (await readers({ list: e.list, challengeId: e.challenge_id, who: e.who })).length;
  if (!n) throw new InputError('Nobody is on this list right now.');
  if (n !== people) throw new InputError(`The list has changed: it's ${n} ${n === 1 ? 'person' : 'people'} now. Check it and try again.`, 409);
  if (mailboxOnly() && n > MAILBOX_MAX) throw new InputError(`Olga's mailbox can send to ${MAILBOX_MAX} people at most. Bigger lists need the sending service.`);
  const [r] = await sql`UPDATE emails SET status = 'scheduled', send_at = ${at}, updated_at = now() WHERE id = ${id} AND status IN ('draft', 'missed') RETURNING id`;
  if (!r) throw new InputError('This email is scheduled or already sent.');
  if (at <= now) { last = 0; tick(); }
  return detail(id);
}

export async function unschedule(id: string): Promise<CoachEmailDetail> {
  const [r] = await sql`UPDATE emails SET status = 'draft', updated_at = now() WHERE id = ${id} AND status = 'scheduled' RETURNING id`;
  if (!r) { await find(id); throw new InputError('This email is already going out.'); }
  return detail(id);
}

export async function remove(id: string): Promise<void> {
  const [r] = await sql`DELETE FROM emails WHERE id = ${id} AND status IN ('draft', 'missed') RETURNING id`;
  if (!r) { await find(id); throw new InputError('Only drafts can be deleted.'); }
}

/** Someone who answered "stop" instead of using the link. */
export async function stop(athleteId: string): Promise<string> {
  const [a] = await sql`SELECT name, email FROM athletes WHERE id = ${athleteId}`;
  if (!a?.email) throw new InputError('Choose a person.');
  await sql`INSERT INTO email_stops (address, reason) VALUES (${(a.email as string).toLowerCase()}, 'asked') ON CONFLICT (address) DO NOTHING`;
  return a.name as string;
}

/** To the coach who asks, exactly as people will see it. Its links are the real ones and its unsubscribe does nothing. */
export async function test(user: User, id: string, lang: EmailLang): Promise<string> {
  const [me] = await sql`SELECT name, email FROM athletes WHERE id = ${user.id}`;
  if (!me?.email) throw new InputError('Add your own email in Members first.');
  const e = await find(id), w = words(e, lang), wrong = emailProblems(w.subject, w.body);
  if (wrong.length) throw new InputError(wrong[0]!);
  const m = renderEmail({ ...w, name: me.name as string, lang }, { unsubscribe: `${appUrl()}/api/fitness/e/u/test` });
  await sendFromOlga({ to: me.email as string, subject: `Test: ${m.subject}`, text: m.text, html: m.html });
  return me.email as string;
}

// ---------- sending ----------
let last = 0, running = false;
export function tick() {
  if (running || Date.now() - last < EVERY_MS - 1000) return;
  last = Date.now(); running = true;
  sendDue().then((n) => { if (n) logger.info({ sent: n }, 'Sent emails from the console'); })
    .catch((err) => { if (err?.code !== '42P01') logger.error({ err: String(err) }, 'Emails from the console failed'); }).finally(() => { running = false; });
}

export async function sendDue(now = new Date()): Promise<number> {
  const late = new Date(now.getTime() - LATE_HOURS * 3600000);
  const missed = await sql`UPDATE emails SET status = 'missed' WHERE status = 'scheduled' AND send_at < ${late} RETURNING id`;
  if (missed.length) logger.warn({ n: missed.length }, 'Scheduled emails were not sent in time');
  if (!emailEnabled() && !bulkReady() && process.env.NODE_ENV === 'production') return 0;
  await sql`UPDATE emails SET status = 'sending', started_at = ${now} WHERE status = 'scheduled' AND send_at <= ${now}`;
  let sent = 0;
  for (const e of await sql`SELECT * FROM emails WHERE status = 'sending' ORDER BY send_at`) sent += await sendOne(e, late, now);
  return sent;
}

async function sendOne(e: Record<string, any>, late: Date, now: Date): Promise<number> {
  // A server that stopped in the middle of one: we can't know if it went out, and twice is worse than not at all.
  await sql`UPDATE email_sends SET status = 'failed', tries = ${TRIES}, problem = 'Stopped halfway. Not sent again, so they can''t get it twice.' WHERE email_id = ${e.id} AND status = 'sending' AND at < ${new Date(now.getTime() - 15 * 60000)}`;
  let sent = 0;
  if (new Date(e.started_at) >= late) for (const p of await readers({ list: e.list, challengeId: e.challenge_id, who: e.who })) {
    const v = versionFor(e, p.lang);
    const [mine] = await sql`INSERT INTO email_sends (email_id, athlete_id, address, language) VALUES (${e.id}, ${p.id}, ${p.address}, ${v})
      ON CONFLICT (email_id, athlete_id) DO UPDATE SET status = 'sending', tries = email_sends.tries + 1, at = now(), address = EXCLUDED.address, problem = NULL
      WHERE email_sends.status = 'failed' AND email_sends.tries < ${TRIES} RETURNING id`;
    if (!mine) continue;
    const at = `${appUrl()}/api/fitness/e`, stop = `${at}/u/${mine.id}`;
    const m = renderEmail({ ...words(e, v), name: p.name, lang: v }, { link: (i) => `${at}/c/${mine.id}/${i}`, unsubscribe: stop });
    try {
      await sendFromOlga({ to: p.address, subject: m.subject, text: m.text, html: m.html, unsubscribe: stop });
      await sql`UPDATE email_sends SET status = 'sent', at = now() WHERE id = ${mine.id}`; sent++;
    } catch (err) {
      await sql`UPDATE email_sends SET status = 'failed', problem = ${String((err as Error).message ?? err).slice(0, 300)} WHERE id = ${mine.id}`;
      logger.warn({ err: String(err), athleteId: p.id, emailId: e.id }, 'email from the console not sent');
    }
  }
  // Failed ones are tried again at the next check; the email is done when nobody is left to try.
  await sql`UPDATE emails SET status = 'sent', sent_at = now() WHERE id = ${e.id} AND status = 'sending'
    AND (${new Date(e.started_at) < late} OR NOT EXISTS (SELECT 1 FROM email_sends s WHERE s.email_id = ${e.id} AND (s.status = 'sending' OR (s.status = 'failed' AND s.tries < ${TRIES}))))`;
  return sent;
}

// ---------- links in the emails (no sign-in) ----------
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Where a link leads. Only to addresses written in that email, so the link can't be used to lead people anywhere else. */
export async function click(id: string, place: string, count: boolean): Promise<string> {
  const home = `${appUrl()}/app/`;
  if (!UUID.test(id) || !/^\d{1,2}$/.test(place)) return home;
  const [s] = await sql`SELECT s.language, e.subject, e.body, e.subject_ru, e.body_ru FROM email_sends s JOIN emails e ON e.id = s.email_id WHERE s.id = ${id}`;
  const to = s ? emailLinks(words(s, s.language as EmailLang).body)[Number(place)] : undefined;
  if (!to) return home;
  if (count) await sql`UPDATE email_sends SET clicked_at = now() WHERE id = ${id} AND clicked_at IS NULL`;
  return to;
}

const PAGE = {
  en: { ask: 'Stop getting these emails?', yes: 'Unsubscribe', done: "You're unsubscribed.", more: "You'll still get sign-in codes and notices about your membership." },
  ru: { ask: 'Больше не присылать такие письма?', yes: 'Отписаться', done: 'Вы отписались.', more: 'Коды для входа и письма о вашем членстве будут приходить как раньше.' },
};
/** The page behind "Unsubscribe". Opening it changes nothing, because mail programs open links by themselves; the button (and Gmail's own) does. */
export async function stopPage(id: string, confirmed: boolean): Promise<string> {
  const [s] = UUID.test(id) ? await sql`SELECT id, address, language, unsubscribed_at FROM email_sends WHERE id = ${id}` : [];
  let done = !!s?.unsubscribed_at || !s;
  if (s && confirmed && !done) {
    await sql`INSERT INTO email_stops (address) VALUES (${(s.address as string).toLowerCase()}) ON CONFLICT (address) DO NOTHING`;
    await sql`UPDATE email_sends SET unsubscribed_at = now() WHERE id = ${id}`;
    done = true;
  }
  const lang = s?.language === 'ru' ? 'ru' : 'en', t = PAGE[lang];
  const head = !s ? 'This link is from a test email.' : done ? t.done : t.ask;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Noskov Fitness</title></head><body style="margin:0;background:#F7F4EF;color:#1A1A1A;font:17px/1.5 system-ui,sans-serif"><main style="max-width:420px;margin:0 auto;padding:64px 20px"><p style="font-weight:700;margin:0 0 24px">Noskov Fitness</p><h1 style="font-size:26px;line-height:1.2;margin:0 0 12px">${head}</h1>${s ? `<p>${t.more}</p>` : ''}${s && !done ? `<form method="post"><button style="border:0;border-radius:26px;min-height:52px;padding:0 28px;font:700 17px system-ui,sans-serif;background:#FF6A2B;color:#1A1A1A">${t.yes}</button></form>` : ''}</main></body></html>`;
}
