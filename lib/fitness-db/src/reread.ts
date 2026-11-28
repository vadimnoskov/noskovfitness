/**
 * Re-read library workouts whose stored reading lost their timed intervals ("Echo bike for 50 seconds, rest 10
 * seconds" read as bare machine lines). Their kept prescription text is parsed again with the current reader; only the
 * workouts it now reads as an interval clock are changed. Idempotent: a workout already read that way is skipped.
 */
import { parsePublishedRow, deriveTags, movementModality, keyOf, nameOf, FAMILY_BY_ID, type Workout, type MovementRef } from '@workspace/fitness-core';
import { sql } from './client';

export async function rereadIntervalWorkouts(): Promise<number> {
  const rows = await sql`SELECT id, original_text FROM workouts
    WHERE original_text ~* 'for [0-9]+ (seconds?|secs?|minutes?|mins?),? (then )?rest' AND NOT (structure->>'kind' = 'emom' AND movements->0 ? 'seconds')`;
  let changed = 0;
  for (const r of rows) {
    const w = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: r.original_text as string }).workout as Workout | undefined;
    if (!w || w.structure.kind !== 'emom' || !w.movements.length || !w.movements.every((m) => m.seconds)) continue;
    await sql.begin(async (tx) => {
      await tx`UPDATE workouts SET structure = ${tx.json(w.structure as never)}, movements = ${tx.json(w.movements as never)}, score_type = ${w.scoreType},
        tags = ${tx.json(deriveTags(w) as never)} WHERE id = ${r.id}`;
      await tx`DELETE FROM workout_movements WHERE workout_id = ${r.id}`;
      for (const [i, m] of w.movements.entries()) {
        const key = keyOf(m.movement);
        const f = FAMILY_BY_ID[m.movement.family]!;
        await tx`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${m.movement.family}, ${nameOf(m.movement)}, ${movementModality({ movement: m.movement })}, ${f.pattern}, ${tx.json(m.movement as MovementRef as never)})
          ON CONFLICT (key) DO NOTHING`;
        await tx`INSERT INTO workout_movements (workout_id, position, movement_key) VALUES (${r.id}, ${i}, ${key}) ON CONFLICT DO NOTHING`;
      }
    });
    changed++;
  }
  return changed;
}
