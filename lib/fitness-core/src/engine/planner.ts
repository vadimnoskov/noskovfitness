/**
 * The programming engine. "Varied is not random": for each open training day it looks at what the last weeks
 * (done + already planned) contain, compares that mix to the coach's targets, and ranks candidate workouts by how
 * much they close the gaps. Hard rules filter first. Deterministic: same inputs → same plan.
 * It only proposes; the coach approves or edits.
 */
import { cellKey, gridColumn, GRID_COL_LABEL } from '../workouts/weakness';
import { plannedReps, volumeLabel, volumeKey, type UsualVolume } from '../workouts/volume';
import { isSingleRepMax } from '../workouts/rx';
import { amountsMissing, movementModality } from '../workouts/tags';
import { workAmount } from '../workouts/amount';
import { isCardioDay, isShortMix, schemeOf, sharesOf, type Section } from './balance';
import { worksheetRowsOfKey } from './worksheet';
import type { EquipmentProfile, WorkoutTags, Workout } from '../model/types';
import { keyOf } from '../movements/resolver';
import { FAMILY_BY_ID, factsOf } from '../movements/catalog';
import type { ProgrammingPolicy } from './policy';
import { checkEquipment } from './equipment';
import { AREA_LABEL, dayStress, heavyAfterVolume, sharedAreas, stressOf, type Stress } from './stress';
import { weekOutline, benchmarkDays, slotFit, mondayOf, type Slot } from './outline';

export interface Candidate {
  id: string;
  workout: Workout;
  tags: WorkoutTags;
  benchmark?: { category: string; retestEveryDays: number; label?: string } | null;
  /** Typical minutes (median result or structure); undefined when unknown. */
  minutes?: number;
  /** The published day already has a skill practice ("Practice SLIPS for 20 minutes, then…"): see writtenPractice. */
  practice?: boolean;
  /** Coach exception: may repeat every N days (until a date; `times` = how many more times), overriding the no-repeat rule. */
  repeat?: { everyDays: number; until?: string; times?: number; since?: string; from?: string } | null;
}

/**
 * How many days in a row would follow the published order if this candidate is picked: 1 = no link, 2 = it was published
 * right after the previous training day's workout, 3 = after the previous two as well (a copied stretch).
 */
export function publishedChain(c: Candidate, date: string, input: Pick<PlanInput, 'publishedNext'>, window: PastDay[]): number {
  const next = input.publishedNext;
  if (!next?.size) return 1;
  const before = window.filter((d) => d.date < date).slice(-2);
  const prev = before.at(-1), prev2 = before.length > 1 ? before[0] : undefined;
  if (!prev || days(prev.date, date) > 4) return 1;
  const linked = prev.workoutIds.filter((p) => next.get(p)?.has(c.id));
  if (!linked.length) return 1;
  if (prev2 && days(prev2.date, prev.date) <= 4 && prev2.workoutIds.some((q) => linked.some((p) => next.get(q)?.has(p)))) return 3;
  return 2;
}

const repsCache = new WeakMap<Candidate, Map<string, number> | null>();
/**
 * How many family members a candidate would ask for a volume jump: more than volumeJumpFactor × their most reps of a
 * movement in one workout in 12 months (from volumeJumpMinReps up). Undefined unless that is at least half of the people
 * with history of that movement.
 */
export function volumeJumpFor(c: Candidate, input: Pick<PlanInput, 'usualVolumes' | 'policy'>): { people: number; of: number; what: string } | undefined {
  const usual = input.usualVolumes;
  if (!usual?.length) return undefined;
  if (!repsCache.has(c)) repsCache.set(c, plannedReps(c.workout)?.reps ?? null);
  const reps = repsCache.get(c);
  if (!reps) return undefined;
  const factor = input.policy.rules.volumeJumpFactor ?? 2, min = input.policy.rules.volumeJumpMinReps ?? 30;
  let worst: { people: number; of: number; what: string } | undefined;
  for (const [k, n] of reps) {
    if (n < min) continue;
    const known = usual.filter((u) => (u.most.get(k) ?? 0) > 0);
    const jumped = known.filter((u) => n > factor * u.most.get(k)!);
    if (known.length && jumped.length * 2 >= known.length && (!worst || jumped.length > worst.people)) worst = { people: jumped.length, of: known.length, what: `${n} ${volumeLabel(k)}` };
    // Nobody has done this movement in the last 12 months (a new client, or a long gap): a lot of it is a jump too
    // (L1: increase volume slowly), from twice the usual threshold.
    else if (!known.length && n >= 2 * min && (!worst || usual.length > worst.people)) worst = { people: usual.length, of: usual.length, what: `${n} ${volumeLabel(k)}, none logged in 12 months` };
  }
  return worst;
}

/** High-skill movements (movement facts) in the workout that no member has logged in the last 12 months. */
export function unfamiliarSkills(c: Candidate, input: Pick<PlanInput, 'usualVolumes'>): string[] {
  const usual = input.usualVolumes;
  if (!usual?.length) return [];
  const out: string[] = [];
  for (const m of c.workout.movements) {
    const f = FAMILY_BY_ID[m.movement.family];
    if (f?.facts?.skill !== 'high' || out.includes(f.name)) continue;
    const key = volumeKey(m);
    if (!usual.some((u) => (u.most.get(key) ?? 0) > 0 || u.seen?.has(m.movement.family) || [...u.most.keys()].some((k) => k.split(':')[0] === m.movement.family))) out.push(f.name);
  }
  return out;
}

/** A coach-set repeat still in force on this date: from its start date (bring back), before its end date and with repeats left. */
export const repeatActive = (c: Candidate, date: string) => !!c.repeat && (!c.repeat.from || date >= c.repeat.from) && (!c.repeat.until || date <= c.repeat.until) && (c.repeat.times === undefined || c.repeat.times > 0);

/** A coach-set repeat that is active on this date and due (never done, or at least everyDays since last time). */
export function repeatDue(c: Candidate, date: string, last: string | undefined): boolean {
  if (!repeatActive(c, date)) return false;
  return !last || days(last, date) >= c.repeat!.everyDays;
}

/** A day already in the picture: done in history or planned. */
export interface PastDay { date: string; workoutIds: string[]; tags: WorkoutTags[]; movementKeys: string[]; heavy: boolean; benchmarkCount: number; liftTestCount?: number;
  /** The muscles it loads with high volume, and heavy (see stress.ts). */
  stress?: Stress;
  /** Its couplets and triplets of 15 minutes or less (see isShortMix). */
  shortMix?: number;
  /** Its workouts' formats ('tabata', 'emom', 'for-time'…). */
  kinds?: string[] }

export interface ScoreBreakdown { variety: number; freshness: number; weakness: number; benchmark: number; outline?: number; penalty: number; total: number; notes: string[]; why?: Why }
/** The facts behind a pick, for the "why this workout" card. Only the chosen workout carries it. */
export interface Why {
  /** Each part of the mix this workout belongs to: its share of the recent window against the target (%). */
  mix: { label: string; bucket: string; recent: number; target: number }[];
  windowDays: number; windowWorkouts: number;
  /** Its movements and how many days since each was last done (null = not within lookbackDays). */
  movements: { name: string; daysSince: number | null }[];
  lookbackDays: number;
  /** When this workout was last done or planned (null = never). */
  lastDone: string | null;
  /** Rules it was checked against, in plain words. */
  rules: string[];
}
export interface Proposal {
  date: string; candidateId: string; score: ScoreBreakdown; alternatives: { candidateId: string; score: ScoreBreakdown }[]; warnings: string[];
  /** A second workout the same day when the pick is a short test (see isShortTest): a heavy lift if the week has none yet, else a workout. */
  partB?: { candidateId: string; score: ScoreBreakdown; alternatives: { candidateId: string; score: ScoreBreakdown }[]; warnings: string[] };
}

export interface PlanInput {
  dates: string[];
  history: PastDay[];
  candidates: Candidate[];
  policy: ProgrammingPolicy;
  equipmentFor: (date: string) => EquipmentProfile;
  /** Last date each workout / movement was done (history + plan). */
  lastWorkoutDate: Map<string, string>;
  lastMovementDate: Map<string, string>;
  /** Next date each movement is already planned after the day being filled (set by plan(), when later days are planned). */
  nextMovementDate?: Map<string, string>;
  /** Days already planned after the one being filled (set by plan()): they count for the week's benchmarks too. */
  laterDays?: PastDay[];
  /** 0..1 per movement family: higher = group is weaker / less exposed there. Empty until fitness profiles exist. */
  weakness?: Map<string, number>;
  /** Weakness-grid cells to favour (key "row|col", e.g. "long|G"), 0–1: see plannerWeakness. */
  weaknessCells?: Map<string, number>;
  /** Each family member's usual volume (most reps of each movement in one workout, last 12 months): see usualVolume. */
  usualVolumes?: UsualVolume[];
  /** For each workout, the workouts published 1–3 days after it (anti-copy: see publishedChain). */
  publishedNext?: Map<string, Set<string>>;
  /** Most recent date a workout longer than rules.longMinutes was done or planned (set by plan()). */
  lastLongDate?: string;
  /** Week outline slots by date (see weekOutline); computed from the open dates when absent. */
  outline?: Map<string, Slot>;
  /** The day each week (by Monday) is keeping for its benchmark; computed by plan() when the usual number is one a week. */
  benchmarkDays?: Map<string, string>;
  alternatives?: number;
  /** Last date each lift was tested, any rep max ("Back Squat" → date). Filled by plan() from lastWorkoutDate when absent. */
  lastLiftTest?: Map<string, string>;
}

const DAY = 86400000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** A heavy lifting day is decided by the workout's structure (sets of 1–5, a max), not by the weight on the bar. */
export const isHeavyDay = (t: WorkoutTags) => t.timeDomain === 'heavy';
/**
 * A short test: one bodyweight or monostructural movement, not a heavy day, and either a max set (strict pull-ups, max reps) or about 6 minutes or
 * less (100 double-unders for time, a 500 m row). It is a few minutes of work, so the day also gets a part B
 * (coach, 2026-12-09: "a strict pull-up max set, then Helen").
 */
export function isShortTest(c: Pick<Candidate, 'workout' | 'tags' | 'minutes' | 'practice'>): boolean {
  if (c.practice || isHeavyDay(c.tags) || c.workout.structure.kind === 'skill-practice') return false;
  // One movement line, bodyweight or monostructural. A barbell piece such as Gwen is already a strength day.
  if (c.workout.movements.length !== 1 || c.tags.modalityPattern.includes('W')) return false;
  const s = c.workout.structure;
  if (s.kind === 'max' && s.what !== 'load') return true;
  return c.minutes !== undefined && c.minutes <= SHORT_TEST_MINUTES;
}
const SHORT_TEST_MINUTES = 6;
/** A workout as published with its own timed skill practice ("Practice backward roll… for 20 minutes. Then, row 750 m"). */
export const writtenPractice = (text: string | null | undefined) => !!text && /\bpractice\b[^\n]*\b\d+\s*min/i.test(text);
/** Part B conditioning: a real workout, not another short piece and not a long one. */
const PART_B_MINUTES: [number, number] = [5, 20];
const HEAVY_SLOT: Slot = { kind: 'heavy', elements: ['W'], label: 'this week\'s heavy day' };
const isLiftTest = (c: Pick<Candidate, 'benchmark'>) => c.benchmark?.category === 'lift';
/** "Back Squat 1RM" and "Back Squat 3RM" test the same lift. */
export const liftOf = (c: Pick<Candidate, 'benchmark' | 'id'>) => (c.benchmark?.label ?? c.id).replace(/\s+\d+RM$/i, '');

/** Days since this candidate's benchmark was last tested (lifts: any rep max of the same lift), or undefined if never. */
function lastTested(c: Candidate, input: PlanInput): string | undefined {
  return isLiftTest(c) ? input.lastLiftTest?.get(liftOf(c)) ?? input.lastWorkoutDate.get(c.id) : input.lastWorkoutDate.get(c.id);
}
const benchmarkDue = (c: Candidate, date: string, input: PlanInput) => {
  if (!c.benchmark) return false;
  const l = lastTested(c, input);
  return !l || days(l, date) >= (c.benchmark.retestEveryDays ?? 120);
};

type Conflict = 'heavy' | 'movement';
/** Back-to-back conflicts between a candidate and a neighbouring day (rules that are avoided, but allowed rarely). */
function conflictsWith(c: Candidate, nb: PastDay, rules: ProgrammingPolicy['rules']): Conflict[] {
  const out: Conflict[] = [];
  if (rules.noConsecutiveHeavyDays && nb.heavy && isHeavyDay(c.tags)) out.push('heavy');
  if (rules.noSameMovementConsecutiveDays) {
    const fams = new Set(nb.movementKeys.map(familyOf));
    if (candidateMovementKeys(c).some((k) => fams.has(familyOf(k)))) out.push('movement');
  }
  return out;
}
/** Was this kind of back-to-back exception already used within its window (consecutive days that conflict)? */
function exceptionUsedRecently(window: PastDay[], date: string, rules: ProgrammingPolicy['rules'], kind: Conflict): boolean {
  const span = kind === 'heavy' ? rules.heavyExceptionDays ?? 28 : rules.movementExceptionDays ?? 28;
  const recent = window.filter((d) => days(d.date, date) <= span).sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < recent.length; i++) {
    const a = recent[i - 1]!, b = recent[i]!;
    if (days(a.date, b.date) !== 1) continue;
    if (kind === 'heavy' && a.heavy && b.heavy) return true;
    if (kind === 'movement') {
      const fa = new Set(a.movementKeys.map(familyOf));
      if (b.movementKeys.some((k) => fa.has(familyOf(k)))) return true;
    }
  }
  return false;
}
/** Penalty for each muscle group a neighbouring day also loads, with high volume on one of the two; at most two count. */
const SAME_MUSCLES_COST = 0.15;

const dayAfter = (d: string) => new Date(Date.parse(d) + DAY).toISOString().slice(0, 10);

/** Benchmarks (not lift tests) in the week of this date, without the date itself. */
function benchmarksThisWeek(date: string, window: PastDay[], later: PastDay[] = []): number {
  const mon = mondayOf(date);
  return [...window, ...later].filter((d) => d.date !== date && mondayOf(d.date) === mon).reduce((a, d) => a + d.benchmarkCount, 0);
}
/** A week near this date (not its own) already went over the usual number of benchmarks. */
function extraBenchmarkUsed(date: string, window: PastDay[], later: PastDay[] = [], rules: ProgrammingPolicy['rules']): boolean {
  const span = rules.benchmarkExceptionDays ?? 28;
  if (!span) return true;
  const weeks = new Map<string, number>();
  for (const d of [...window, ...later]) if (Math.abs(days(d.date, date)) <= span) weeks.set(mondayOf(d.date), (weeks.get(mondayOf(d.date)) ?? 0) + d.benchmarkCount);
  weeks.delete(mondayOf(date));
  return [...weeks.values()].some((n) => n > rules.maxBenchmarksPerWeek);
}

const CONFLICT_NOTE: Record<Conflict, string> = { heavy: 'heavy two days in a row', movement: 'same movement as a neighbouring day' };

export function candidateMovementKeys(c: Candidate): string[] {
  return [...new Set(c.workout.movements.map((m) => keyOf(m.movement)))];
}
const familyOf = (key: string) => key.split('|')[0]!;
const MIX_LABEL: Record<string, string> = { movementCount: 'movements per workout', volume: 'total reps', timeDomain: 'time domain', priority: 'task or time priority', load: 'load', modality: 'modality' };
const BUCKET_LABEL: Record<string, string> = { '1': 'single movement', '2': 'couplet', '3': 'triplet', '4+': 'four or more', heavy: 'heavy day', task: 'for time (task priority)', time: 'AMRAP/EMOM (time priority)',
  G: 'gymnastics', W: 'weightlifting', M: 'monostructural', bodyweight: 'bodyweight', short: 'under 5 min', medium: '5–10 min', long: '11–20 min', endurance: 'over 20 min' };
const VOLUME_LABEL = { low: 'low (under 50)', medium: 'medium (50–200)', high: 'high (over 200)' };

/** The "why" for a chosen workout: where it sits in the mix, how fresh its movements are, and the rules it passed. */
export function explain(c: Candidate, date: string, input: PlanInput, window: PastDay[], yesterday?: PastDay, tomorrow?: PastDay): Why {
  const { policy } = input;
  const sh = windowShares(window);
  const r = (x: number | undefined) => Math.round(x ?? 0);
  const b = (k: string) => BUCKET_LABEL[k] ?? k;
  const mix: Why['mix'] = [
    { label: MIX_LABEL.timeDomain!, bucket: b(c.tags.timeDomain), recent: r(sh.timeDomain.get(c.tags.timeDomain)), target: policy.targets.timeDomain[c.tags.timeDomain] },
    { label: MIX_LABEL.movementCount!, bucket: b(schemeOf(c.tags.movementCount)), recent: r(sh.movementCount.get(schemeOf(c.tags.movementCount))), target: policy.targets.movementCount[schemeOf(c.tags.movementCount)] },
    { label: MIX_LABEL.volume!, bucket: VOLUME_LABEL[c.tags.volume], recent: r(sh.volume.get(c.tags.volume)), target: policy.targets.volume[c.tags.volume] },
    ...(isHeavyDay(c.tags) ? [] : [{ label: MIX_LABEL.priority!, bucket: b(c.tags.priority), recent: r(sh.priority.get(c.tags.priority)), target: policy.targets.priority[c.tags.priority] }]),
    { label: MIX_LABEL.load!, bucket: c.tags.load, recent: r(sh.load.get(c.tags.load)), target: policy.targets.load[c.tags.load] },
    ...[...new Set(c.tags.modalityPattern)].map((m) => ({ label: MIX_LABEL.modality!, bucket: b(m), recent: r(sh.modality.get(m)), target: policy.targets.modality[m] })),
  ];
  const byFam = new Map<string, number | null>();
  for (const k of candidateMovementKeys(c)) {
    const l = input.lastMovementDate.get(k), d = l ? days(l, date) : null, f = familyOf(k);
    const prev = byFam.get(f);
    byFam.set(f, prev === undefined ? d : prev === null ? d : d === null ? prev : Math.min(prev, d));
  }
  const rules: string[] = [];
  const lw = input.lastWorkoutDate.get(c.id);
  const repeating = repeatActive(c, date);
  if (repeating && c.repeat!.from) rules.push(`brought back by the coach after a skip (from ${c.repeat!.from})`);
  else if (repeating) rules.push(`coach repeat: every ${c.repeat!.everyDays} days${c.repeat!.times !== undefined ? `, ${c.repeat!.times} more time${c.repeat!.times === 1 ? '' : 's'}` : ''}`);
  else if (c.benchmark && benchmarkDue(c, date, input)) rules.push(`${isLiftTest(c) ? 'lift test' : 'benchmark'} due again (every ${c.benchmark.retestEveryDays} days)`);
  else rules.push(lw ? `not done in the last ${policy.rules.noRepeatWorkoutDays} days (last ${lw})` : `not done before (the no-repeat window is ${policy.rules.noRepeatWorkoutDays} days)`);
  if (c.minutes) rules.push(c.minutes > (policy.rules.longMinutes ?? 40)
    ? `about ${Math.round(c.minutes)} min: a long one, allowed once in ${policy.rules.longEveryDays ?? 90} days (none in that time)`
    : `about ${Math.round(c.minutes)} min, within ${policy.rules.longMinutes ?? 40} minutes`);
  const conflicts = [yesterday, tomorrow].flatMap((nb) => (nb ? conflictsWith(c, nb, policy.rules) : []));
  if (conflicts.includes('heavy')) rules.push(`next to another heavy day: the once-every-${policy.rules.heavyExceptionDays}-days exception`);
  else if (isHeavyDay(c.tags)) rules.push('no heavy day next to it');
  if (conflicts.includes('movement')) rules.push(`shares a movement with the next or previous day: the once-every-${policy.rules.movementExceptionDays}-days exception`);
  else rules.push('no movement shared with the day before or after');
  const same = [...new Set([yesterday, tomorrow].flatMap((nb) => (nb?.stress ? sharedAreas(nb.stress, stressOf(c.workout)) : [])))];
  rules.push(same.length ? `loads the same muscles as the day before or after (${same.map((a) => AREA_LABEL[a]).join(', ')}): avoided, not forbidden` : 'no heavy work or high volume for muscles the day before or after also loads');
  if (c.benchmark && !isLiftTest(c)) rules.push(benchmarksThisWeek(date, window, input.laterDays) >= policy.rules.maxBenchmarksPerWeek
    ? `one more benchmark than usual this week: allowed once every ${policy.rules.benchmarkExceptionDays} days`
    : `within ${policy.rules.maxBenchmarksPerWeek} benchmark${policy.rules.maxBenchmarksPerWeek === 1 ? '' : 's'} a week`);
  if (isLiftTest(c)) rules.push(`no other lift test within ${policy.rules.minDaysBetweenLiftTests} days`);
  const working = heavyReps(c);
  if (working) rules.push(`${working} working reps: the guide says 7–25, the limit is ${policy.rules.heavyRepsMax}`);
  rules.push(`equipment checked for ${policy.rules.groupSize} people at ${input.equipmentFor(date).name}`);
  if (input.publishedNext?.size) rules.push(publishedChain(c, date, input, window) === 2 ? 'follows the published order of the previous day (two in a row is allowed; three is not)' : 'does not continue a stretch of the published programming');
  const slot = input.outline?.get(date);
  if (slot) rules.push(`week outline (soft): this day's slot is ${slot.label}; ${slotFit(slot, c.tags, c.workout.structure.kind) >= 0.99 ? 'it fits' : 'it does not fit, the mix needed something else'}`);
  return {
    mix, windowDays: policy.windowDays, windowWorkouts: sh.n,
    movements: [...byFam].map(([f, d]) => ({ name: FAMILY_BY_ID[f]?.name ?? f, daysSince: d })),
    lastDone: lw ?? null, rules, lookbackDays: Math.max(policy.windowDays, policy.rules.noRepeatWorkoutDays),
  };
}

type Shares = ReturnType<typeof countShares>;
/** One window is scored against the whole library, so its shares are counted once. */
const sharesCache = new WeakMap<PastDay[], Shares>();
function windowShares(window: PastDay[]): Shares {
  let sh = sharesCache.get(window);
  if (!sh) sharesCache.set(window, (sh = countShares(window)));
  return sh;
}
/** Shares (0..100) of each bucket in the window. */
function countShares(window: PastDay[]) {
  const items = window.flatMap((d) => d.tags).map((tags) => ({ tags }));
  const of = (section: Section) => sharesOf(section, items);
  return { movementCount: of('movementCount'), volume: of('volume'), timeDomain: of('timeDomain'), priority: of('priority'), load: of('load'), modality: of('modality'), n: items.length,
    shortMix: (window.reduce((a, d) => a + (d.shortMix ?? 0), 0) * 100) / (items.length || 1) };
}

/** Days between this date and the nearest day with the movement, before or after; Infinity when there is none. */
function daysToNearest(key: string, date: string, input: Pick<PlanInput, 'lastMovementDate' | 'nextMovementDate'>): number {
  const near = [input.lastMovementDate.get(key), input.nextMovementDate?.get(key)].filter((d): d is string => !!d);
  return Math.min(Infinity, ...near.map((d) => Math.abs(days(d, date))));
}

/** For one date: when each movement was last done or planned before it, and when it is planned next. */
function movementDates(timeline: PastDay[], known: Map<string, string>, date: string) {
  const last = new Map([...known].filter(([, d]) => d < date)), next = new Map([...known].filter(([, d]) => d > date));
  for (const day of timeline) for (const k of day.movementKeys) {
    if (day.date < date && (last.get(k) ?? '') < day.date) last.set(k, day.date);
    if (day.date > date && (next.get(k) ?? '9999') > day.date) next.set(k, day.date);
  }
  return { lastMovementDate: last, nextMovementDate: next };
}

export function score(c: Candidate, date: string, input: PlanInput, window: PastDay[], yesterday?: PastDay, tomorrow?: PastDay): ScoreBreakdown {
  const { policy } = input;
  const notes: string[] = [];
  const sh = windowShares(window);
  // Variety: how far below target the candidate's buckets are (positive gap = needed).
  const gap = (target: number, actual = 0) => (target - actual) / 100;
  const parts = [
    gap(policy.targets.movementCount[schemeOf(c.tags.movementCount)], sh.movementCount.get(schemeOf(c.tags.movementCount))),
    gap(policy.targets.timeDomain[c.tags.timeDomain], sh.timeDomain.get(c.tags.timeDomain)),
    // A heavy day has no task or time priority.
    isHeavyDay(c.tags) ? 0 : gap(policy.targets.priority[c.tags.priority], sh.priority.get(c.tags.priority)),
    gap(policy.targets.load[c.tags.load], sh.load.get(c.tags.load)),
    gap(policy.targets.volume[c.tags.volume], sh.volume.get(c.tags.volume)),
  ];
  const mp = c.tags.modalityPattern;
  parts.push(mp.reduce((a, m) => a + gap(policy.targets.modality[m], sh.modality.get(m)), 0) / (mp.length || 1));
  const variety = Math.max(0, Math.min(1, 0.5 + (parts.reduce((a, b) => a + b, 0) / parts.length) * 2.5));
  const labels = ['scheme', 'time', 'priority', 'load', 'total reps', 'modality'];
  parts.forEach((p, i) => { if (p > 0.08) notes.push(`fills ${labels[i]} gap`); });

  // Freshness: movements not used recently score higher; a workout not repeated recently too.
  const keys = candidateMovementKeys(c);
  // The nearest use counts, before this day or already planned after it (a week can be re-planned with later weeks in place).
  const fresh = keys.map((k) => Math.min(1, daysToNearest(k, date, input) / 30));
  const lw = input.lastWorkoutDate.get(c.id);
  const workoutFresh = lw ? Math.min(1, Math.abs(days(lw, date)) / 365) : 1;
  const freshness = 0.7 * (fresh.reduce((a, b) => a + b, 0) / (fresh.length || 1)) + 0.3 * workoutFresh;

  // Weakness: average group weakness of the families involved (0 until profiles exist).
  const wk = input.weakness;
  const famWeak = wk && wk.size ? keys.reduce((a, k) => a + (wk.get(familyOf(k)) ?? 0), 0) / (keys.length || 1) : 0;
  // Weakness grid: the candidate's own time domain × modality cell (heavy days are not on the grid).
  const td = c.tags.timeDomain;
  // Gradual: at most one day in any 7 leans into a flagged cell, so balance across the targets stays first.
  const inFlagged = (t: WorkoutTags) => t.timeDomain !== 'heavy' && (input.weaknessCells?.get(cellKey(t.timeDomain, gridColumn(t.modalityPattern))) ?? 0) > 0;
  const leanedThisWeek = window.some((d) => days(d.date, date) < 7 && days(d.date, date) > -7 && d.tags.some(inFlagged));
  const cellWeak = td !== 'heavy' && !leanedThisWeek ? input.weaknessCells?.get(cellKey(td, gridColumn(c.tags.modalityPattern))) ?? 0 : 0;
  if (cellWeak > 0 && td !== 'heavy') notes.push(`works a declining or rarely trained area (${td}, ${GRID_COL_LABEL[gridColumn(c.tags.modalityPattern)].toLowerCase()})`);
  const weakness = Math.max(famWeak, cellWeak);

  // Benchmark: due (or never done) benchmarks score up to 1 by how overdue they are.
  let benchmark = 0; // also used for coach-set repeats below
  if (c.benchmark) {
    const lt = lastTested(c, input);
    const overdue = lt ? days(lt, date) / (c.benchmark.retestEveryDays ?? 120) : 2;
    if (overdue >= 1) {
      benchmark = Math.min(1, 0.5 + (overdue - 1) / 2);
      notes.push(isLiftTest(c) ? `${liftOf(c)} test due${lt ? ` (last ${lt})` : ''}` : `benchmark due${lt ? ` (last ${lt})` : ''}`);
    }
  }

  // Coach-set repeat (e.g. a short testing block): when due, it ranks like a due benchmark.
  if (repeatDue(c, date, lw)) { benchmark = Math.max(benchmark, 1); notes.push(c.repeat!.from ? 'brought back by the coach' : `repeat due (every ${c.repeat!.everyDays} days)`); }

  // Soft penalties.
  let penalty = 0;
  // Two days in the published order: allowed (it can be chance) but nudged away from.
  if (publishedChain(c, date, input, window) === 2) { penalty += 0.1; notes.push('follows the published order of the previous day'); }
    // Volume-aware: a big jump over their usual for at least half the family (L1: increase volume gradually).
  const jump = volumeJumpFor(c, input);
  if (jump) { penalty += 0.4; notes.push(`big volume jump for ${jump.people} of ${jump.of} (${jump.what})`); }
  // High-skill movements nobody in the program has done in 12 months: mechanics first (L1), so strongly avoided.
  // A 1-rep max of a lift nobody here has done in 12 months (a new client): heavy sets of 3-5 first (mechanics,
  // consistency, then intensity, L1), so strongly avoided.
  if (isSingleRepMax(c.workout) && c.workout.movements.length === 1 && input.usualVolumes?.length
    && !input.usualVolumes.some((u) => u.seen?.has(c.workout.movements[0]!.movement.family) || [...u.most.keys()].some((k) => k.split(':')[0] === c.workout.movements[0]!.movement.family))) {
    penalty += 0.35; notes.push('1-rep max of a lift nobody here has done in 12 months: build up with heavy 3-5s first');
  }
  // Some amounts not read from the text: workable from the original text, but avoided.
  const noAmount = amountsMissing(c.workout);
  if (noAmount.length) { penalty += 0.3; notes.push(`amounts not read for ${[...new Set(noAmount.map((m) => FAMILY_BY_ID[m.movement.family]?.name ?? m.movement.family))].join(', ')}: check the workout as written`); }
  const unfamiliar = unfamiliarSkills(c, input);
  if (unfamiliar.length) { penalty += Math.min(0.4, 0.2 * unfamiliar.length); notes.push(`high-skill movement nobody here has logged in 12 months (${unfamiliar.join(', ')}): mechanics first`); }
  if (yesterday) {
    const ym = new Set(yesterday.tags.flatMap((t) => [...new Set(t.modalityPattern)].sort().join('')));
    if (ym.has([...new Set(mp)].sort().join(''))) { penalty += 0.08; notes.push('same modality mix as previous day'); }
    if (yesterday.tags.some((t) => t.timeDomain === c.tags.timeDomain && t.timeDomain === 'endurance')) penalty += 0.1;
  }
  const eq = checkEquipment(c.workout, input.equipmentFor(date), input.policy.rules.groupSize);
  penalty += Math.min(0.15, eq.warnings.length * 0.04);
  // One box or one set of rings for the whole group: possible, but the stimulus is lost. Strongly avoided.
  if (eq.crowded.length) { penalty += Math.min(0.5, 0.25 * eq.crowded.length); notes.push(...eq.crowded); }
  // Back-to-back heavy days or the same movement on neighbouring days: avoided, allowed rarely (blocked() limits how often).
  for (const [nb, when] of [[yesterday, 'yesterday'], [tomorrow, 'tomorrow']] as const) {
    if (!nb) continue;
    for (const k of conflictsWith(c, nb, input.policy.rules)) { penalty += 0.3; notes.push(`${CONFLICT_NOTE[k]} (${when}): allowed occasionally`); }
  }
  // The same muscles on neighbouring days, with a lot of volume on one of them (heavy after high volume is blocked()).
  const mine = stressOf(c.workout);
  const same = [...new Set([yesterday, tomorrow].flatMap((nb) => (nb?.stress ? sharedAreas(nb.stress, mine) : [])))];
  if (same.length) { penalty += SAME_MUSCLES_COST * Math.min(2, same.length); notes.push(`same muscles as a neighbouring day (${same.map((a) => AREA_LABEL[a]).join(', ')})`); }
  // The day before the week's heavy day: leave some muscles fresh for it.
  if (!tomorrow && mine.volume.legs && mine.volume.hips && mine.volume.push && input.outline?.get(dayAfter(date))?.kind === 'heavy') { penalty += 0.2; notes.push('leaves nothing fresh for the heavy day tomorrow'); }
  if (c.benchmark && !isLiftTest(c)) {
    if (benchmarksThisWeek(date, window, input.laterDays) >= policy.rules.maxBenchmarksPerWeek) { penalty += 0.15; notes.push('one more benchmark than usual this week: allowed occasionally'); }
    // Earlier in the week than the day kept for it. A test the coach asked back is not held up.
    else if (date < (input.benchmarkDays?.get(mondayOf(date)) ?? '') && !repeatDue(c, date, lw)) { penalty += 0.3; notes.push('this week\'s benchmark is kept for a later day'); }
    // About one a week: a week without is fine, several in a row lean towards one.
    else if (benchmark > 0 && policy.rules.maxBenchmarksPerWeek > 0) {
      const near = [...window, ...(input.laterDays ?? [])].filter((d) => d.benchmarkCount > 0).map((d) => Math.abs(days(d.date, date)));
      const gap = Math.min(28, ...near);
      if (gap >= 14) { penalty -= gap >= 28 ? 0.2 : 0.1; notes.push(`no benchmark for ${gap >= 28 ? '4 weeks or more' : '2 weeks'}`); }
    }
  }
  // The bulk of the programming is couplets and triplets of 15 minutes or less (L2): favoured while there are too few.
  const short = (policy.rules.shortMixShare - sh.shortMix) / 100;
  if (short > 0 && isShortMix(c.tags, c.minutes)) { penalty -= Math.min(0.1, short / 2); notes.push('a short couplet or triplet: there are too few of them'); }
  // Movements of the guide's worksheet that have not come up for a while.
  const gapDays = policy.rules.movementGapDays;
  if (gapDays > 0) {
    const missed = movementGaps(c, date, input, gapDays);
    if (missed.length) { penalty -= Math.min(0.12, 0.06 * missed.length); notes.push(`brings back ${missed.join(', ')} (none in ${gapDays} days)`); }
  }
  // Tabatas and every-minute work fill several gaps at once: keep them apart, so the format stays a change.
  const kind = c.workout.structure.kind;
  if ((kind === 'tabata' || kind === 'emom') && window.some((d) => d.kinds?.includes(kind) && days(d.date, date) <= SAME_FORMAT_DAYS)) { penalty += 0.12; notes.push(`${kind === 'emom' ? 'every-minute work' : 'a Tabata'} again within ${SAME_FORMAT_DAYS} days`); }
  // A minute or so of work is a text that was only partly read, or half a workout; real short tests are benchmarks.
  if (c.minutes !== undefined && c.minutes < 2 && !c.benchmark && !isHeavyDay(c.tags)) { penalty += 0.3; notes.push('under 2 minutes of work: check how it was read'); }
  if (kind === 'sets' && !isHeavyDay(c.tags) && workAmount(c.workout).total < 20) { penalty += 0.3; notes.push('sets of a few reps without a weight: check how it was read'); }
  // Low-power, controlled movements (Turkish get-up) are "useful occasionally" in workouts (L2): fine about once a
  // month, strongly avoided more often than that.
  if (inMetcon(c.workout) && c.workout.movements.some((m) => factsOf(m.movement.family)?.occasional)) {
    const recent = [...new Set([...input.lastMovementDate.keys(), ...(input.nextMovementDate?.keys() ?? [])])]
      .some((k) => factsOf(familyOf(k))?.occasional && daysToNearest(k, date, input) < OCCASIONAL_DAYS);
    if (recent) { penalty += 0.35; notes.push('Turkish get-ups in a metcon again within 4 weeks'); }
    else { penalty += 0.08; notes.push('Turkish get-ups in a metcon: occasional use'); }
  }

  const w = policy.weights;
  // Week outline (soft): a bonus for fitting this day's slot.
  const slot = input.outline?.get(date);
  const outline = slot ? slotFit(slot, c.tags, c.workout.structure.kind) : 0;
  if (slot && outline >= 0.99) notes.push(`fits the week outline: ${slot.label}`);
  // Heavy days at least once a week (L2, strong): a non-heavy pick on the week's heavy day costs a penalty.
  if (slot?.kind === 'heavy' && outline < 0.99 && (w.outline ?? 0) > 0) penalty += 0.25;
  // The same for the week's cardio day (coach, 2026-12-23: at least one interval or cardio-only day a week).
  if (slot?.kind === 'mono' && !isCardioDay(c.tags) && (w.outline ?? 0) > 0) penalty += 0.2;
  // …and the other days of that week lean away from a second heavy day.
  if (isHeavyDay(c.tags) && slot?.kind !== 'heavy' && (w.outline ?? 0) > 0) {
    const mon = mondayOf(date);
    const hd = [...(input.outline ?? [])].find(([d, sl]) => sl.kind === 'heavy' && d !== date && mondayOf(d) === mon)?.[0];
    if (hd) { penalty += 0.3; notes.push(`this week's heavy day is ${hd}`); }
  }
  const wo = slot ? w.outline ?? 0 : 0;
  const wsum = w.variety + w.freshness + w.weakness + w.benchmark + wo || 1;
  // A coach-set repeat that is due is an explicit instruction: it outranks the engine's own preferences.
  const coachPriority = repeatDue(c, date, lw) ? 0.5 : 0;
  const total = (w.variety * variety + w.freshness * freshness + w.weakness * weakness + w.benchmark * benchmark + wo * outline) / wsum - penalty + coachPriority;
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return { variety: r(variety), freshness: r(freshness), weakness: r(weakness), benchmark: r(benchmark), outline: r(outline), penalty: r(penalty), total: r(total), notes };
}

const rowsCache = new Map<string, ReturnType<typeof worksheetRowsOfKey>>();
const rowsOf = (key: string) => { let r = rowsCache.get(key); if (!r) rowsCache.set(key, (r = worksheetRowsOfKey(key))); return r; };

/** The worksheet movements used within `gap` days before or after the date (one set per date: every candidate asks). */
function recentRows(date: string, input: Pick<PlanInput, 'lastMovementDate' | 'nextMovementDate'>, gap: number): Set<string> {
  const known = rowsUsed.get(input.lastMovementDate);
  if (known?.key === `${date} ${gap}` && known.next === input.nextMovementDate) return known.used;
  const used = new Set<string>();
  for (const k of new Set([...input.lastMovementDate.keys(), ...(input.nextMovementDate?.keys() ?? [])])) if (daysToNearest(k, date, input) < gap) for (const r of rowsOf(k)) used.add(r.id);
  rowsUsed.set(input.lastMovementDate, { key: `${date} ${gap}`, next: input.nextMovementDate, used });
  return used;
}
const rowsUsed = new WeakMap<Map<string, string>, { key: string; next?: Map<string, string>; used: Set<string> }>();

/** The worksheet movements in a workout that have not come up within `gap` days of the date. */
function movementGaps(c: Candidate, date: string, input: Pick<PlanInput, 'lastMovementDate' | 'nextMovementDate'>, gap: number): string[] {
  const used = recentRows(date, input, gap);
  return [...new Set(candidateMovementKeys(c).flatMap(rowsOf).filter((r) => !used.has(r.id)).map((r) => r.name.toLowerCase()))];
}

/** Working reps of a heavy day (its loaded lifts); undefined for other days and max attempts. */
export function heavyReps(c: Pick<Candidate, 'workout' | 'tags'>): number | undefined {
  if (!isHeavyDay(c.tags) || c.workout.structure.kind !== 'sets') return undefined;
  const lifts = c.workout.movements.filter((m) => m.load || movementModality(m) === 'W');
  return workAmount({ ...c.workout, movements: lifts.length ? lifts : c.workout.movements }).reps;
}

/** Movements done slowly and controlled: mostly warm-up and practice material, in a metcon only occasionally. */
const OCCASIONAL_DAYS = 28;
const SAME_FORMAT_DAYS = 14;
const inMetcon = (w: Candidate['workout']) => w.scoreType !== 'load' && w.scoreType !== 'none' && w.structure.kind !== 'sets' && w.structure.kind !== 'skill-practice';

/** Hard rules. Returns the reason a candidate is not allowed on this date, or undefined. */
export function blocked(c: Candidate, date: string, input: PlanInput, window: PastDay[], yesterday?: PastDay, tomorrow?: PastDay): string | undefined {
  const { rules } = input.policy;
  if (!c.workout.movements.length) return 'no movements';
  // Machine or running pieces with no amount read (a bike "sprint" with no time, distance or calories) make no workout.
  const missing = amountsMissing(c.workout);
  if (missing.length && missing.every((m) => FAMILY_BY_ID[m.movement.family]?.modality === 'M')) return 'amounts not read from the text';
  // A barbell without a weight in the text: the coach sets how heavy it is first (coach, 2026-12-23).
  if (c.tags.loadUnknown && !repeatActive(c, date)) return 'a barbell without a weight: check it first';
  const working = heavyReps(c);
  if (working && rules.heavyRepsMax && working > rules.heavyRepsMax && !repeatActive(c, date)) return `${working} heavy reps: more than ${rules.heavyRepsMax}`;
  const lw = input.lastWorkoutDate.get(c.id);
  const due = benchmarkDue(c, date, input);
  const repeating = repeatActive(c, date);
  if (repeating && !repeatDue(c, date, lw)) return 'repeat not due yet';
  if (lw && days(lw, date) < rules.noRepeatWorkoutDays && !due && !repeating) return 'done recently';
  if (c.minutes && c.minutes > rules.maxMinutes) return 'too long';
  // Never reproduce a stretch of the published programming: three days in the published order.
  if (publishedChain(c, date, input, window) >= 3) return 'would copy three days in a row from the published programming';
  // Long workouts (over 40 minutes by default) only once in a while (coach, 2026-11-28).
  const longMin = rules.longMinutes ?? 40, longEvery = rules.longEveryDays ?? 90;
  if (c.minutes && c.minutes > longMin && input.lastLongDate && days(input.lastLongDate, date) < longEvery && days(input.lastLongDate, date) > -longEvery)
    return `a workout over ${longMin} minutes within ${longEvery} days`;
  // Neighbouring days in both directions: a day inserted between planned days must respect the next day too.
  for (const [nb, when] of [[yesterday, 'yesterday'], [tomorrow, 'tomorrow']] as const) {
    if (!nb) continue;
    if (nb.workoutIds.includes(c.id)) return `same workout ${when}`;
    // Heavy work for muscles that did a lot of volume the day before: never (coach, 2026-12-23).
    if (nb.stress) {
      const mine = stressOf(c.workout), hit = when === 'yesterday' ? heavyAfterVolume(nb.stress, mine) : heavyAfterVolume(mine, nb.stress);
      if (hit) return `heavy ${hit.heavy} the day after a lot of ${hit.volume} (${AREA_LABEL[hit.area]})`;
    }
    for (const k of conflictsWith(c, nb, rules)) {
      if (exceptionUsedRecently(window, date, rules, k)) return k === 'heavy' ? 'heavy two days in a row (exception already used recently)' : `movement used ${when} (exception already used recently)`;
    }
  }
  if (c.benchmark) {
    // Lift tests (1RM, 3RM…) have their own spacing, so they neither crowd out the metcon benchmarks nor turn every
    // heavy day into a max attempt.
    if (isLiftTest(c)) {
      const gap = rules.minDaysBetweenLiftTests ?? 14;
      if (window.some((d) => (d.liftTestCount ?? 0) > 0 && days(d.date, date) < gap)) return `lift test within the last ${gap} days`;
    }
    // About one a week; one more only once in a while (coach, 2026-12-23).
    else {
      const n = benchmarksThisWeek(date, window, input.laterDays);
      if (n > rules.maxBenchmarksPerWeek || (n === rules.maxBenchmarksPerWeek && (!n || extraBenchmarkUsed(date, window, input.laterDays, rules)))) return 'benchmark limit this week';
    }
  }
  const eq = checkEquipment(c.workout, input.equipmentFor(date), rules.groupSize);
  if (!eq.ok) return eq.problems[0];
  return undefined;
}

export function toPastDay(date: string, picks: Candidate[]): PastDay {
  return {
    date, workoutIds: picks.map((p) => p.id), tags: picks.map((p) => p.tags),
    movementKeys: picks.flatMap(candidateMovementKeys), heavy: picks.some((p) => isHeavyDay(p.tags)),
    benchmarkCount: picks.filter((p) => p.benchmark && !isLiftTest(p)).length,
    liftTestCount: picks.filter(isLiftTest).length, stress: dayStress(picks.map((p) => p.workout)),
    shortMix: picks.filter((p) => isShortMix(p.tags, p.minutes)).length, kinds: picks.map((p) => p.workout.structure.kind),
  };
}

/**
 * Part B for a short-test day. A heavy lift when the week has no heavy day yet (done, planned or picked earlier in this
 * plan); otherwise a 5–20 minute workout. Sharing a movement with the test is allowed, but a workout without it wins
 * when it scores about as well (coach: "we can use a workout without any pulling that day").
 */
function partB(test: Candidate, date: string, input: PlanInput, window: PastDay[], yesterday: PastDay | undefined, tomorrow: PastDay | undefined, timeline: PastDay[]) {
  const mon = mondayOf(date);
  const heavyWanted = !timeline.some((d) => d.heavy && mondayOf(d.date) === mon);
  const testFams = new Set(test.workout.movements.map((m) => m.movement.family));
  const overlaps = (c: Candidate) => c.workout.movements.some((m) => testFams.has(m.movement.family));
  const pick = (ok: (c: Candidate) => boolean, outline: Map<string, Slot>) => {
    const local: PlanInput = { ...input, outline };
    return input.candidates
      .filter((c) => c.id !== test.id && !isShortTest(c) && c.workout.structure.kind !== 'skill-practice' && ok(c) && !blocked(c, date, local, window, yesterday, tomorrow))
      .map((c) => ({ c, s: score(c, date, local, window, yesterday, tomorrow) }))
      .map((r) => ({ ...r, rank: r.s.total - (overlaps(r.c) ? OVERLAP_COST : 0) }))
      .sort((a, b) => b.rank - a.rank || a.c.id.localeCompare(b.c.id));
  };
  if (heavyWanted) {
    const heavy = pick((c) => isHeavyDay(c.tags), new Map([...(input.outline ?? []), [date, HEAVY_SLOT]]));
    if (heavy.length) return heavy;
  }
  const rest = new Map(input.outline ?? []); rest.delete(date);
  return pick((c) => !isHeavyDay(c.tags) && c.minutes !== undefined && c.minutes >= PART_B_MINUTES[0] && c.minutes <= PART_B_MINUTES[1], rest);
}
/** How much a part B loses for sharing a movement with the test (scores are roughly 0–1). */
const OVERLAP_COST = 0.05;

/** What planning needs besides the caller's input: the days so far in order, and the week's outline. */
function prepare(input: PlanInput) {
  const timeline = [...input.history].sort((a, b) => a.date.localeCompare(b.date));
  const lastW = new Map(input.lastWorkoutDate);
  const lastL = new Map(input.lastLiftTest ?? []);
  if (!input.lastLiftTest) for (const c of input.candidates) {
    const d = isLiftTest(c) ? lastW.get(c.id) : undefined;
    if (d && (lastL.get(liftOf(c)) ?? '') < d) lastL.set(liftOf(c), d);
  }
  const heavyWeeks = new Set(timeline.filter((d) => d.heavy).map((d) => mondayOf(d.date)));
  const cardioWeeks = new Set(timeline.filter((d) => d.tags.length && d.tags.every(isCardioDay)).map((d) => mondayOf(d.date)));
  const minutesById = new Map(input.candidates.map((c) => [c.id, c.minutes]));
  const longMin = input.policy.rules.longMinutes ?? 40;
  const isLong = (id: string) => (minutesById.get(id) ?? 0) > longMin;
  const lastLong = input.lastLongDate ?? timeline.filter((d) => d.workoutIds.some(isLong)).at(-1)?.date;
  // Repeats left are counted down as this plan uses them (a copy: the caller's candidates stay as they are).
  const candidates = input.candidates.map((c) => (c.repeat?.times !== undefined ? { ...c, repeat: { ...c.repeat } } : c));
  const local: PlanInput = { ...input, candidates, lastWorkoutDate: lastW, lastLiftTest: lastL, outline: input.outline ?? weekOutline(input.dates, heavyWeeks, { heavy: input.policy.rules.heavyPerWeek, cardio: input.policy.rules.cardioPerWeek, cardioWeeks }), lastLongDate: lastLong };
  if (!local.benchmarkDays && input.policy.rules.maxBenchmarksPerWeek === 1) local.benchmarkDays = benchmarkDays(input.dates, local.outline);
  return { local, timeline, candidates, lastW, lastL, isLong };
}

/** The picture around one date: the weeks before it and its neighbours. Sets the movement dates in `local` for it. */
function lookAround(date: string, input: PlanInput, local: PlanInput, timeline: PastDay[]) {
  Object.assign(local, movementDates(timeline, input.lastMovementDate, date), { laterDays: timeline.filter((d) => d.date > date) });
  const window = timeline.filter((d) => d.date < date && days(d.date, date) <= input.policy.windowDays);
  const prevDay = timeline.filter((d) => d.date < date).at(-1);
  const yesterday = prevDay && days(prevDay.date, date) === 1 ? prevDay : undefined;
  const tomorrow = timeline.find((d) => days(date, d.date) === 1);
  return { window, yesterday, tomorrow };
}

/**
 * Every candidate for one date, for the coach to choose from: its score and, where a rule speaks against it, which one.
 * Best first; the ones a rule speaks against come after the others.
 */
export function rankDay(input: PlanInput, date: string): { c: Candidate; score: ScoreBreakdown; reason?: string }[] {
  const { local, timeline, candidates } = prepare({ ...input, dates: [date] });
  const { window, yesterday, tomorrow } = lookAround(date, input, local, timeline);
  return candidates
    .map((c) => ({ c, score: score(c, date, local, window, yesterday, tomorrow), reason: blocked(c, date, local, window, yesterday, tomorrow) }))
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || b.score.total - a.score.total || a.c.id.localeCompare(b.c.id));
}

/** Fill the given dates in order; each choice becomes part of the picture for the next. */
export function plan(input: PlanInput): Proposal[] {
  const out: Proposal[] = [];
  const { local, timeline, candidates, lastW, lastL, isLong } = prepare(input);
  for (const date of [...input.dates].sort()) {
    const { window, yesterday, tomorrow } = lookAround(date, input, local, timeline);
    const ranked = candidates
      .filter((c) => !blocked(c, date, local, window, yesterday, tomorrow))
      .map((c) => ({ c, s: score(c, date, local, window, yesterday, tomorrow) }))
      .sort((a, b) => b.s.total - a.s.total || a.c.id.localeCompare(b.c.id));
    const best = ranked[0];
    if (!best) continue;
    const eq = checkEquipment(best.c.workout, input.equipmentFor(date), input.policy.rules.groupSize);
    out.push({ date, candidateId: best.c.id, score: { ...best.s, why: explain(best.c, date, local, window, yesterday, tomorrow) }, warnings: [...eq.crowded, ...eq.warnings],
      alternatives: ranked.slice(1, 1 + (input.alternatives ?? 4)).map((r) => ({ candidateId: r.c.id, score: r.s })) });
    const picks = [best.c];
    if (isShortTest(best.c)) {
      const rankedB = partB(best.c, date, local, [...window, toPastDay(date, [best.c])], yesterday, tomorrow, timeline);
      const b = rankedB[0];
      if (b) {
        const eqB = checkEquipment(b.c.workout, input.equipmentFor(date), input.policy.rules.groupSize);
        out.at(-1)!.partB = { candidateId: b.c.id, score: b.s, warnings: [...eqB.crowded, ...eqB.warnings],
          alternatives: rankedB.slice(1, 1 + (input.alternatives ?? 4)).map((r) => ({ candidateId: r.c.id, score: r.s })) };
        picks.push(b.c);
        // A heavy part B is this week's heavy day: later heavy slots that week are free again.
        if (isHeavyDay(b.c.tags)) for (const [d, sl] of [...local.outline!]) if (sl.kind === 'heavy' && d > date && mondayOf(d) === mondayOf(date)) local.outline!.delete(d);
      }
    }
    // The heavy day could not be filled (yesterday's volume, or something else was needed more): the week's next open day gets it.
    if (local.outline!.get(date)?.kind === 'heavy' && !picks.some((c) => isHeavyDay(c.tags))) {
      const next = input.dates.filter((d) => d > date && mondayOf(d) === mondayOf(date)).sort()[0];
      if (next) local.outline!.set(next, HEAVY_SLOT);
    }
    // The same for the cardio day, on a day that is not the heavy one.
    const slot = local.outline!.get(date);
    if (slot?.kind === 'mono' && !picks.some((c) => isCardioDay(c.tags))) {
      const next = input.dates.filter((d) => d > date && mondayOf(d) === mondayOf(date) && !local.outline!.has(d)).sort()[0];
      if (next) local.outline!.set(next, slot);
    }
    for (const c of picks) if (c.repeat?.times !== undefined && repeatDue(c, date, lastW.get(c.id))) c.repeat.times--;
    timeline.push(toPastDay(date, picks));
    for (const c of picks) {
      lastW.set(c.id, date);
      if (isLong(c.id)) local.lastLongDate = date;
      if (isLiftTest(c)) lastL.set(liftOf(c), date);
    }
  }
  return out;
}
