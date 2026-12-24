/**
 * How far ahead people see their program's workouts in the app (decision 0054): today and the next N days, moving one day
 * every day. Set per program in the console; a challenge starts at 7, other programs have no limit until the coach sets one.
 * The server leaves later workouts out, so the phone never gets them. The console always shows the whole plan.
 */
import { sql } from '@workspace/fitness-db';
import { InputError } from './logging';

const NO_LIMIT = -1;
export const MAX_DAYS_AHEAD = 60;
const CHALLENGE_DAYS = 7;

/** The limit in force: a number of days, or null for no limit. */
export const daysAheadOf = (saved: number | null | undefined, track: string | null | undefined): number | null =>
  saved === null || saved === undefined ? (track === 'challenge' ? CHALLENGE_DAYS : null) : saved < 0 ? null : saved;

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const plusDays = (day: string, n: number) => isoDay(Date.parse(day) + n * 86400000);

/** The person's today: what the phone says when that can be true somewhere right now, otherwise New York's. */
export function personToday(said: string | undefined, now = Date.now()): string {
  if (said && said >= isoDay(now - 12 * 3600000) && said <= isoDay(now + 14 * 3600000)) return said;
  return new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

/** The last day whose workouts people in this program see now; null = no limit. */
export async function visibleThrough(groupId: string, today: string): Promise<string | null> {
  const [g] = await sql`SELECT track, days_ahead FROM groups WHERE id = ${groupId}`;
  const n = daysAheadOf(g?.days_ahead as number | null | undefined, g?.track as string | undefined);
  return n === null ? null : plusDays(today, n);
}

export async function setDaysAhead(groupId: string, days: number | null) {
  if (days !== null && (!Number.isInteger(days) || days < 0 || days > MAX_DAYS_AHEAD)) throw new InputError(`Choose 0 to ${MAX_DAYS_AHEAD} days, or no limit.`);
  const [g] = await sql`UPDATE groups SET days_ahead = ${days ?? NO_LIMIT} WHERE id = ${groupId} RETURNING id`;
  if (!g) throw new InputError('Program not found.', 404);
}
