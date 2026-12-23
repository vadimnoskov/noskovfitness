/**
 * Which muscles a workout loads, and how (decision 0051): a lot of volume, or heavy. The planner uses it to keep the
 * same movers off back-to-back days, above all heavy work the day after high volume (coach, 2026-12-23: no heavy bench
 * press after a day of push-ups, no heavy squat after a day of lunges).
 *
 * The muscles come from each movement's own facts (main stress and also works). Running and the machines are left out:
 * their stress is cardio first, and a run the day before a lift is normal programming.
 */
import type { MovementPrescription, Workout } from '../model/types';
import { FAMILY_BY_ID, factsOf } from '../movements/catalog';
import { ESTIMATE_SCALE } from '../workouts/estimate';
import { isStrengthWork, movementModality } from '../workouts/tags';

export type MuscleArea = 'legs' | 'hips' | 'push' | 'pull' | 'midline';
export const AREA_LABEL: Record<MuscleArea, string> = { legs: 'legs', hips: 'hips and back', push: 'pressing', pull: 'pulling', midline: 'midline' };

/** Seconds of work for an area in one workout from which it counts as high volume: about 45 push-ups or pull-ups, 38 lunges, 58 air squats, 27 thrusters. */
export const HIGH_VOLUME_SEC = 75;
/** A movement counts this much for the muscles it only "also works". */
const ALSO = 0.5;

const WORDS: [RegExp, MuscleArea][] = [[/\blegs\b/, 'legs'], [/posterior chain/, 'hips'], [/\bpush\b|overhead/, 'push'], [/\bpull\b/, 'pull'], [/midline/, 'midline']];
/** For a movement the coach added, which has no reviewed stress yet: from its kind. */
const BY_PATTERN: Record<string, MuscleArea[]> = {
  squat: ['legs'], 'single-leg': ['legs'], jump: ['legs'], 'squat-press': ['legs', 'push'], 'squat-overhead': ['push', 'legs'], hinge: ['hips'], 'hinge-pull': ['hips'],
  clean: ['hips', 'legs'], snatch: ['hips', 'push'], 'clean-jerk': ['hips', 'push'], press: ['push'], 'vertical-push': ['push'], 'horizontal-push': ['push'], inversion: ['push'],
  'vertical-pull': ['pull'], 'horizontal-pull': ['pull'], 'pull-push': ['pull', 'push'], core: ['midline'], 'core-hang': ['midline'],
};
const areasIn = (s: string) => WORDS.filter(([rx]) => rx.test(s)).map(([, a]) => a);

/** The muscles a movement loads, 1 = mainly, 0.5 = as well. */
export function movementAreas(family: string): Map<MuscleArea, number> {
  const f = FAMILY_BY_ID[family], facts = factsOf(family), out = new Map<MuscleArea, number>();
  if (!f || f.modality === 'M') return out;
  // Nearly every movement works the midline a little: it only counts where it is the point.
  for (const a of areasIn(facts?.alsoWorks ?? '')) if (a !== 'midline') out.set(a, ALSO);
  for (const a of facts?.mainStress ? areasIn(facts.mainStress) : BY_PATTERN[f.pattern] ?? []) out.set(a, 1);
  return out;
}

function seconds(m: MovementPrescription, schemeReps?: number): number {
  const f = m.movement.family, facts = factsOf(f);
  if (m.distanceM) return m.distanceM * (facts?.secPerMeter ?? 0.5);
  if (m.calories) return m.calories * (facts?.secPerCalorie ?? 4);
  if (m.seconds && !m.reps) return m.seconds;
  return (m.reps ?? schemeReps ?? 10) * (facts?.secPerRep ?? (FAMILY_BY_ID[f]?.modality === 'G' ? 2.2 : 3));
}

/** Seconds of work per movement over the whole workout, before fatigue and rests. */
function workSeconds(w: Workout): number[] {
  const s = w.structure, n = w.movements.length;
  const scheme = 'scheme' in s && s.scheme ? s.scheme : undefined;
  if (s.kind === 'sets') return w.movements.map((m) => (m.sets ?? s.scheme).reduce((a, r) => a + seconds({ ...m, reps: undefined }, r), 0));
  if (s.kind === 'max') return w.movements.map(() => (s.what === 'load' ? 0 : (s.minutes ?? 1) * 60));
  if (s.kind === 'tabata') return w.movements.map(() => 160 * Math.max(1, (s.rounds ?? 1) / n));
  const expand = !!scheme && w.movements.some((m) => !m.reps && !m.distanceM && !m.calories && !m.seconds);
  const once = w.movements.map((m) => (expand ? scheme!.reduce((a, r) => a + seconds(m, m.reps ? undefined : r), 0) : seconds(m)));
  if (s.kind === 'skill-practice') return once.map(() => 0);
  if (s.kind === 'amrap') {
    const round = once.reduce((a, b) => a + b + 4, 0) * ESTIMATE_SCALE;
    return once.map((x) => (x * s.minutes * 60) / round);
  }
  const times = s.kind === 'emom' ? Math.max(1, Math.floor(s.minutes / n)) : s.rounds ?? 1;
  return once.map((x) => x * times);
}

/** The muscles a workout loads with high volume, and heavy; each with the movement that loads them most. */
export interface Stress { volume: Partial<Record<MuscleArea, string>>; heavy: Partial<Record<MuscleArea, string>> }

const cache = new WeakMap<Workout, Stress>();
export function stressOf(w: Workout): Stress {
  const known = cache.get(w);
  if (known) return known;
  const sec = workSeconds(w), strength = isStrengthWork(w);
  const sum = new Map<MuscleArea, { total: number; most: number; name: string }>();
  const heavy: Stress['heavy'] = {}, volume: Stress['volume'] = {};
  w.movements.forEach((m, i) => {
    const f = m.movement.family, name = FAMILY_BY_ID[f]?.baseName ?? FAMILY_BY_ID[f]?.name ?? f;
    for (const [a, share] of movementAreas(f)) {
      const x = sec[i]! * share, cur = sum.get(a) ?? { total: 0, most: 0, name };
      sum.set(a, { total: cur.total + x, ...(x > cur.most ? { most: x, name } : { most: cur.most, name: cur.name }) });
      if (strength && share === 1 && (m.load || movementModality(m) === 'W')) heavy[a] ??= name;
    }
  });
  for (const [a, x] of sum) if (x.total >= HIGH_VOLUME_SEC) volume[a] = x.name;
  const out = { volume, heavy };
  cache.set(w, out);
  return out;
}

/** The stress of a day: all its workouts together. */
export function dayStress(ws: Workout[]): Stress {
  const all = ws.map(stressOf);
  return { volume: Object.assign({}, ...all.map((s) => s.volume)), heavy: Object.assign({}, ...all.map((s) => s.heavy)) };
}

const areas = (r: Partial<Record<MuscleArea, string>>) => Object.keys(r) as MuscleArea[];

/** Heavy work for muscles that had high volume the day before: the area and both movements, or undefined. */
export function heavyAfterVolume(day: Stress, next: Stress): { area: MuscleArea; volume: string; heavy: string } | undefined {
  const a = areas(next.heavy).find((x) => day.volume[x]);
  return a && { area: a, volume: day.volume[a]!, heavy: next.heavy[a]! };
}

/** Muscles both days load, with high volume on at least one of them (two heavy days have their own rule). */
export function sharedAreas(a: Stress, b: Stress): MuscleArea[] {
  return areas({ ...a.volume, ...a.heavy }).filter((x) => (a.volume[x] && (b.volume[x] || b.heavy[x])) || (a.heavy[x] && b.volume[x]));
}
