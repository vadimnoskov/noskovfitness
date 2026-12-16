/**
 * Pause membership (decision 0032): up to 90 days in any 12 months, in one go or several. A pause starts today and
 * ends on the chosen day; "I'm back" ends it today. Days used count from pauses that started in the last 365 days.
 */
import { sql } from '@workspace/fitness-db';
import type { User } from './accounts';
import { InputError } from './logging';
import { syncPause } from './billing';

export const MAX_PAUSE_DAYS = 90;
const DAY = 86400000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const at = (d: string) => Date.parse(`${d}T12:00:00Z`);

/** The pause someone is on today (or null): it covers today when starts <= today < ends. */
export async function currentPause(athleteId: string, today: string) {
  const [r] = await sql`SELECT id, starts::text AS starts, ends::text AS ends FROM membership_pauses
    WHERE athlete_id = ${athleteId} AND starts <= ${today} AND ends > ${today} ORDER BY starts DESC LIMIT 1`;
  return r ? { id: r.id as string, starts: r.starts as string, ends: r.ends as string } : null;
}

export async function pausedIds(ids: string[], today: string): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const rows = await sql`SELECT athlete_id, max(ends)::text AS ends FROM membership_pauses WHERE athlete_id IN ${sql(ids)} AND starts <= ${today} AND ends > ${today} GROUP BY athlete_id`;
  return new Map(rows.map((r) => [r.athlete_id as string, r.ends as string]));
}

export async function status(athleteId: string, today: string) {
  const since = iso(at(today) - 365 * DAY);
  const rows = await sql`SELECT starts::text AS starts, ends::text AS ends FROM membership_pauses WHERE athlete_id = ${athleteId} AND starts > ${since}`;
  const used = rows.reduce((s, r) => s + Math.max(0, Math.round((at(r.ends as string) - at(r.starts as string)) / DAY)), 0);
  const current = await currentPause(athleteId, today);
  return { current: current ? { starts: current.starts, ends: current.ends } : null, usedDays: used, leftDays: Math.max(0, MAX_PAUSE_DAYS - used), maxDays: MAX_PAUSE_DAYS };
}

/** Start a pause of `days` from today, or end the current one (`end`). */
export async function setPause(user: User, input: { days?: number; end?: boolean }, today: string) {
  const cur = await currentPause(user.id, today);
  if (input.end) {
    if (!cur) throw new InputError("You're not on a pause.");
    // Ending on the first day removes it; otherwise it ends today (today counts as back).
    if (cur.starts === today) await sql`DELETE FROM membership_pauses WHERE id = ${cur.id}`;
    else await sql`UPDATE membership_pauses SET ends = ${today} WHERE id = ${cur.id}`;
    await syncPause(user.id, null);
    return status(user.id, today);
  }
  if (cur) throw new InputError(`You're already on a pause until ${cur.ends}.`);
  const days = Math.round(Number(input.days));
  const s = await status(user.id, today);
  if (!Number.isFinite(days) || days < 7) throw new InputError('A pause is at least a week.');
  if (days > s.leftDays) throw new InputError(`You have ${s.leftDays} days of pause left in the last 12 months.`);
  const ends = iso(at(today) + days * DAY);
  await sql`INSERT INTO membership_pauses (athlete_id, starts, ends) VALUES (${user.id}, ${today}, ${ends})`;
  await syncPause(user.id, ends);
  return status(user.id, today);
}
