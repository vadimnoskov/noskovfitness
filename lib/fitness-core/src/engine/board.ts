/**
 * What the Program screen shows and counts about a planned workout: its short name, how much work it is, the muscles it
 * loads and the rows of the Level 2 guide's worksheet it ticks; and, over several weeks, how the coach's rules are kept.
 * The server works out the facts of each day (it has the logged times), the console adds them up.
 */
import type { Workout, WorkoutTags } from '../model/types';
import { FAMILY_BY_ID } from '../movements/catalog';
import { nameOf } from '../movements/resolver';
import { structureLabel, workoutTitle } from '../workouts/format';
import { workAmount } from '../workouts/amount';
import { isCardioDay, isShortMix } from './balance';
import { mondayOf } from './outline';
import { heavyReps, isHeavyDay } from './planner';
import type { ProgrammingPolicy } from './policy';
import { heavyAfterVolume, sharedAreas, stressOf, type MuscleArea, type Stress } from './stress';
import { worksheetRows } from './worksheet';

type Bench = { category: string; label?: string } | null | undefined;
const isNamed = (b: Bench) => !!b && b.category !== 'lift';

export interface WorkoutFacts {
  /** Benchmark name, or its movements ("Thruster + Pull-up", at most three). */
  short: string;
  /** Its format in a few words ("21-15-9 for time"). */
  format: string;
  minutes?: number;
  reps: number; meters: number;
  /** Working reps of a heavy day. */
  heavyReps?: number;
  stress: Stress;
  /** Worksheet rows it ticks, by id, with how many of its movements do. */
  rows: Record<string, number>;
  cardio: boolean; shortMix: boolean; skill: boolean; benchmark: boolean;
}

const MAX_NAMES = 3;
export function shortTitle(w: Workout, benchmark?: Bench): string {
  if (isNamed(benchmark)) return workoutTitle({ ...w, benchmark: benchmark as never });
  const names = [...new Set(w.movements.map((m) => nameOf(m.movement)))];
  if (!names.length) return workoutTitle(w);
  return names.length > MAX_NAMES ? `${names.slice(0, 2).join(' + ')} + ${names.length - 2} more` : names.join(' + ');
}

/** "5-5-5-5-5" reads faster as "5×5"; several lifts show their different schemes. */
export function shortFormat(w: Workout): string {
  const s = w.structure;
  if (s.kind !== 'sets') return structureLabel(s);
  const one = (x: number[]) => (x.length > 2 && x.every((r) => r === x[0]) ? `${x.length}×${x[0]}` : x.join('-'));
  return [...new Set(w.movements.map((m) => one(m.sets ?? s.scheme)))].slice(0, 3).join(' · ') || one(s.scheme);
}

export function workoutFacts(w: Workout, tags: WorkoutTags, minutes?: number, benchmark?: Bench): WorkoutFacts {
  const a = workAmount(w), rows: Record<string, number> = {}, working = heavyReps({ workout: w, tags });
  for (const m of w.movements) for (const r of worksheetRows(m.movement)) rows[r.id] = (rows[r.id] ?? 0) + 1;
  return {
    short: shortTitle(w, benchmark), format: shortFormat(w), ...(minutes ? { minutes: Math.round(minutes) } : {}), reps: a.reps, meters: a.meters,
    ...(working ? { heavyReps: working } : {}), stress: stressOf(w), rows, cardio: isCardioDay(tags), shortMix: isShortMix(tags, minutes),
    skill: w.movements.some((m) => FAMILY_BY_ID[m.movement.family]?.facts?.skill === 'high'), benchmark: isNamed(benchmark),
  };
}

/** A planned workout as the board counts it. */
export interface BoardItem { date: string; tags: WorkoutTags; facts: WorkoutFacts }

export interface WeekCheck { workouts: number; heavy: number; cardio: number; skill: number; benchmarks: number }
/** One week (by its Monday). A cardio day has nothing but cardio on it, as the planner counts it. */
export function weekCheck(items: BoardItem[], monday: string): WeekCheck {
  const mine = items.filter((x) => mondayOf(x.date) === monday), dates = [...new Set(mine.map((x) => x.date))];
  const on = (d: string) => mine.filter((x) => x.date === d);
  return {
    workouts: mine.length, heavy: dates.filter((d) => on(d).some((x) => isHeavyDay(x.tags))).length, cardio: dates.filter((d) => on(d).every((x) => x.facts.cardio)).length,
    skill: mine.filter((x) => x.facts.skill).length, benchmarks: mine.filter((x) => x.facts.benchmark).length,
  };
}

const nextDay = (d: string) => new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10);
/** Neighbouring days: heavy work after high volume for the same muscles, and any muscles both days load. */
export function neighbours(items: BoardItem[]): { heavyAfterVolume: { date: string; area: MuscleArea }[]; sameMuscles: { date: string; areas: MuscleArea[] }[] } {
  const byDate = new Map<string, BoardItem[]>();
  for (const x of items) byDate.set(x.date, [...(byDate.get(x.date) ?? []), x]);
  const stress = (xs: BoardItem[]): Stress => ({ volume: Object.assign({}, ...xs.map((x) => x.facts.stress.volume)), heavy: Object.assign({}, ...xs.map((x) => x.facts.stress.heavy)) });
  const out: ReturnType<typeof neighbours> = { heavyAfterVolume: [], sameMuscles: [] };
  for (const [date, xs] of byDate) {
    const next = byDate.get(nextDay(date));
    if (!next) continue;
    const a = stress(xs), b = stress(next), hit = heavyAfterVolume(a, b), same = sharedAreas(a, b);
    if (hit) out.heavyAfterVolume.push({ date: nextDay(date), area: hit.area });
    else if (same.length) out.sameMuscles.push({ date: nextDay(date), areas: same });
  }
  return out;
}

export interface RuleCheck { ok: boolean; have: number; of: number }
/** How the coach's rules hold over some weeks. Weeks with nothing planned are left out. */
export function ruleChecks(items: BoardItem[], rules: ProgrammingPolicy['rules']) {
  const weeks = [...new Set(items.map((x) => mondayOf(x.date)))].map((m) => weekCheck(items, m));
  const count = (list: unknown[], ok: number): RuleCheck => ({ ok: ok === list.length, have: ok, of: list.length });
  const working = items.filter((x) => x.facts.heavyReps), near = neighbours(items);
  const mix = items.length ? Math.round((items.filter((x) => x.facts.shortMix).length * 100) / items.length) : 0;
  return {
    heavyPerWeek: count(weeks, weeks.filter((w) => w.heavy >= rules.heavyPerWeek).length),
    cardioPerWeek: count(weeks, weeks.filter((w) => w.cardio >= rules.cardioPerWeek).length),
    maxBenchmarksPerWeek: count(weeks, weeks.filter((w) => w.benchmarks <= rules.maxBenchmarksPerWeek).length),
    heavyRepsMax: count(working, working.filter((x) => !rules.heavyRepsMax || x.facts.heavyReps! <= rules.heavyRepsMax).length),
    shortMixShare: { ok: mix >= rules.shortMixShare, have: mix, of: rules.shortMixShare } as RuleCheck,
    skill: count(weeks, weeks.filter((w) => w.skill > 0).length),
    maxMinutes: count(items, items.filter((x) => (x.facts.minutes ?? 0) <= rules.maxMinutes).length),
    heavyAfterVolume: { ok: !near.heavyAfterVolume.length, have: near.heavyAfterVolume.length, of: 0 } as RuleCheck,
    sameMuscles: { ok: near.sameMuscles.length <= Math.ceil(weeks.length / 4), have: near.sameMuscles.length, of: 0 } as RuleCheck,
  };
}

/** Change one target of a section; the others share what is left in the proportions they had, so the section stays 100. */
export function moveTarget(section: Record<string, number>, bucket: string, value: number): Record<string, number> {
  const v = Math.max(0, Math.min(100, Math.round(value))), others = Object.keys(section).filter((k) => k !== bucket);
  const sum = others.reduce((a, k) => a + section[k]!, 0), out: Record<string, number> = { ...section, [bucket]: v };
  let left = 100 - v;
  others.forEach((k, i) => { const n = i === others.length - 1 ? left : Math.min(left, Math.round((sum ? section[k]! / sum : 1 / others.length) * (100 - v))); out[k] = n; left -= n; });
  return out;
}
