/**
 * Warm-ups: which one a day shows, and the coach's ways to change it.
 *
 * A day shows, in order: the coach's warm-up for that day, else the coach's saved warm-up for the workout,
 * else the suggested one (rule-based, lib/fitness-core/src/workouts/warmup.ts). Same for the whole family.
 * The coach can also keep their own warm-ups as templates to pick for any day.
 */
import { sql } from '@workspace/fitness-db';
import { suggestWarmUp, warmUpText, estimateMinutes, withCap, mondayOf, isShortTest, writtenPractice, type Workout, type WorkoutTags, type WarmUpOptions } from '@workspace/fitness-core';

export type WarmUpSource = 'day' | 'workout' | 'suggested';
export interface DayWarmUp { text: string; source: WarmUpSource; suggested: string; minutes: number; workoutText: string | null }

export function resolveWarmUp(workout: Workout, tags: WorkoutTags | undefined, dayText: string | null, workoutText: string | null, opts: WarmUpOptions = {}): DayWarmUp {
  const s = suggestWarmUp(workout, tags ?? undefined, opts);
  const suggested = warmUpText(s);
  const text = dayText?.trim() ? dayText : workoutText?.trim() ? workoutText : suggested;
  const source: WarmUpSource = dayText?.trim() ? 'day' : workoutText?.trim() ? 'workout' : 'suggested';
  return { text, source, suggested, minutes: s.minutes, workoutText: workoutText ?? null };
}

/**
 * Days with room for more. Their warm-up adds a 10–15 minute skill practice, or mobility in the home programs (Minimal
 * and the challenge), where that practice does not fit:
 *  - every day with 8 minutes of work or less, such as Fran (coach, 2026-12-23),
 *  - the lightest planned day of each week in [from, to]: the non-heavy proposed or approved day with the shortest
 *    estimated work (all its workouts together), if that is 12 minutes or less (coach: not every week is fine), and
 *  - every day built around a short test (a max set, 100 double-unders…): a test leaves room for practice
 *    (coach, 2026-12-09: "a skill practice is also very welcomed").
 */
export async function lightDays(groupId: string, from: string, to: string): Promise<Map<string, true | 'mobility'>> {
  const [g] = await sql`SELECT track FROM groups WHERE id = ${groupId}`;
  const rows = await sql`SELECT d.date::text AS date, d.seq, w.id, w.structure, w.movements, w.score_type, w.tags, w.original_text
    FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
    WHERE d.group_id = ${groupId} AND d.status IN ('proposed','approved') AND d.date BETWEEN (${from}::date - 6) AND (${to}::date + 6)
    ORDER BY d.date, d.seq`;
  const byDate = new Map<string, { min: number; heavy: boolean; unknown: boolean; test: boolean }>();
  for (const r of rows) {
    const workout: Workout = { id: r.id, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type };
    const min = estimateMinutes(workout);
    const d = byDate.get(r.date) ?? { min: 0, heavy: false, unknown: false, test: false };
    d.min += min ?? 0; d.unknown ||= !min; d.heavy ||= r.tags?.timeDomain === 'heavy';
    if (r.tags && isShortTest({ workout, tags: r.tags, minutes: min, practice: writtenPractice(r.original_text) })) d.test = true;
    byDate.set(r.date, d);
  }
  const extra = ['minimal', 'challenge'].includes(g?.track) ? 'mobility' : true;
  const out = new Map<string, true | 'mobility'>();
  const best = new Map<string, { date: string; min: number }>();
  for (const [date, d] of byDate) {
    if (d.test) out.set(date, extra);
    if (d.heavy || d.unknown) continue;
    if (d.min <= SHORT_DAY_MIN) out.set(date, extra);
    const wk = mondayOf(date);
    const cur = best.get(wk);
    if (!cur || d.min < cur.min) best.set(wk, { date, min: d.min });
  }
  for (const b of best.values()) if (b.min <= 12) out.set(b.date, extra);
  return out;
}
/** A day with this much work or less is not a full session. */
const SHORT_DAY_MIN = 8;
/** Implements at a location (for picking a warm-up complex). */
export const implementsOf = (items: { implement: string; quantity: number }[] | null | undefined) =>
  items ? new Set(items.filter((i) => i.quantity > 0).map((i) => i.implement)) : undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? '');
export const MAX_WARM_UP = 4000;
const clean = (t: string) => t.replace(/\r\n/g, '\n').trim().slice(0, MAX_WARM_UP);

/**
 * Coach changes a day's warm-up. scope=day: this day only (empty text = back to the workout's saved or suggested one).
 * scope=workout: save as the workout's warm-up for every time it is programmed (empty = forget it), and clear this
 * day's own text so the saved one shows.
 */
export async function setWarmUp(f: FormData) {
  const id = str(f, 'id'), text = clean(str(f, 'text')), scope = str(f, 'scope') === 'workout' ? 'workout' : 'day';
  if (scope === 'day') {
    await sql`UPDATE program_days SET warm_up = ${text || null}, updated_at = now() WHERE id = ${id}`;
    return;
  }
  await sql.begin(async (tx) => {
    const [d] = await tx`UPDATE program_days SET warm_up = NULL, updated_at = now() WHERE id = ${id} RETURNING main_workout_id`;
    if (d) await tx`UPDATE workouts SET warm_up = ${text || null} WHERE id = ${d.main_workout_id}`;
  });
}

export async function saveWarmUpTemplate(f: FormData) {
  const name = str(f, 'name').trim().slice(0, 60), text = clean(str(f, 'text'));
  if (!name || !text) return;
  await sql`INSERT INTO warm_up_templates (name, body) VALUES (${name}, ${text}) ON CONFLICT (name) DO UPDATE SET body = EXCLUDED.body`;
}

export async function deleteWarmUpTemplate(f: FormData) {
  await sql`DELETE FROM warm_up_templates WHERE id = ${str(f, 'templateId')}`;
}

export async function listWarmUpTemplates() {
  return (await sql`SELECT id, name, body FROM warm_up_templates ORDER BY lower(name)`).map((r) => ({ id: r.id as string, name: r.name as string, body: r.body as string }));
}
