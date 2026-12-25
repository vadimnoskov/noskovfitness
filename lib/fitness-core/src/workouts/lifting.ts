/**
 * Heavy days (decision 0062): how a lifting workout is run and logged on the phone. The rest clock, the sets to do and
 * the log's boxes come from this plan. Undefined for anything that isn't lifting for load.
 */
import type { MovementPrescription, Workout } from '../model/types';
import { FAMILY_BY_ID } from '../movements/catalog';
import { nameOf } from '../movements/resolver';
import { liftSets } from './format';
import { movementModality } from './tags';

export interface LiftPlan {
  /** max: build up to the day's heaviest; sets: a scheme such as 5-5-5-5-5; clock: a set every minute, every 2 minutes … */
  kind: 'max' | 'sets' | 'clock';
  /** The heavy sets in order, lift after lift (none for a max). `reps` is null when the text doesn't say. */
  sets: { lift: number; name: string; reps: number | null }[];
  /** The reps a max counts for ("Back Squat : 5 Rep Max" = 5). */
  maxReps: number | null;
  /** A prescribed rest between heavy sets. */
  restSec: number | null;
  /** A new set starts this often (kind clock). */
  everySec: number | null;
  /** Starts with an empty bar. */
  barbell: boolean;
}

const isBarbell = (m: MovementPrescription | undefined) => !!m && (m.movement.implement ?? FAMILY_BY_ID[m.movement.family]?.implements[0]) === 'barbell';

export function liftPlan(w: Pick<Workout, 'structure' | 'movements' | 'scoreType' | 'name'>): LiftPlan | undefined {
  const s = w.structure, ms = w.movements;
  // Slow home versions of a heavy day (tempo with light dumbbells) keep the ordinary clock.
  if (ms.some((m) => m.params?.slow)) return undefined;
  const one = ms.length === 1 ? ms[0]! : undefined;
  const base = { maxReps: null, restSec: null, everySec: null, barbell: !ms.length || isBarbell(ms[0]) };
  // Several lifts for a max (CrossFit Total) or one scheme shared by several movements have no single ladder to follow.
  if (ms.length <= 1 && s.kind === 'max' && s.what === 'load' && w.scoreType === 'load') {
    return { ...base, kind: 'max', sets: [], maxReps: Number(w.name?.match(/(\d+)\s*Rep Max/i)?.[1] ?? 0) || one?.reps || 1 };
  }
  if (s.kind === 'sets' && w.scoreType === 'load' && ms.length && (one || ms.every((m) => m.sets))) {
    const sets = liftSets(w)!.flatMap((l, lift) => l.scheme.map((reps) => ({ lift, name: l.name, reps })));
    return { ...base, kind: 'sets', sets, restSec: s.restSec ?? null };
  }
  if (!one) return undefined;
  const row = (n: number) => Array.from({ length: n }, () => ({ lift: 0, name: nameOf(one.movement), reps: one.reps ?? null }));
  if (s.kind === 'intervals' && s.scored === 'load' && w.scoreType === 'load') return { ...base, kind: 'sets', sets: row(s.rounds), restSec: s.restSec || null };
  // "Every 2 minutes for 20 minutes: 2 Power Clean": a lift in small sets, not a conditioning EMOM.
  if (s.kind === 'emom' && (w.scoreType === 'load' || w.scoreType === 'none') && movementModality(one) === 'W' && isBarbell(one)
    && (one.reps ?? 1) <= 5 && !one.calories && !one.distanceM && !one.seconds) {
    const everySec = s.everySec ?? 60, n = Math.floor((s.minutes * 60) / everySec);
    return n > 0 ? { ...base, kind: 'clock', sets: row(n), everySec } : undefined;
  }
  return undefined;
}
