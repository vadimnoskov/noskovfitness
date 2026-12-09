/**
 * Stored tags are derived data. When the derivation changes (TAGS_VERSION in fitness-core is bumped), the stored
 * copies are recomputed once and the version is recorded in app_meta. Cheap check first, so a normal start does no work.
 */
import { deriveTags, movementModality, TAGS_VERSION, type Workout, type MovementRef } from '@workspace/fitness-core';
import { sql } from './client';

const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

const ensureMeta = () => sql`CREATE TABLE IF NOT EXISTS app_meta (key text PRIMARY KEY, value text NOT NULL)`;

/** True when stored tags predate the current derivation. */
export async function tagsAreStale(): Promise<boolean> {
  await ensureMeta();
  const [v] = await sql`SELECT value FROM app_meta WHERE key = 'tags_version'`;
  if (v?.value !== String(TAGS_VERSION)) return true;
  // Older derivation changes from before the version was recorded.
  const [w] = await sql`
    SELECT EXISTS (SELECT 1 FROM workouts WHERE coalesce(tags->>'timeDomain', '') <> 'heavy'
      AND (structure->>'kind' = 'sets' OR (structure->>'kind' = 'max' AND structure->>'what' = 'load'))) AS stale`;
  if (w!.stale) return true;
  const [m] = await sql`SELECT EXISTS (SELECT 1 FROM movements WHERE family IN ('lunge', 'step-up') AND modality = 'W'
      AND coalesce(ref->>'implement', 'bodyweight') = 'bodyweight') AS stale`;
  return Boolean(m!.stale);
}

/**
 * Workout tags that differ from what they should be now. They use the typical (median) finished Rx time when there is
 * one, as at import; else the estimate. `id` limits it to one workout.
 */
async function workoutTagChanges(id?: string): Promise<{ id: string; tags: unknown }[]> {
  const ws = await sql`SELECT w.id, w.name, w.structure, w.movements, w.score_type, w.tags, w.tags_override, w.target_minutes,
      (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY (r.score->>'timeSec')::numeric) FROM results r
        WHERE r.workout_id = w.id AND r.as_prescribed AND r.completed AND r.score ? 'timeSec') AS med
    FROM workouts w ${id ? sql`WHERE w.id = ${id}` : sql``}`;
  const out: { id: string; tags: unknown }[] = [];
  for (const r of ws) {
    const w: Workout = { id: r.id, name: r.name ?? undefined, structure: r.structure, movements: r.movements, scoreType: r.score_type,
      ...(r.tags_override ? { tags: r.tags_override } : {}),
      ...(r.target_minutes?.length === 2 ? { targetMinutes: [Number(r.target_minutes[0]), Number(r.target_minutes[1])] as [number, number] } : {}) };
    const t = deriveTags(w, r.med ? { resultSec: Number(r.med) } : {});
    if (JSON.stringify(t) !== JSON.stringify(r.tags)) out.push({ id: r.id, tags: t });
  }
  return out;
}

/** After a result is logged or deleted: the workout's time domain follows its logged times. */
export async function refreshWorkoutTags(id: string): Promise<void> {
  for (const u of await workoutTagChanges(id)) await sql`UPDATE workouts SET tags = ${sql.json(u.tags as never)} WHERE id = ${u.id}`;
}

/** Recompute workout, result and movement tags. Returns how many rows changed. */
export async function refreshDerivedTags(): Promise<{ workouts: number; results: number; movements: number }> {
  const wUpd = await workoutTagChanges();
  for (const part of chunk(wUpd, 500)) {
    await sql`UPDATE workouts w SET tags = x.tags FROM jsonb_to_recordset(${sql.json(part as never)}) AS x(id uuid, tags jsonb) WHERE w.id = x.id`;
  }

  const rs = await sql`SELECT r.id, r.performed, r.score, r.tags, a.sex FROM results r JOIN athletes a ON a.id = r.athlete_id`;
  const rUpd: { id: string; tags: unknown }[] = [];
  for (const r of rs) {
    const t = deriveTags(r.performed as Workout, { resultSec: r.score?.timeSec, amrapRounds: r.score?.rounds, sex: r.sex });
    if (JSON.stringify(t) !== JSON.stringify(r.tags)) rUpd.push({ id: r.id, tags: t });
  }
  for (const part of chunk(rUpd, 500)) {
    await sql`UPDATE results r SET tags = x.tags FROM jsonb_to_recordset(${sql.json(part as never)}) AS x(id uuid, tags jsonb) WHERE r.id = x.id`;
  }

  const ms = await sql`SELECT key, ref, modality FROM movements`;
  let movements = 0;
  for (const m of ms) {
    const mod = movementModality({ movement: m.ref as MovementRef });
    if (mod !== m.modality) { await sql`UPDATE movements SET modality = ${mod} WHERE key = ${m.key}`; movements++; }
  }
  await ensureMeta();
  await sql`INSERT INTO app_meta (key, value) VALUES ('tags_version', ${String(TAGS_VERSION)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return { workouts: wUpd.length, results: rUpd.length, movements };
}
