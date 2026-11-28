/**
 * Workout levels, Fitness Level and imbalances, the way BTWB describes them (BTWB help, Analyze: "Workout Levels &
 * Fitness Levels", "What is Fitness Level", "How does the Imbalances feature work?"):
 *  - a Workout Level is where your best prescribed result of the last year falls among everyone's best results on that
 *    workout (its percentile), 1–99; we read it from the percentile tables (99th … 20th) by straight-line interpolation,
 *    so below the 20th it is "under 20", never guessed;
 *  - eight categories (Power Lifts, Olympic Lifts, Speed, Endurance, Bodyweight, Light, Heavy, Long); a category opens
 *    with 2 results and its level is their average; Fitness Level is the average of all 8, once all are open;
 *  - imbalances compare levels inside a group (e.g. back squat, front squat, overhead squat): a spread of 10+ is major,
 *    5–9 minor, under 5 balanced; missing results are listed so they can be logged.
 * The percentile tables are the coach's private copy (not in the repository); without them nothing is shown.
 */
import { benchmarkOf, normalizeWorkoutName } from './benchmarks';
import type { Workout } from '../model/types';

export const PERCENTILES = [99, 95, 90, 80, 75, 60, 50, 40, 25, 20] as const;
export type PctUnit = 'time' | 'lb' | 'lbx3' | 'lbx5' | 'reps' | 'rounds';
export interface PercentileRow { workout: string; unit: PctUnit; sex: 'male' | 'female'; values: number[] }

const toSec = (s: string) => s.split(':').reduce((a, p) => a * 60 + Number(p), 0);

/** Read the tab-separated tables: workout, unit, m/f, then the 99th … 20th percentile values. Lines starting with # are notes. */
export function parsePercentiles(tsv: string): PercentileRow[] {
  const out: PercentileRow[] = [];
  for (const line of tsv.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [workout, unit, sex, ...vals] = line.split('\t');
    if (!workout || !['time', 'lb', 'lbx3', 'lbx5', 'reps', 'rounds'].includes(unit!) || !['m', 'f'].includes(sex!) || vals.length !== PERCENTILES.length) continue;
    const values = vals.map((v) => (unit === 'time' ? toSec(v.trim()) : Number(v)));
    if (values.some((v) => !Number.isFinite(v))) continue;
    out.push({ workout: workout.trim(), unit: unit as PctUnit, sex: sex === 'm' ? 'male' : 'female', values });
  }
  return out;
}

/** Workouts are matched by name (benchmark names normalized, so "100 Burpees" = "Burpees : 100 Reps for Time"). */
export const workoutKey = (name: string) => (benchmarkOf(name)?.name ?? normalizeWorkoutName(name)).toLowerCase();

/** Level 20–99 from a value (lower is better for time); undefined below the 20th percentile. */
export function levelOf(row: PercentileRow, value: number): number | undefined {
  const lowerBetter = row.unit === 'time';
  const better = (a: number, b: number) => (lowerBetter ? a <= b : a >= b);
  const v = row.values;
  if (better(value, v[0]!)) return 99;
  for (let i = 0; i < v.length - 1; i++) {
    const hi = v[i]!, lo = v[i + 1]!;
    if (better(value, lo)) {
      const f = hi === lo ? 1 : (value - lo) / (hi - lo);
      return Math.round(PERCENTILES[i + 1]! + f * (PERCENTILES[i]! - PERCENTILES[i + 1]!));
    }
  }
  return undefined;
}

export interface LevelResult { date: string; score: { timeSec?: number; rounds?: number; reps?: number; loads?: number[] }; completed: boolean; asPrescribed: boolean; name: string; performed?: Workout; source?: string }

/** Barbell lifts whose sets from any lifting workout count (BTWB: "we compare your best deadlift set"), by table name. */
const LIFT_TABLES: Record<string, string> = { 'back-squat': 'Back Squat', 'front-squat': 'Front Squat', 'overhead-squat': 'Overhead Squat', deadlift: 'Deadlift',
  'bench-press': 'Bench Press', press: 'Shoulder Press', 'push-press': 'Push Press' };

/**
 * Sets of 1, 3 or 5 reps from a single-lift sets workout (e.g. "Back Squat 5-5-5-5-5"), as results on the lift's 1, 3 or
 * 5 rep max table. Reps are matched exactly (a set of 5 is compared with 5-rep maxes only): no conversion between rep counts.
 */
export function liftSetResults(r: LevelResult): LevelResult[] {
  const w = r.performed;
  if (!w || w.structure.kind !== 'sets' || w.movements.length !== 1 || !r.score.loads?.length) return [];
  const m = w.movements[0]!.movement;
  const lift = LIFT_TABLES[m.family];
  // Plain barbell lifts only (not box, pause, tempo, hang … versions).
  if (!lift || (m.implement && m.implement !== 'barbell') || m.variant || m.start || m.receive || m.style || m.position) return [];
  const best = new Map<number, number>();
  w.structure.scheme.forEach((n, i) => {
    const load = r.score.loads![i];
    if (load && [1, 3, 5].includes(n) && load > (best.get(n) ?? 0)) best.set(n, load);
  });
  return [...best].map(([n, load]) => ({ ...r, performed: undefined, name: `${lift} : ${n} Rep Max`, source: r.name, score: { loads: [load] } }));
}

/** The number a table compares: time in seconds, load in lb (× reps for multi-rep maxes), reps, or rounds with partials. */
export function valueFor(unit: PctUnit, r: LevelResult, units: 'lb' | 'kg', repsPerRound = 0): number | undefined {
  const s = r.score;
  if (unit === 'time') return r.completed && s.timeSec ? s.timeSec : undefined;
  if (unit === 'reps') return s.reps;
  if (unit === 'rounds') return s.rounds !== undefined ? s.rounds + (repsPerRound ? (s.reps ?? 0) / repsPerRound : 0) : undefined;
  const top = s.loads?.length ? Math.max(...s.loads) * (units === 'kg' ? 2.20462 : 1) : undefined;
  if (top === undefined) return undefined;
  return unit === 'lbx3' ? top * 3 : unit === 'lbx5' ? top * 5 : top;
}

/** Reps in one round, for rounds-with-partials tables (Cindy: 5 + 10 + 15). */
const ROUND_REPS: Record<string, number> = { cindy: 30 };

/** Fitness Level categories and the workouts in each (the FL badges on the tables). */
export const FL_CATEGORIES: { key: string; name: string; workouts: string[] }[] = [
  { key: 'power', name: 'Power lifts', workouts: ['Back Squat : 1 Rep Max', 'Deadlift : 1 Rep Max', 'Shoulder Press : 1 Rep Max', 'Bench Press : 1 Rep Max', 'Back Squat : 3 Rep Max', 'Back Squat : 5 Rep Max', 'Bench Press : 5 Rep Max'] },
  { key: 'olympic', name: 'Olympic lifts', workouts: ['Snatch : 1 Rep Max', 'Power Snatch : 1 Rep Max', 'Clean & Jerk : 1 Rep Max', 'Power Clean : 1 Rep Max', 'Squat Clean : 1 Rep Max', 'Push Jerk : 1 Rep Max'] },
  { key: 'speed', name: 'Speed', workouts: ['Run 400 m TT', 'Run 800 m TT', 'Row 500 m TT', 'Row 1000 m TT'] },
  { key: 'endurance', name: 'Endurance', workouts: ['Run 1 mi TT', 'Run 2 mi TT', 'Run 5 km TT', 'Row 2 km TT'] },
  { key: 'bodyweight', name: 'Bodyweight', workouts: ['Cindy', 'Annie', 'Burpees : 100 Reps for Time'] },
  { key: 'light', name: 'Light', workouts: ['Fran', 'Grace', 'Diane'] },
  { key: 'heavy', name: 'Heavy', workouts: ['DT'] },
  { key: 'long', name: 'Long', workouts: ['Murph'] },
];
/** A category opens with this many results (BTWB). */
export const FL_UNLOCK = 2;

/** Imbalance groups: each member is the best level among its workouts. */
export const IMBALANCE_GROUPS: { key: string; name: string; members: { name: string; workouts: string[] }[]; note?: string }[] = [
  { key: 'olympic', name: 'Olympic lifts', members: [
    { name: 'Snatch', workouts: ['Snatch : 1 Rep Max', 'Power Snatch : 1 Rep Max'] },
    { name: 'Clean', workouts: ['Squat Clean : 1 Rep Max', 'Power Clean : 1 Rep Max', 'Hang Power Clean : 1 Rep Max'] },
    { name: 'Jerk', workouts: ['Push Jerk : 1 Rep Max', 'Clean & Jerk : 1 Rep Max'] }] },
  { key: 'power', name: 'Power lifts', members: [
    { name: 'Deadlift', workouts: ['Deadlift : 1 Rep Max'] },
    { name: 'Back squat', workouts: ['Back Squat : 1 Rep Max', 'Back Squat : 3 Rep Max', 'Back Squat : 5 Rep Max'] },
    { name: 'Bench press', workouts: ['Bench Press : 1 Rep Max', 'Bench Press : 5 Rep Max'] },
    { name: 'Shoulder press', workouts: ['Shoulder Press : 1 Rep Max'] }] },
  { key: 'squats', name: 'Squats', note: 'A squat well below the lift it supports (e.g. front squat below the clean) points to strength.', members: [
    { name: 'Back squat', workouts: ['Back Squat : 1 Rep Max', 'Back Squat : 3 Rep Max', 'Back Squat : 5 Rep Max'] },
    { name: 'Front squat', workouts: ['Front Squat : 1 Rep Max', 'Front Squat : 3 Rep Max'] },
    { name: 'Overhead squat', workouts: ['Overhead Squat : 1 Rep Max'] }] },
  { key: 'running', name: 'Running', members: [
    { name: 'Short (400–800 m)', workouts: ['Run 400 m TT', 'Run 800 m TT'] },
    { name: 'Long (1 mile–5 km)', workouts: ['Run 1 mi TT', 'Run 2 mi TT', 'Run 5 km TT'] }] },
  { key: 'rowing', name: 'Rowing', members: [
    { name: 'Short (500–1000 m)', workouts: ['Row 500 m TT', 'Row 1000 m TT'] },
    { name: 'Long (2 km)', workouts: ['Row 2 km TT'] }] },
  { key: 'gymnastics', name: 'Gymnastics', note: 'Max sets only (unbroken efforts).', members: [
    { name: 'Pull-ups', workouts: ['Pull-ups : Max Set'] },
    { name: 'Strict pull-ups', workouts: ['Strict Pull-ups : Max Set'] },
    { name: 'Push-ups', workouts: ['Push-ups : Max Set'] },
    { name: 'Dips', workouts: ['Bar Dips : Max Set'] },
    { name: 'Strict handstand push-ups', workouts: ['Strict Handstand Push-ups : Max Set'] }] },
];
export const IMBALANCE = { major: 10, minor: 5 };

/** `source`: the workout the result came from when it is a set from another lifting workout (a working set reads lower than a max). */
export interface WorkoutLevel { workout: string; level?: number; under20?: boolean; date: string; value: number; source?: string }

/**
 * Best prescribed result in the 365 days to `asOf` on each table workout, and its level. Results are matched by name;
 * `units` is the athlete's unit for loads.
 */
export function workoutLevels(tables: PercentileRow[], results: LevelResult[], sex: 'male' | 'female', units: 'lb' | 'kg', asOf: string): Map<string, WorkoutLevel> {
  const from = new Date(Date.parse(`${asOf}T00:00:00Z`) - 365 * 86400000).toISOString().slice(0, 10);
  const byKey = new Map<string, LevelResult[]>();
  for (const r of results.flatMap((x) => [x, ...liftSetResults(x)])) {
    if (!r.asPrescribed || r.date < from || r.date > asOf) continue;
    const k = workoutKey(r.name);
    byKey.set(k, [...(byKey.get(k) ?? []), r]);
  }
  const out = new Map<string, WorkoutLevel>();
  for (const t of tables.filter((x) => x.sex === sex)) {
    const rs = byKey.get(workoutKey(t.workout)) ?? [];
    let best: WorkoutLevel | undefined;
    for (const r of rs) {
      const v = valueFor(t.unit, r, units, ROUND_REPS[workoutKey(t.workout)] ?? 0);
      if (v === undefined) continue;
      const level = levelOf(t, v);
      const cand: WorkoutLevel = { workout: t.workout, date: r.date, value: v, ...(r.source ? { source: r.source } : {}), ...(level !== undefined ? { level } : { under20: true }) };
      if (!best || (cand.level ?? 0) > (best.level ?? 0) || ((cand.level ?? 0) === (best.level ?? 0) && cand.date > best.date)) best = cand;
    }
    if (best) out.set(t.workout, best);
  }
  return out;
}

export interface CategoryLevel { key: string; name: string; level?: number; results: WorkoutLevel[]; open: boolean; missing: string[] }
export interface FitnessLevel { level?: number; categories: CategoryLevel[] }

/** Levels under 20 count as 20 in averages (an upper bound: the real level is lower). */
const lv = (w: WorkoutLevel) => w.level ?? 20;

export function fitnessLevel(levels: Map<string, WorkoutLevel>, tables: PercentileRow[]): FitnessLevel {
  const have = new Set(tables.map((t) => t.workout));
  const categories = FL_CATEGORIES.map((c) => {
    const ws = c.workouts.filter((w) => have.has(w));
    const results = ws.map((w) => levels.get(w)).filter((x): x is WorkoutLevel => !!x);
    const open = results.length >= FL_UNLOCK;
    return { key: c.key, name: c.name, results, open, missing: ws.filter((w) => !levels.has(w)),
      ...(open ? { level: Math.round(results.reduce((a, r) => a + lv(r), 0) / results.length) } : {}) };
  });
  const all = categories.every((c) => c.open);
  return { categories, ...(all ? { level: Math.round(categories.reduce((a, c) => a + c.level!, 0) / categories.length) } : {}) };
}

export interface Imbalance { key: string; name: string; note?: string; members: { name: string; level?: number; under20?: boolean; from?: string; date?: string; source?: string }[]; spread?: number; status: 'major' | 'minor' | 'balanced' | 'not enough'; lowest?: string; missing: string[] }

export function imbalances(levels: Map<string, WorkoutLevel>, tables: PercentileRow[]): Imbalance[] {
  const have = new Set(tables.map((t) => t.workout));
  return IMBALANCE_GROUPS.map((g) => {
    const members = g.members.map((m) => {
      const best = m.workouts.map((w) => levels.get(w)).filter((x): x is WorkoutLevel => !!x).sort((a, b) => lv(b) - lv(a))[0];
      return { name: m.name, ...(best ? { level: best.level, under20: best.under20, from: best.workout, date: best.date, ...(best.source ? { source: best.source } : {}) } : {}) };
    });
    const known = members.filter((m) => m.from);
    const missing = g.members.filter((m) => !members.find((x) => x.name === m.name)!.from).map((m) => m.workouts.find((w) => have.has(w)) ?? m.workouts[0]!);
    if (known.length < 2) return { key: g.key, name: g.name, ...(g.note ? { note: g.note } : {}), members, status: 'not enough' as const, missing };
    const vals = known.map((m) => m.level ?? 20);
    const spread = Math.max(...vals) - Math.min(...vals);
    const lowest = known.reduce((a, m) => ((m.level ?? 20) < (a.level ?? 20) ? m : a)).name;
    const status = spread >= IMBALANCE.major ? 'major' as const : spread >= IMBALANCE.minor ? 'minor' as const : 'balanced' as const;
    return { key: g.key, name: g.name, ...(g.note ? { note: g.note } : {}), members, spread, status, lowest, missing };
  });
}

/** Weakness-list keys suggested by a lagging gymnastics movement (the coach decides whether to add them). */
export const IMBALANCE_SKILL: Record<string, string> = { 'Strict pull-ups': 'pull-up', 'Pull-ups': 'pull-up', Dips: 'dip', 'Strict handstand push-ups': 'hspu', 'Push-ups': 'push-up' };
