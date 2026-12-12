/**
 * Re-read library workouts whose stored reading lost their timed intervals ("Echo bike for 50 seconds, rest 10
 * seconds" read as bare machine lines). Their kept prescription text is parsed again with the current reader; only the
 * workouts it now reads as an interval clock are changed. Idempotent: a workout already read that way is skipped.
 */
import { parsePublishedRow, parseBtwbRow, parseLine, deriveTags, movementModality, keyOf, nameOf, FAMILY_BY_ID, type Workout, type MovementRef } from '@workspace/fitness-core';
import { sql } from './client';

export async function rereadIntervalWorkouts(): Promise<number> {
  const rows = await sql`SELECT id, original_text FROM workouts
    WHERE original_text ~* 'for [0-9]+ (seconds?|secs?|minutes?|mins?),? (then )?rest' AND NOT (structure->>'kind' = 'emom' AND movements->0 ? 'seconds')`;
  let changed = 0;
  for (const r of rows) {
    const w = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: r.original_text as string }).workout as Workout | undefined;
    if (!w || w.structure.kind !== 'emom' || !w.movements.length || !w.movements.every((m) => m.seconds)) continue;
    await saveReading(r.id as string, w);
    changed++;
  }
  return changed;
}

/** Store a new reading of a workout: structure, movements, score type, tags and its movement index. */
async function saveReading(id: string, w: Workout) {
    await sql.begin(async (tx) => {
      await tx`UPDATE workouts SET structure = ${tx.json(w.structure as never)}, movements = ${tx.json(w.movements as never)}, score_type = ${w.scoreType},
        tags = ${tx.json(deriveTags(w) as never)} WHERE id = ${id}`;
      await tx`DELETE FROM workout_movements WHERE workout_id = ${id}`;
      for (const [i, m] of w.movements.entries()) {
        const key = keyOf(m.movement);
        const f = FAMILY_BY_ID[m.movement.family]!;
        await tx`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${m.movement.family}, ${nameOf(m.movement)}, ${movementModality({ movement: m.movement })}, ${f.pattern}, ${tx.json(m.movement as MovementRef as never)})
          ON CONFLICT (key) DO NOTHING`;
        await tx`INSERT INTO workout_movements (workout_id, position, movement_key) VALUES (${id}, ${i}, ${key}) ON CONFLICT DO NOTHING`;
      }
    });
}

/**
 * Re-read workouts written as repeated efforts ("10 200-m sandbag runs / Rest as needed between efforts"), which were
 * read as bare movements with no distance. Idempotent: a workout already read as intervals is skipped.
 */
const EFFORTS_RE = String.raw`(^|\n)[0-9]+ [0-9]+[- ]?(m|meters?|metres?)\M`;
export async function rereadRepeatedEfforts(): Promise<number> {
  const rows = await sql`SELECT id, original_text FROM workouts
    WHERE original_text ~* ${EFFORTS_RE} AND structure->>'kind' <> 'intervals'`;
  let changed = 0;
  for (const r of rows) {
    const w = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: r.original_text as string }).workout as Workout | undefined;
    if (!w || w.structure.kind !== 'intervals' || w.movements.length !== 1 || !w.movements[0]!.distanceM) continue;
    await saveReading(r.id as string, w);
    changed++;
  }
  return changed;
}

/**
 * Two readings the earlier reader got wrong, fixed in place once:
 * - "50 double-unders, unbroken": the movement keeps "unbroken" (any source; only that flag is added).
 * - "250-m row, sub 0:52♀/0:45♂": a pace target was taken for a load line and the row was dropped (published workouts;
 *   saved only when the new reading keeps every movement and adds the missing ones).
 * Idempotent: a workout whose reading would not change is skipped.
 */
export async function rereadUnbrokenAndPace(): Promise<number> {
  const rows = await sql`SELECT id, source, structure, movements, score_type, original_text FROM workouts
    WHERE original_text ~* 'unbroken' OR (source = 'published' AND original_text ~ ${String.raw`[0-9]:[0-9][0-9] *[♀♂]`})`;
  let changed = 0;
  for (const r of rows) {
    const text = String(r.original_text);
    let w: Workout = { id: r.id, structure: r.structure, movements: r.movements, scoreType: r.score_type };
    if (r.source === 'published' && /\d:\d\d\s*[♀♂]/.test(text)) {
      const p = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: text }).workout as Workout | undefined;
      const fams = (x: Workout) => x.movements.map((m) => m.movement.family);
      if (p && p.movements.length > w.movements.length && fams(w).every((f) => fams(p).includes(f))) w = { ...w, structure: p.structure, movements: p.movements, scoreType: p.scoreType };
    }
    const unbroken = text.split('\n').filter((l) => /\bunbroken\b/i.test(l)).flatMap((l) => parseLine(l, 'male')).map((m) => keyOf(m.movement));
    const movements = w.movements.map((m) => (unbroken.includes(keyOf(m.movement)) && !m.params?.unbroken ? { ...m, params: { ...m.params, unbroken: true } } : m));
    w = { ...w, movements };
    if (JSON.stringify(w.movements) === JSON.stringify(r.movements) && JSON.stringify(w.structure) === JSON.stringify(r.structure)) continue;
    await saveReading(r.id as string, w);
    changed++;
  }
  return changed;
}

/**
 * "3 rounds of: 120 Air Squats / Rest 1 min" was read as 3 rounds for time and the rest was lost. A rest line inside the
 * rounds makes each round an effort of its own: 3 rounds (resting 1 minute between rounds). Only the structure and tags
 * change; the movements stay as read. Idempotent: only for-time rounds are looked at.
 */
const ROUNDS_RE = String.raw`(^|\n)\s*[0-9]+ rounds?( for time)?( of)?:?\s*(\n|$)`;
const REST_RE = String.raw`(^|\n)\s*rest(ing)? [0-9]+ (min|sec)`;
export async function rereadRoundsWithRest(): Promise<number> {
  const rows = await sql`SELECT id, name, structure, movements, score_type, original_text FROM workouts
    WHERE structure->>'kind' = 'for-time' AND structure ? 'rounds' AND original_text ~* ${ROUNDS_RE} AND original_text ~* ${REST_RE}`;
  let changed = 0;
  for (const r of rows) {
    const rest = (r.original_text as string).toLowerCase().match(/^\s*rest(?:ing)? (\d+) (min|sec)/m);
    // Timed stations ("1 minute of rowing") are scored by reps, not effort by effort: left as they are.
    if (!rest || (r.movements as { seconds?: number }[]).some((m) => m.seconds)) continue;
    const w: Workout = { id: r.id, name: r.name ?? undefined, movements: r.movements, scoreType: 'time',
      structure: { kind: 'intervals', rounds: r.structure.rounds, restSec: Number(rest[1]) * (rest[2] === 'min' ? 60 : 1), scored: 'time' } };
    await sql`UPDATE workouts SET structure = ${sql.json(w.structure as never)}, score_type = 'time', tags = ${sql.json(deriveTags(w) as never)} WHERE id = ${r.id}`;
    changed++;
  }
  return changed;
}

/**
 * Rounds each done for time with a written rest ("6 rounds, each round for time, of: … Resting 1:30 between each round")
 * lost the rest when it was written as minutes:seconds or in a sentence, and showed "rest as needed". Re-read once:
 * the structure gets the written rest (and "each round for time" rounds become efforts). Only the structure and tags
 * change, and only when the new reading has the same movements. Idempotent: a workout that already has its rest is skipped.
 */
const EACH_OR_REST_RE = String.raw`each round for time|rest(ing)?( for)?:? +[0-9]`;
export async function rereadRestTimes(): Promise<number> {
  const rows = await sql`SELECT id, name, source, structure, movements, original_text FROM workouts
    WHERE ((structure->>'kind' = 'intervals' AND structure->>'scored' = 'time' AND coalesce((structure->>'restSec')::int, 0) = 0 AND NOT structure ? 'workSec')
        OR (structure->>'kind' = 'for-time' AND structure ? 'rounds'))
      AND original_text ~* ${EACH_OR_REST_RE}`;
  let changed = 0;
  for (const r of rows) {
    const text = r.original_text as string;
    if ((r.movements as { seconds?: number }[]).some((m) => m.seconds)) continue; // timed stations are scored by reps
    const w = (r.source === 'BTWB import'
      ? parseBtwbRow({ Date: '2000-01-01', Workout: (r.name as string | null) ?? '', Description: text, 'Formatted Result': '0:00', Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout
      : parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: text }).workout) as Workout | undefined;
    const s = w?.structure;
    if (!w || s?.kind !== 'intervals' || s.scored !== 'time' || s.workSec) continue;
    if (r.structure.kind === 'intervals' && !s.restSec) continue;
    if (s.rounds !== (r.structure.rounds ?? s.rounds)) continue;
    const before = (r.movements as { movement: { family: string } }[]).map((m) => m.movement.family).join(',');
    if (w.movements.map((m) => m.movement.family).join(',') !== before) continue;
    const next: Workout = { id: r.id, name: r.name ?? undefined, movements: r.movements, scoreType: 'time', structure: s };
    await sql`UPDATE workouts SET structure = ${sql.json(s as never)}, score_type = 'time', tags = ${sql.json(deriveTags(next) as never)} WHERE id = ${r.id}`;
    changed++;
  }
  return changed;
}

/**
 * Strength days with several lifts, each with its own sets ("Shoulder press 1-1-1-1-1 reps / Push press 3-3-3-3-3 reps /
 * Push jerk 5-5-5-5-5 reps"), were read with the first lift's scheme for all of them, so the later lifts showed and
 * logged the wrong sets. Re-read once: each lift gets its own sets. Saved only when the new reading has the same lifts.
 * Idempotent: a workout whose lifts already carry their sets is skipped.
 */
const SCHEME_RE = String.raw`[0-9]+(-[0-9]+){2,}`;
export async function rereadLiftSets(): Promise<number> {
  const rows = await sql`SELECT id, name, source, structure, movements, original_text FROM workouts
    WHERE structure->>'kind' IN ('sets','max') AND jsonb_array_length(movements) > 1 AND movements::text NOT LIKE '%"sets"%'
      AND original_text ~ ${SCHEME_RE}`;
  let changed = 0;
  for (const r of rows) {
    const text = r.original_text as string;
    const w = (r.source === 'BTWB import'
      ? parseBtwbRow({ Date: '2000-01-01', Workout: (r.name as string | null) ?? '', Description: text, 'Formatted Result': '0 lbs', Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout
      : parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: text }).workout) as Workout | undefined;
    if (!w || w.structure.kind !== 'sets' || w.movements.filter((m) => m.sets).length < 2) continue;
    const before = (r.movements as { movement: { family: string } }[]).map((m) => m.movement.family).join(',');
    if (w.movements.map((m) => m.movement.family).join(',') !== before) continue;
    // Keep what was read before (loads, params) and add each lift's sets.
    const movements = (r.movements as Workout['movements']).map((m, i) => (w.movements[i]!.sets ? { ...m, sets: w.movements[i]!.sets } : m));
    await saveReading(r.id as string, { ...w, id: r.id as string, movements, scoreType: 'load' });
    changed++;
  }
  return changed;
}
