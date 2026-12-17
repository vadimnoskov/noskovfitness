/**
 * Challenge programs (decision 0041). A challenge's program ("Sunday + 2") is built from another program (Minimal
 * Equipment): each challenge week (Sunday to Saturday) takes three of that program's workouts from the same week.
 * The Sunday one is the coach's pick (challenge_weeks), by default the week's first; the next two in order are the
 * home workouts, put on Tuesday and Thursday (members do them on any days). Days are kept in step whenever the program
 * is read, like a following program; days already done are never touched, and nothing is planned outside the challenge dates.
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

/** Keep a challenge program's days in step with its source program for from..to. Returns how many days changed. */
export async function syncChallengeProgram(groupId: string, from: string, to: string, leaderId = 'family'): Promise<number> {
  const [c] = await sql`SELECT id, starts::text AS starts, ends::text AS ends, week_start, source_group_id FROM challenges WHERE group_id = ${groupId} ORDER BY starts DESC LIMIT 1`;
  if (!c?.source_group_id) return 0;
  const weeks = challengeWeeks(c as never, from, to);
  if (!weeks.length) return 0;
  const [g] = await sql`SELECT default_equipment_id FROM groups WHERE id = ${groupId}`;
  const picks = new Map((await sql`SELECT week_start::text AS w, sunday_from::text AS f, sunday_seq FROM challenge_weeks WHERE challenge_id = ${c.id} AND week_start = ANY(${weeks})`)
    .map((r) => [r.w as string, { sundayFrom: r.f as string | null, sundaySeq: r.sunday_seq as number }]));
  let changed = 0;
  for (const w of weeks) {
    const chosen = weekPicks(await sourceWeek(c.source_group_id as string, leaderId, w), picks.get(w));
    // Sunday, then Tuesday and Thursday (inside the challenge dates); each with all of that training day's parts.
    const want = chosen.flatMap((p, i) => p.date.days.map((day, k) => ({ slot: p.slot, day, seq: k + 1, date: addDaysIso(w, [0, 2, 4][i]!) })))
      .filter((p) => p.date >= c.starts && p.date <= c.ends);
    const mine = await sql`SELECT id, date::text AS date, seq, status, main_workout_id, origin FROM program_days WHERE group_id = ${groupId} AND date BETWEEN ${w} AND ${addDaysIso(w, 6)}`;
    const kept = new Set<string>();
    for (const p of want) {
      const here = mine.find((m) => m.date === p.date && m.seq === p.seq);
      const origin = { by: 'challenge', challenge: c.id, slot: p.slot, from: p.day.id, fromDate: p.day.date };
      if (here) {
        kept.add(here.id as string);
        if (here.status === 'done' || here.status === 'skipped') continue;
        const o = here.origin as { slot?: string; from?: string };
        if (here.main_workout_id === p.day.workoutId && o.slot === p.slot && o.from === p.day.id) continue;
        await sql`UPDATE program_days SET main_workout_id = ${p.day.workoutId}, status = 'approved', origin = ${sql.json(origin as never)}, updated_at = now() WHERE id = ${here.id}`;
      } else {
        await sql`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
          VALUES (${groupId}, ${p.date}, ${p.seq}, 'approved', ${(g?.default_equipment_id as string | null) ?? null}, ${p.day.workoutId}, ${sql.json(origin as never)}, '[]'::jsonb, '[]'::jsonb)`;
      }
      changed++;
    }
    for (const m of mine) {
      if (kept.has(m.id as string) || m.status === 'done' || m.status === 'skipped') continue;
      await sql`DELETE FROM program_days WHERE id = ${m.id}`;
      changed++;
    }
  }
  return changed;
}
