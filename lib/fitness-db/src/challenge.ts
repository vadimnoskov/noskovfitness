/**
 * Challenge programs (decisions 0041, 0047). A challenge's program is built from another program (Minimal Equipment):
 * from the day it exists, each week's first five training days of that program go on Monday to Friday (weekends are
 * rest days; a missed day can be made up then). The coach can write a Sunday park workout on the program's Sundays;
 * only people marked as coming to the park see it. The challenge itself only counts (Sunday-to-Saturday weeks, up to
 * per_week each). Days are kept in step whenever the program is read, like a following program.
 */
import { sql } from './client';
import { syncFollower } from './follow';

const DAY = 86400000;
export const addDaysIso = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const dow = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();

/** The first day of the challenge week holding `date`. */
export function challengeWeekStart(date: string, weekStart = 0): string {
  return addDaysIso(date, -((dow(date) - weekStart + 7) % 7));
}

/** Challenge weeks (their first days) that overlap from..to, inside the challenge's dates. */
export function challengeWeeks(c: { starts: string; ends: string; week_start: number }, from = c.starts, to = c.ends): string[] {
  const out: string[] = [];
  const lo = from < c.starts ? c.starts : from, hi = to > c.ends ? c.ends : to;
  if (lo > hi) return out;
  for (let w = challengeWeekStart(lo, c.week_start); w <= hi; w = addDaysIso(w, 7)) if (addDaysIso(w, 6) >= c.starts) out.push(w);
  return out;
}

export type SourceDay = { id: string; date: string; seq: number; status: string; workoutId: string; name: string | null };

/** The source program's workouts in a challenge week, in order (what the coach picks Sunday's from). */
export async function sourceWeek(sourceGroupId: string, leaderId: string, weekStart: string): Promise<SourceDay[]> {
  const to = addDaysIso(weekStart, 6);
  await syncFollower(sourceGroupId, leaderId, weekStart, to);
  const rows = await sql`SELECT d.id, d.date::text AS date, d.seq, d.status, w.id AS wid, w.name FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
    WHERE d.group_id = ${sourceGroupId} AND d.date BETWEEN ${weekStart} AND ${to} AND d.status IN ('proposed','approved','done') ORDER BY d.date, d.seq`;
  return rows.map((r) => ({ id: r.id as string, date: r.date as string, seq: r.seq as number, status: r.status as string, workoutId: r.wid as string, name: (r.name as string | null) ?? null }));
}

/** A source program's training day: its workouts in order (a short test comes with its part B). */
export type SourceDate = { date: string; days: SourceDay[] };
export function byDate(days: SourceDay[]): SourceDate[] {
  const out: SourceDate[] = [];
  for (const d of days) { const last = out[out.length - 1]; if (last?.date === d.date) last.days.push(d); else out.push({ date: d.date, days: [d] }); }
  return out;
}

/** The three training days of a week: Sunday's (the coach's choice or the first) and the next two. */
export function weekPicks(days: SourceDay[], pick?: { sundayFrom: string | null } | null): { slot: 'sunday' | 'home'; date: SourceDate }[] {
  const dates = byDate(days);
  if (!dates.length) return [];
  const sunday = (pick?.sundayFrom && dates.find((d) => d.date === pick.sundayFrom)) || dates[0]!;
  return [{ slot: 'sunday' as const, date: sunday }, ...dates.filter((d) => d !== sunday).slice(0, 2).map((date) => ({ slot: 'home' as const, date }))];
}

const todayNY = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/** The Monday of the week holding `date`. */
export const mondayOf = (date: string) => addDaysIso(date, -((dow(date) + 6) % 7));

/**
 * Keep a challenge program's days in step with its source program for from..to (decision 0047). Every week, from
 * today on, the source week's first five training days go on Monday to Friday; Saturday and Sunday stay rest days,
 * except a Sunday park workout the coach writes (shown only to people who come to the park). Days the sync didn't
 * write (the coach's), days already done and days before today are never touched. Returns how many days changed.
 */
export async function syncChallengeProgram(groupId: string, from: string, to: string, leaderId = 'family'): Promise<number> {
  const [c] = await sql`SELECT id, source_group_id FROM challenges WHERE group_id = ${groupId} ORDER BY starts DESC LIMIT 1`;
  if (!c?.source_group_id) return 0;
  const today = todayNY();
  const lo = from < today ? today : from;
  const hi = to > addDaysIso(today, 70) ? addDaysIso(today, 70) : to;
  if (lo > hi) return 0;
  const [g] = await sql`SELECT default_equipment_id FROM groups WHERE id = ${groupId}`;
  let changed = 0;
  for (let w = mondayOf(lo); w <= hi; w = addDaysIso(w, 7)) {
    const dates = byDate(await sourceWeek(c.source_group_id as string, leaderId, w)).slice(0, 5);
    const want = dates.flatMap((sd, i) => sd.days.map((day, k) => ({ day, seq: k + 1, date: addDaysIso(w, i) })))
      .filter((p) => p.date >= lo && p.date <= hi);
    const mine = await sql`SELECT id, date::text AS date, seq, status, main_workout_id, origin FROM program_days
      WHERE group_id = ${groupId} AND date BETWEEN ${lo > w ? lo : w} AND ${addDaysIso(w, 6) < hi ? addDaysIso(w, 6) : hi}`;
    const ours = (m: (typeof mine)[number]) => (m.origin as { by?: string } | null)?.by === 'challenge';
    const kept = new Set<string>();
    for (const p of want) {
      const here = mine.find((m) => m.date === p.date && m.seq === p.seq);
      const origin = { by: 'challenge', challenge: c.id, slot: 'home', from: p.day.id, fromDate: p.day.date };
      if (here) {
        kept.add(here.id as string);
        if (!ours(here) || here.status === 'done' || here.status === 'skipped') continue;
        const o = here.origin as { slot?: string; from?: string };
        if (here.main_workout_id === p.day.workoutId && o.slot === 'home' && o.from === p.day.id) continue;
        await sql`UPDATE program_days SET main_workout_id = ${p.day.workoutId}, status = 'approved', origin = ${sql.json(origin as never)}, updated_at = now() WHERE id = ${here.id}`;
      } else {
        await sql`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
          VALUES (${groupId}, ${p.date}, ${p.seq}, 'approved', ${(g?.default_equipment_id as string | null) ?? null}, ${p.day.workoutId}, ${sql.json(origin as never)}, '[]'::jsonb, '[]'::jsonb)`;
      }
      changed++;
    }
    for (const m of mine) {
      if (kept.has(m.id as string) || !ours(m) || m.status === 'done' || m.status === 'skipped') continue;
      await sql`DELETE FROM program_days WHERE id = ${m.id}`;
      changed++;
    }
  }
  return changed;
}
