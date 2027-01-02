/**
 * Follow up and Results (decision 0082). Who to write to comes from what people did, and they leave the list by themselves
 * once they get in, train or join. Nothing here writes to anyone unless a coach presses Send.
 */
import { sql } from '@workspace/fitness-db';
import type { CoachFollowUp, CoachFollowUpActionInput, CoachGrowth } from '@workspace/api-zod';
import type { User } from './accounts';
import { find, PEOPLE } from './contacts';
import { sendFromOlga } from './email';
import { InputError } from './logging';

const DAY = 86400000, ZONE = 'America/New_York';
const QUIET = 5, DONE_DAYS = 14, LATER_DAYS = 3;
type Reason = CoachFollowUp['groups'][number]['reason'];
const ORDER: Reason[] = ['planned', 'stuck', 'started', 'quiet', 'interested', 'left'];
const day = (d: unknown) => new Date(d as string).toLocaleDateString('en-US', { timeZone: ZONE, month: 'short', day: 'numeric' });

export async function followUp(now = new Date()): Promise<CoachFollowUp> {
  const ago = (n: number) => new Date(now.getTime() - n * DAY);
  const rows = await sql`
    SELECT p.*, s.address IS NOT NULL AS stopped, r.last_result, r.results, v.been_in, k.clicked_at, k.subject, m.updated_at AS left_at, f.until AS planned_at, f.note AS planned_note,
      (SELECT array_agg(h.reason) FROM follow_ups h WHERE h.reason <> 'planned' AND h.until > ${now} AND (h.athlete_id = p.athlete_id OR h.contact_id = p.contact_id)) AS hidden
    FROM (${PEOPLE}) p LEFT JOIN email_stops s ON s.address = p.email
    LEFT JOIN LATERAL (SELECT max(created_at) AS last_result, count(*)::int AS results FROM results WHERE athlete_id = p.athlete_id) r ON true
    LEFT JOIN LATERAL (SELECT bool_or(from_icon OR platform <> 'web' OR started_at > p.joined_at + interval '1 hour') AS been_in FROM app_visits WHERE athlete_id = p.athlete_id) v ON true
    LEFT JOIN LATERAL (SELECT x.clicked_at, e.subject FROM email_sends x JOIN emails e ON e.id = x.email_id WHERE p.athlete_id IS NULL AND x.contact_id = p.contact_id AND x.clicked_at > ${ago(30)} ORDER BY x.clicked_at DESC LIMIT 1) k ON true
    LEFT JOIN memberships m ON m.athlete_id = p.athlete_id
    LEFT JOIN follow_ups f ON f.reason = 'planned' AND f.until <= ${now} AND (f.athlete_id = p.athlete_id OR f.contact_id = p.contact_id)
    WHERE p.stage <> 'archived' AND (p.athlete_id IS NOT NULL OR k.clicked_at IS NOT NULL OR f.id IS NOT NULL) ORDER BY p.name, p.key`;
  const groups = new Map<Reason, CoachFollowUp['groups'][number]['people']>();
  for (const r of rows) {
    const found: [Reason, string][] = [];
    if (r.planned_at) found.push(['planned', (r.planned_note as string | null) || `You planned this for ${day(r.planned_at)}.`]);
    const joined = r.joined_at ? new Date(r.joined_at) : null, last = r.last_result ? new Date(r.last_result) : null;
    if (r.stage === 'left') { if (r.left_at && new Date(r.left_at) > ago(30)) found.push(['left', `Left on ${day(r.left_at)}${r.results ? ` after ${r.results} ${r.results === 1 ? 'workout' : 'workouts'}` : ''}.`]); }
    else if (joined && !last) {
      if (!r.been_in && joined < ago(1) && joined > ago(45)) found.push(['stuck', `Signed up ${day(joined)}. Hasn't been in the app since.`]);
      else if (r.been_in && joined < ago(4) && joined > ago(45)) found.push(['started', `Signed up ${day(joined)}. Has been in the app, no workout yet.`]);
    } else if (last && last < ago(QUIET) && last > ago(45)) found.push(['quiet', `${r.results} ${r.results === 1 ? 'workout' : 'workouts'}, the last one on ${day(last)}.`]);
    if (r.clicked_at) found.push(['interested', `Clicked "${r.subject as string}" on ${day(r.clicked_at)}.`]);
    // One place per person: the first reason that isn't put away.
    const mine = found.find(([x]) => x === 'planned' || !((r.hidden as string[] | null) ?? []).includes(x));
    if (!mine) continue;
    if (!groups.has(mine[0])) groups.set(mine[0], []);
    groups.get(mine[0])!.push({ key: r.key, name: r.name || r.email, email: r.email ?? null, phone: r.phone ?? null, lang: r.language === 'ru' ? 'ru' : 'en', why: mine[1], stopped: !!r.stopped });
  }
  return { groups: ORDER.filter((x) => groups.has(x)).map((reason) => ({ reason, people: groups.get(reason)! })) };
}

export async function followUpAction(user: User, d: CoachFollowUpActionInput): Promise<CoachFollowUp> {
  const p = await find(d.key), a = (p.athlete_id as string | null) ?? null, c = a ? null : (p.contact_id as string);
  const mine = a ? sql`athlete_id = ${a}` : sql`contact_id = ${c}`;
  const put = (reason: string, until: Date, note: string | null = null) => sql`INSERT INTO follow_ups (athlete_id, contact_id, reason, until, note, set_by) VALUES (${a}, ${c}, ${reason}, ${until}, ${note}, ${user.id})
    ON CONFLICT (${a ? sql`athlete_id` : sql`contact_id`}, reason) DO UPDATE SET until = EXCLUDED.until, note = EXCLUDED.note, set_by = EXCLUDED.set_by, at = now()`;
  const inDays = (n: number) => new Date(Date.now() + n * DAY);
  if (d.action === 'plan') {
    const [t] = /^\d{4}-\d\d-\d\d$/.test(d.date ?? '') ? await sql`SELECT (${d.date!}::date + time '06:00') AT TIME ZONE ${ZONE} AS at`.catch(() => []) : [];
    if (!t) throw new InputError('Choose a day.');
    await put('planned', t.at as Date, d.note?.trim() || null);
  } else if (d.action === 'write') {
    const subject = d.subject?.trim(), body = d.body?.trim();
    if (!p.email) throw new InputError('There is no email address here.');
    if ((await sql`SELECT 1 FROM email_stops WHERE address = ${p.email}`).length) throw new InputError('They asked for no more emails. Call or text them instead.');
    if (!subject || !body) throw new InputError('Write a subject and a message.');
    const esc = body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    await sendFromOlga({ to: p.email as string, subject, text: body, html: `<div style="font:16px/1.5 Arial,sans-serif;white-space:pre-wrap">${esc.replace(/https:\/\/[^\s<]+[^\s<.,!?)]/g, (u) => `<a href="${u.replace(/"/g, '&quot;')}">${u}</a>`)}</div>` });
    await sql`INSERT INTO people_notes (athlete_id, contact_id, kind, body, written_by) VALUES (${a}, ${c}, 'sent', ${`${subject}\n${body}`}, ${user.id})`;
  }
  // Written to, or done: put away. It comes back in two weeks if nothing changed.
  if (d.action !== 'plan' && d.reason) {
    if (d.reason !== 'planned') await put(d.reason, inDays(d.action === 'later' ? LATER_DAYS : DONE_DAYS));
    else if (d.action === 'later') await sql`UPDATE follow_ups SET until = ${inDays(LATER_DAYS)} WHERE reason = 'planned' AND ${mine}`;
    else await sql`DELETE FROM follow_ups WHERE reason = 'planned' AND ${mine}`;
  }
  return followUp();
}

/** Counted by the month people signed up in, and where they are now: "January brought 40, 18 of them pay". */
export async function growth(month?: string): Promise<CoachGrowth> {
  const people = await sql`SELECT coalesce(p.via, 'Added by hand') AS source, p.stage, p.contact_id IS NOT NULL AND p.known_at < p.joined_at AS knew_us, to_char(p.joined_at AT TIME ZONE ${ZONE}, 'YYYY-MM') AS month,
      EXISTS (SELECT 1 FROM results r WHERE r.athlete_id = p.athlete_id) AS trained
    FROM (${PEOPLE}) p WHERE p.athlete_id IS NOT NULL AND p.joined_at IS NOT NULL`;
  const sent = await sql`SELECT e.id, e.subject, e.list, coalesce(e.started_at, e.sent_at) AS at, to_char(coalesce(e.started_at, e.sent_at) AT TIME ZONE ${ZONE}, 'YYYY-MM') AS month,
      count(*) FILTER (WHERE s.status = 'sent')::int AS sent, count(s.clicked_at)::int AS clicked, count(j.id)::int AS joined, count(j.id) FILTER (WHERE m.status = 'active')::int AS paying
    FROM emails e JOIN email_sends s ON s.email_id = e.id LEFT JOIN athletes j ON s.contact_id IS NOT NULL AND lower(j.email) = lower(s.address) AND j.joined_at BETWEEN s.at AND s.at + interval '14 days' LEFT JOIN memberships m ON m.athlete_id = j.id
    WHERE e.status IN ('sending', 'sent') GROUP BY e.id ORDER BY at DESC`;
  const row = (source: string, list: typeof people | Record<string, any>[]) => ({ source, joined: list.length, trained: list.filter((p) => p.trained).length, card: list.filter((p) => p.stage === 'trial').length, paying: list.filter((p) => p.stage === 'paying').length,
    left: list.filter((p) => p.stage === 'left' || p.stage === 'archived').length, knewUs: list.filter((p) => p.knew_us).length });
  const now = month ? people.filter((p) => p.month === month) : [...people];
  // Friends' invites are one source, whoever sent them.
  const of = (p: Record<string, any>) => (/^Invited by /.test(p.source) ? 'Invited by a friend' : p.source as string);
  return { months: [...new Set([...people, ...sent].map((x) => x.month as string))].filter(Boolean).sort().reverse(), totals: row('Everyone', now),
    sources: [...new Set(now.map(of))].map((s) => row(s, now.filter((p) => of(p) === s))).sort((a, b) => b.joined - a.joined || a.source.localeCompare(b.source)),
    emails: sent.filter((e) => !month || e.month === month).map((e) => ({ id: e.id as string, subject: e.subject as string, at: new Date(e.at).toISOString(), sent: e.sent as number, clicked: e.clicked as number, joined: e.joined as number, paying: e.paying as number, outside: e.list === 'people' || e.list === 'people_list' })) };
}
