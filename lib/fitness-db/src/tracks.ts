/**
 * The dumbbell track in the planner: candidates are the workouts that suit it as written plus the dumbbell versions of
 * the others (fitness-core tracks.ts). A dumbbell version is saved as its own workout (signature "db:<original id>",
 * not proposed on the full track) the first time the planner uses it, so its results and repeats are its own.
 */
import { toDumbbell, dumbbellReady, deriveTags, movementModality, keyOf, nameOf, FAMILY_BY_ID, type Candidate, type Track, type MovementRef } from '@workspace/fitness-core';
import { sql } from './client';

const PLACEHOLDER = 'db:';

export async function trackCandidates(candidates: Candidate[], track: Track): Promise<Candidate[]> {
  if (track !== 'dumbbell') return candidates;
  const rows = await sql`SELECT id, signature, movements FROM workouts WHERE signature LIKE 'db:%'`;
  const saved = new Map(rows.map((r) => [(r.signature as string).slice(3), { id: r.id as string, movements: r.movements }]));
  const out: Candidate[] = [];
  for (const c of candidates) {
    if (dumbbellReady(c.workout)) { out.push(c); continue; }
    const d = toDumbbell(c.workout);
    if (!d) continue;
    const s = saved.get(c.id);
    // A saved dumbbell version follows the current conversion (e.g. "or the heaviest pair here").
    if (s && JSON.stringify(s.movements) !== JSON.stringify(d.movements)) {
      await sql`UPDATE workouts SET movements = ${sql.json(d.movements as never)}, tags = ${sql.json(deriveTags(d) as never)} WHERE id = ${s.id}`;
    }
    const id = s?.id ?? `${PLACEHOLDER}${c.id}`;
    // A dumbbell version is its own workout: not the benchmark itself, and no repeat schedule of its own yet.
    out.push({ ...c, id, workout: { ...d, id }, tags: deriveTags(d), benchmark: null, repeat: null });
  }
  return out;
}

/** Save the dumbbell versions among `ids` that are not saved yet; returns placeholder → saved id. */
export async function saveConversions(ids: string[], candidates: Candidate[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const pid of new Set(ids.filter((i) => i.startsWith(PLACEHOLDER)))) {
    const c = candidates.find((x) => x.id === pid);
    if (!c) continue;
    const w = c.workout;
    const [row] = await sql`
      INSERT INTO workouts (signature, name, structure, movements, score_type, tags, source, programmable, programmable_reason)
      VALUES (${pid}, ${w.name ?? null}, ${sql.json(w.structure as never)}, ${sql.json(w.movements as never)}, ${w.scoreType}, ${sql.json(c.tags as never)},
              'dumbbell track', false, 'dumbbell version (dumbbell track only)')
      ON CONFLICT (signature) DO UPDATE SET signature = EXCLUDED.signature RETURNING id`;
    const id = row!.id as string;
    for (const [i, m] of w.movements.entries()) {
      const key = keyOf(m.movement);
      await sql`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${m.movement.family}, ${nameOf(m.movement)}, ${movementModality({ movement: m.movement })}, ${FAMILY_BY_ID[m.movement.family]!.pattern}, ${sql.json(m.movement as MovementRef as never)})
        ON CONFLICT (key) DO NOTHING`;
      await sql`INSERT INTO workout_movements (workout_id, position, movement_key) VALUES (${id}, ${i}, ${key}) ON CONFLICT DO NOTHING`;
    }
    map.set(pid, id);
  }
  return map;
}
