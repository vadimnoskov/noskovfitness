/**
 * One name and one key per movement (decision 0050, step 4b): "Dumbbell Thruster" and "Double Dumbbell Thruster" were two
 * entries for the same thing. The movement list, the index of which workouts use what, and the clips' links are brought
 * together under the key the engine gives now. Workouts and logged results keep what was stored (they show the new name
 * anyway), so changing a movement from a pair to one dumbbell and back loses nothing. Runs at start and after such a
 * change; when everything is in order it only looks.
 */
import { FAMILIES, FAMILY_BY_ID, canonical, keyOf, nameOf, refOfKey, movementModality, type MovementRef, type PlannerFacts } from '@workspace/fitness-core';
import { sql } from './client';
import { loadMovementCatalog } from './movement-catalog';

export async function oneNamePerMovement(): Promise<{ merged: number; workouts: number; clips: number }> {
  await tidyFacts();
  return sql.begin(async (tx) => {
    const rows = await tx`SELECT wm.workout_id AS id, wm.position, wm.movement_key AS key, w.movements->wm.position->'movement' AS ref
      FROM workout_movements wm JOIN workouts w ON w.id = wm.workout_id`;
    const workouts = new Set<string>();
    for (const r of rows) {
      const ref = r.ref ? canonical(r.ref as MovementRef) : undefined, f = ref && FAMILY_BY_ID[ref.family], key = ref && keyOf(ref);
      if (!ref || !f || !key || key === r.key || ref.family !== (r.key as string).split('|')[0]) continue;
      await tx`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${ref.family}, ${nameOf(ref)}, ${movementModality({ movement: ref })}, ${f.pattern}, ${tx.json(ref as never)}) ON CONFLICT (key) DO NOTHING`;
      await tx`UPDATE workout_movements SET movement_key = ${key} WHERE workout_id = ${r.id} AND position = ${r.position}`;
      workouts.add(r.id as string);
    }
    let merged = 0;
    for (const m of await tx`SELECT key, ref FROM movements m WHERE key LIKE '%|count=%' AND NOT EXISTS (SELECT 1 FROM workout_movements wm WHERE wm.movement_key = m.key)`) {
      if (keyOf(m.ref as MovementRef) !== m.key) { await tx`DELETE FROM movements WHERE key = ${m.key}`; merged++; }
    }
    let clips = 0;
    for (const c of await tx`SELECT slug, movement_key FROM demo_clips WHERE movement_key LIKE '%|count=%'`) {
      const key = keyOf(refOfKey(c.movement_key as string));
      if (key !== c.movement_key) { await tx`UPDATE demo_clips SET movement_key = ${key}, updated_at = now() WHERE slug = ${c.slug}`; clips++; }
    }
    for (const c of await tx`SELECT slug, movement_key, also_keys FROM demo_clips WHERE array_to_string(also_keys, ' ') LIKE '%|count=%'`) {
      const was = c.also_keys as string[], now = [...new Set(was.map((k) => keyOf(refOfKey(k))))].filter((k) => k !== c.movement_key);
      if (now.join() !== was.join()) { await tx`UPDATE demo_clips SET also_keys = ${now}, updated_at = now() WHERE slug = ${c.slug}`; clips++; }
    }
    return { merged, workouts: workouts.size, clips };
  });
}

/** The same for home versions on the movements' records; and, once, Plank Pull-through is done with one dumbbell. */
async function tidyFacts(): Promise<void> {
  await sql`CREATE TABLE IF NOT EXISTS app_meta (key text PRIMARY KEY, value text NOT NULL)`;
  const once = (await sql`INSERT INTO app_meta (key, value) VALUES ('plank_pull_through_one_dumbbell', 'done') ON CONFLICT (key) DO NOTHING RETURNING key`).length > 0;
  let changed = 0;
  for (const f of FAMILIES) {
    if (!f.facts) continue;
    const home = f.facts.home?.map((h) => (h.to === 'same' ? h : { ...h, to: canonical(h.to) }));
    const facts: PlannerFacts = { ...f.facts, ...(home ? { home } : {}), ...(once && f.id === 'plank-pull-through' && !f.facts.dumbbells ? { dumbbells: 'one' as const } : {}) };
    if (facts.dumbbells === f.facts.dumbbells && (home ?? []).every((h, i) => h.to === 'same' || h.to === (f.facts!.home![i]!.to))) continue;
    await sql`UPDATE movement_families SET facts = ${sql.json(facts as never)}, updated_at = now() WHERE id = ${f.id}`;
    changed++;
  }
  if (changed) await loadMovementCatalog();
}
