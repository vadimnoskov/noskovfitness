import { estimateMinutes } from './estimate';
import { workAmount } from './amount';
/**
 * Derived workout tags: the color-coded day header (modality pattern, load, time, volume, priority) is computed,
 * never typed, so the analysis map is always consistent. A coach override on Workout.tags wins.
 *
 * The bands are the ones of the Level 2 Training Guide's Programming Analysis Worksheet (decision 0052): time under 5,
 * 5–10, 11–20 and over 20 minutes; low under 50 reps or 800 m, high over 200 reps or 3,200 m (see amount.ts).
 */
import { FAMILY_BY_ID, factsOf, type Modality } from '../movements/catalog';
import { keyOf } from '../movements/resolver';
import type { Workout, WorkoutTags, TimeDomain, MovementPrescription } from '../model/types';

/**
 * Version of the tag derivation (this file, estimate.ts and their tables). Bump it whenever a change can move a stored
 * tag: the server recomputes stored tags once on start when the stored version differs.
 * 2: expanded round-by-round movement lists no longer multiplied by the scheme in time estimates.
 * 3: ESTIMATE_SCALE recalibrated after that fix (1.26 → 1.21).
 * 4: unweighted sets (pull-ups, dips) are no longer a heavy day.
 * 5: logged times decide again: a workout with finished Rx times takes its time domain from their median (the refresh had
 *    been replacing those with the estimate, so a 19-minute workout read as "medium").
 * 6: counted as the Level 2 guide does (decision 0052): AMRAP rounds, timed stations and Tabatas in the volume, 16 m = 1
 *    rep, its volume and time bands, load bands per lift, and no "bodyweight" for a loaded movement without a weight.
 */
export const TAGS_VERSION = 6;

export const TAG_POLICY = {
  /** Upper bounds in whole minutes: under 5, 5–10, 11–20; above long = endurance. */
  timeDomainMin: { short: 5, medium: 10, long: 20 },
  /** Total work in reps, 16 m = 1 rep: under low = low, over medium = high. */
  volumeReps: { low: 50, medium: 200 },
  /** Load bands for a male athlete, in lb; female bands are scaled by femaleRatio. */
  loadLb: {
    barbell: { light: 95, medium: 155 },
    dumbbell: { light: 35, medium: 50 }, // per dumbbell
    kettlebell: { light: 35, medium: 53 },
    other: { light: 20, medium: 45 }, // med ball, sandbag, plate
  },
  /** Barbell lifts with their own scale: the guide marks a 225 lb deadlift (Diane) medium, a 95 lb thruster is light. */
  liftLb: {
    deadlift: { light: 135, medium: 245 }, 'back-squat': { light: 135, medium: 225 }, 'front-squat': { light: 95, medium: 185 }, 'bench-press': { light: 115, medium: 185 },
    'overhead-squat': { light: 95, medium: 135 }, thruster: { light: 95, medium: 135 }, 'push-press': { light: 95, medium: 135 }, sdhp: { light: 95, medium: 135 },
    snatch: { light: 75, medium: 135 }, press: { light: 75, medium: 115 },
  } as Record<string, { light: number; medium: number }>,
  femaleRatio: 0.7,
};

const loadRank = { bodyweight: 0, light: 1, medium: 2, heavy: 3 } as const;

export function distinctMovements(w: Workout): MovementPrescription[] {
  const seen = new Set<string>();
  return w.movements.filter((m) => { const k = keyOf(m.movement); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Implements that put an external load in the athlete's hands (a plate jump's plate or a box is not a load). */
const CARRIED: ReadonlySet<string> = new Set(['barbell', 'dumbbell', 'kettlebell', 'medball', 'sandbag']);

/**
 * Modality of one prescribed movement. The Template's rule: W is an external load, G is bodyweight. So a bodyweight
 * lunge or step-up is G, and a pistol holding a kettlebell is W. Monostructural movements stay M whatever is carried.
 */
export function movementModality(m: Pick<MovementPrescription, 'movement'> & { load?: MovementPrescription['load'] }): Modality {
  const f = FAMILY_BY_ID[m.movement.family];
  const base = f?.modality ?? 'G';
  if (base === 'M') return 'M';
  const imp = m.movement.implement ?? f?.implements[0];
  if (base === 'W' && imp === 'bodyweight' && !m.load) return 'G'; // "weighted step-ups, 4-4-4" carry a load
  // Loaded gymnastics (a pistol holding a kettlebell, a weighted sit-up) needs a weight in the prescription; dumbbells
  // under the hands for push-ups or planks are a support, not a load.
  if (base === 'G' && m.load && imp && CARRIED.has(imp) && !factsOf(m.movement.family)?.supportOnly) return 'W';
  return base;
}

export function modalityPattern(w: Workout): Modality[] {
  return distinctMovements(w).map(movementModality);
}

/**
 * Strength work: sets (1–5 style) or a max lift, with an external load: a barbell, dumbbell or kettlebell lift, or added
 * weight. Sets of unweighted pull-ups or dips are not a heavy day (coach, 2026-11-28).
 */
export function isStrengthWork(w: Workout): boolean {
  const s = w.structure;
  if (s.kind === 'max' && s.what === 'load') return true;
  if (s.kind !== 'sets') return false;
  return w.movements.some((m) => !!m.load || movementModality(m) === 'W');
}

const implementOf = (m: MovementPrescription) => m.movement.implement ?? FAMILY_BY_ID[m.movement.family]?.implements[0];

/** The band of the heaviest weight in the prescription; undefined when it gives none. */
function heaviestBand(w: Workout, sex: 'male' | 'female'): WorkoutTags['load'] | undefined {
  let best: WorkoutTags['load'] | undefined;
  const k = sex === 'female' ? TAG_POLICY.femaleRatio : 1;
  const take = (b: WorkoutTags['load']) => { if (!best || loadRank[b] > loadRank[best]) best = b; };
  for (const m of w.movements) {
    if (m.load?.percentOf) { take(m.load.percentOf.pct >= 80 ? 'heavy' : 'medium'); continue; }
    const lb = (sex === 'female' ? m.load?.female ?? m.load?.male : m.load?.male ?? m.load?.female);
    if (!lb) continue;
    const lbs = m.load?.unit === 'kg' ? lb * 2.20462 : lb, imp = implementOf(m), p = TAG_POLICY.loadLb;
    const band = imp === 'barbell' ? TAG_POLICY.liftLb[m.movement.family] ?? p.barbell : imp === 'dumbbell' ? p.dumbbell : imp === 'kettlebell' ? p.kettlebell : p.other;
    // Two pounds of room, so 95 lb is a woman's 135 lb and kilo plates land in the band of their pound twin.
    take(lbs <= band.light * k + 2 ? 'light' : lbs <= band.medium * k + 2 ? 'medium' : 'heavy');
  }
  return best;
}

/**
 * A barbell movement without a weight, in a workout that is not a strength day: how heavy the workout is cannot be told
 * from the text ("5 push jerks", "bodyweight bench presses"), so the coach sets it (2026-12-23: these must not count as
 * bodyweight). A load the coach set (Workout.tags) settles it.
 */
export function loadUnknown(w: Workout): boolean {
  if (w.tags?.load || isStrengthWork(w) || heaviestBand(w, 'male') === 'heavy') return false;
  return w.movements.some((m) => implementOf(m) === 'barbell' && !m.load);
}

export function loadBand(w: Workout, sex: 'male' | 'female' = 'male'): WorkoutTags['load'] {
  if (isStrengthWork(w)) return 'heavy';
  const known = heaviestBand(w, sex);
  if (known) return known;
  if (loadUnknown(w)) return 'medium'; // held for the coach; see WorkoutTags.loadUnknown
  // A dumbbell, kettlebell or ball without a weight in the text is still a load.
  return w.movements.some((m) => CARRIED.has(implementOf(m) ?? '') && movementModality(m) === 'W') ? 'light' : 'bodyweight';
}

/** The guide's bands: under 5 minutes, 5–10, 11–20, over 20 (minutes rounded, so 10:20 is still 5–10). */
export function timeDomainOf(minutes: number | undefined): Exclude<TimeDomain, 'heavy'> | undefined {
  if (minutes === undefined) return undefined;
  const t = TAG_POLICY.timeDomainMin, whole = Math.round(minutes);
  return minutes < t.short ? 'short' : whole <= t.medium ? 'medium' : whole <= t.long ? 'long' : 'endurance';
}

/** Minutes of work: fixed by the structure for time-priority workouts, otherwise from a result or the coach's target. */
export function workMinutes(w: Workout, resultSec?: number): number | undefined {
  const s = w.structure;
  if (s.kind === 'amrap') return s.minutes;
  if (s.kind === 'emom') return s.minutes;
  if (s.kind === 'tabata') return 4 * (s.rounds ?? 1);
  if (s.kind === 'skill-practice') return s.minutes;
  if (s.kind === 'max' && s.minutes) return s.minutes;
  if (resultSec) return resultSec / 60;
  if (w.targetMinutes) return (w.targetMinutes[0] + w.targetMinutes[1]) / 2;
  // No result and no coach target: estimate it (fixed-time formats are exact, a cap bounds the estimate).
  return estimateMinutes(w) ?? (s.kind === 'for-time' && s.capMin ? s.capMin : undefined);
}

export function deriveTags(w: Workout, opts: { resultSec?: number; amrapRounds?: number; sex?: 'male' | 'female' } = {}): WorkoutTags {
  const s = w.structure;
  const pattern = modalityPattern(w);
  const minutes = workMinutes(w, opts.resultSec);
  const reps = workAmount(w, opts.amrapRounds).total;
  const v = TAG_POLICY.volumeReps;
  const strength = isStrengthWork(w);
  const priority: WorkoutTags['priority'] = ['amrap', 'emom', 'tabata'].includes(s.kind) || (s.kind === 'intervals' && s.scored !== 'time') || (s.kind === 'max' && !!s.minutes) ? 'time' : 'task';
  const td: TimeDomain = strength ? 'heavy' : timeDomainOf(minutes) ?? 'medium';
  const pathway: WorkoutTags['pathway'] = strength || (minutes !== undefined && minutes < 2) ? 'phosphagen' : td === 'short' || td === 'medium' ? 'glycolytic' : 'oxidative';
  const computed: WorkoutTags = {
    modalityPattern: pattern,
    movementCount: pattern.length,
    load: loadBand(w, opts.sex),
    volume: reps < v.low ? 'low' : reps <= v.medium ? 'medium' : 'high',
    timeDomain: td,
    priority,
    pathway,
    ...(loadUnknown(w) ? { loadUnknown: true } : {}),
  };
  return { ...computed, ...w.tags };
}

/** Total reps for a for-time workout when every movement is counted in reps ("Time capped: ___ / 180 reps"). */
export function prescribedReps(w: Workout): number | undefined {
  if (w.structure.kind !== 'for-time') return undefined;
  const s = w.structure;
  const scheme = s.scheme ? s.scheme.reduce((a, b) => a + b, 0) : undefined;
  let total = 0;
  for (const m of w.movements) {
    if (m.distanceM || m.calories || m.seconds) return undefined;
    if (m.reps) total += m.reps;
    else if (scheme) total += scheme;
    else return undefined;
  }
  return total * (s.rounds ?? 1);
}

/**
 * Movements whose amount (reps, distance, calories or time) was not read from the text, in a timed workout without a
 * rep scheme. A card then shows a bare "Air Bike" line; the workout is shown as written so it can still be understood.
 */
export function amountsMissing(w: Workout): MovementPrescription[] {
  const s = w.structure;
  if (s.kind === 'sets' || s.kind === 'max' || s.kind === 'tabata' || ('scheme' in s && s.scheme?.length)) return [];
  return w.movements.filter((m) => m.reps === undefined && m.distanceM === undefined && m.calories === undefined && m.seconds === undefined);
}
