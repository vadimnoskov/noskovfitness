/**
 * Library review (decision 0040). Every workout has a review status: todo (needs review), reviewed (the planner may
 * propose it), hidden (kept, never proposed, out of the way) or deleted (a published workout the coach removed; kept as
 * a row only so a library import never brings it back). The crossfit.com text is kept in published_text so the coach's
 * edits (original_text) can be compared with it, and text_check says whether the planner's reading keeps every number
 * of the written text.
 *
 * On first start the starting marks are set once: lifts and max efforts, named benchmarks (Girls, Heroes, Open, tests),
 * crossfit.com workouts whose reading matches the text, the coach's own workouts and history workouts done on two or
 * more days are Reviewed. Everything else needs review. Nothing is deleted.
 */
import { textCheck, withCap, type Workout } from '@workspace/fitness-core';
import { sql } from './client';

const META = 'library_review_v1';
const ensureMeta = () => sql`CREATE TABLE IF NOT EXISTS app_meta (key text PRIMARY KEY, value text NOT NULL)`;
const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** match / differs for one workout row (null when it has no written text). */
export function checkRow(r: { name?: string | null; structure: unknown; movements: unknown; score_type: string; original_text?: string | null }) {
  if (!r.original_text?.trim()) return { check: null, missing: null };
  const w = { name: r.name ?? undefined, structure: withCap(r.structure as Workout['structure'], r.original_text), movements: r.movements, scoreType: r.score_type } as Workout;
  const c = textCheck(r.original_text, w);
  return { check: c.ok ? 'match' : 'differs', missing: c.ok ? null : c.missing.slice(0, 12) };
}

/** Recompute the text check of these workouts (all workouts with written text when ids is omitted). */
export async function recheckText(ids?: string[]): Promise<number> {
  const rows = ids
    ? (ids.length ? await sql`SELECT id, name, structure, movements, score_type, original_text FROM workouts WHERE id = ANY(${ids})` : [])
    : await sql`SELECT id, name, structure, movements, score_type, original_text FROM workouts WHERE original_text IS NOT NULL AND coalesce(source, '') <> 'minimal track'`;
  const data = rows.map((r) => ({ id: r.id as string, ...checkRow(r as never) }));
  for (const part of chunk(data, 500)) {
    await sql`UPDATE workouts w SET text_check = x.check, text_missing = x.missing
      FROM jsonb_to_recordset(${sql.json(part as never)}) AS x(id uuid, "check" text, missing jsonb) WHERE w.id = x.id`;
  }
  return data.length;
}

/** First start only: keep the crossfit.com text, check every text and set the starting marks. Returns how many were marked Reviewed. */
export async function seedLibraryReview(): Promise<number | null> {
  await ensureMeta();
  const [done] = await sql`SELECT value FROM app_meta WHERE key = ${META}`;
  if (done) {
    // Workouts added since (imports, history): check their text.
    const ids = await sql`SELECT id FROM workouts WHERE text_check IS NULL AND original_text IS NOT NULL AND coalesce(source, '') <> 'minimal track'`;
    if (ids.length) await recheckText(ids.map((r) => r.id as string));
    return null;
  }
  await sql`UPDATE workouts SET published_text = original_text WHERE source = 'published' AND published_text IS NULL`;
  await recheckText();
  await sql`UPDATE workouts SET review_status = 'hidden' WHERE programmable_reason = 'excluded by coach' AND review_status = 'todo'`;
  const marked = await applyStartingMarks();
  await sql`INSERT INTO app_meta (key, value) VALUES (${META}, ${new Date().toISOString()}) ON CONFLICT (key) DO NOTHING`;
  return marked;
}

/**
 * The starting rules (only on workouts that still need review): lifts and max efforts, named benchmarks, crossfit.com
 * workouts whose reading matches the text, the coach's own and history workouts done on 2+ days become Reviewed.
 * Used once on first start for everything, then by the library import for the workouts it adds.
 */
export async function applyStartingMarks(ids?: string[]): Promise<number> {
  if (ids && !ids.length) return 0;
  const marked = await sql`
    UPDATE workouts w SET review_status = 'reviewed', reviewed_at = now()
    WHERE w.review_status = 'todo' AND w.programmable AND coalesce(w.source, '') NOT IN ('minimal track', 'designer')
      ${ids ? sql`AND w.id = ANY(${ids})` : sql``} AND (
      w.benchmark IS NOT NULL
      OR w.structure->>'kind' IN ('sets', 'max')
      OR (w.source = 'published' AND w.text_check = 'match')
      OR w.source = 'coach'
      OR (coalesce(w.source, '') <> 'published' AND (SELECT count(DISTINCT r.date) FROM results r WHERE r.workout_id = w.id) >= 2))
    RETURNING w.id`;
  return marked.length;
}
