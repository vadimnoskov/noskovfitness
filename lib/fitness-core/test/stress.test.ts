import { describe, expect, it } from 'vitest';
import { BUILT_IN_FAMILIES, DEFAULT_POLICY, benchmarkDays, blocked, deriveTags, heavyAfterVolume, movementAreas, plan, score, sharedAreas, stressOf, toPastDay, type Candidate, type MovementPrescription, type PlanInput, type Workout } from '../src/index';

const day = (id: string, structure: Workout['structure'], movements: MovementPrescription[], over: Partial<Candidate> = {}): Candidate => {
  const workout: Workout = { id, structure, movements, scoreType: structure.kind === 'sets' ? 'load' : 'time' };
  return { id, workout, tags: deriveTags(workout), minutes: 10, benchmark: null, ...over };
};
const bar = (family: string): MovementPrescription => ({ movement: { family, implement: 'barbell' } });
const heavy = (family: string) => day(`heavy ${family}`, { kind: 'sets', scheme: [5, 5, 5, 5, 5] }, [bar(family)]);
const pushUps = day('push-ups', { kind: 'for-time' }, [{ movement: { family: 'push-up' }, reps: 100 }]);
const lunges = day('lunges', { kind: 'for-time' }, [{ movement: { family: 'lunge' }, distanceM: 400 }]);
const run = day('run', { kind: 'for-time' }, [{ movement: { family: 'run' }, distanceM: 5000 }]);
const fran = day('fran', { kind: 'for-time', scheme: [21, 15, 9] }, [{ ...bar('thruster'), load: { male: 95, unit: 'lb' } }, { movement: { family: 'pull-up' } }], { benchmark: { category: 'girl', retestEveryDays: 150 } });

const everything = { id: 'g', name: 'Gym', items: ['barbell', 'plate', 'rack', 'bench', 'bar', 'none', 'bodyweight'].map((implement) => ({ implement, quantity: 9 })) } as never;
const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  dates: ['2026-12-08'], history: [], candidates: [], policy: DEFAULT_POLICY, equipmentFor: () => everything, lastWorkoutDate: new Map(), lastMovementDate: new Map(), outline: new Map(), ...over,
});
const MON = '2026-12-07', TUE = '2026-12-08';
const after = (first: Candidate, next: Candidate) => blocked(next, TUE, input(), [toPastDay(MON, [first])], toPastDay(MON, [first]));

describe('the muscles a workout loads', () => {
  it('every built-in movement has its muscles, except cardio, skill drills and accessories', () => {
    const none = BUILT_IN_FAMILIES.filter((f) => f.modality !== 'M' && !movementAreas(f.id).size).map((f) => f.id);
    expect(none.sort()).toEqual(['accessory', 'jumping-jack', 'skill-drill', 'toe-tap']);
  });
  it('tells high volume from heavy', () => {
    expect(stressOf(pushUps.workout)).toEqual({ volume: { push: 'Push-up' }, heavy: {} });
    expect(Object.keys(stressOf(heavy('bench-press').workout).heavy)).toEqual(['push']);
    expect(Object.keys(stressOf(fran.workout).volume).sort()).toEqual(['legs', 'pull', 'push']);
    expect(stressOf(run.workout)).toEqual({ volume: {}, heavy: {} });
  });
  it('counts rounds, AMRAPs and Tabata', () => {
    const m: MovementPrescription[] = [{ movement: { family: 'push-up' }, reps: 10 }, { movement: { family: 'air-squat' }, reps: 10 }];
    expect(stressOf({ id: 'a', structure: { kind: 'for-time', rounds: 2 }, scoreType: 'time', movements: m }).volume).toEqual({});
    expect(Object.keys(stressOf({ id: 'b', structure: { kind: 'amrap', minutes: 15 }, scoreType: 'rounds-reps', movements: m }).volume).sort()).toEqual(['legs', 'push']);
    expect(Object.keys(stressOf({ id: 'c', structure: { kind: 'tabata' }, scoreType: 'reps', movements: [{ movement: { family: 'air-squat' } }] }).volume)).toEqual(['legs']);
  });
});

describe('back-to-back days (decision 0051)', () => {
  it('never puts heavy work the day after a lot of volume for the same muscles', () => {
    expect(after(pushUps, heavy('bench-press'))).toMatch(/heavy Bench Press the day after a lot of Push-up/);
    expect(after(lunges, heavy('back-squat'))).toMatch(/heavy Back Squat the day after/);
    expect(after(pushUps, heavy('back-squat'))).toBeUndefined();
    expect(after(run, heavy('back-squat'))).toBeUndefined();
  });
  it('looks at the next day too, when that one is already planned', () => {
    const tomorrow = toPastDay('2026-12-09', [heavy('bench-press')]);
    expect(blocked(pushUps, TUE, input(), [], undefined, tomorrow)).toMatch(/the day after/);
    // Volume the day after a heavy day is avoided, not forbidden.
    const before = toPastDay(MON, [heavy('bench-press')]);
    expect(blocked(pushUps, TUE, input(), [before], before)).toBeUndefined();
    expect(score(pushUps, TUE, input(), [before], before).notes.join()).toMatch(/same muscles as a neighbouring day \(pressing\)/);
  });
  it('two heavy days in a row stay with their own rule', () => {
    const a = stressOf(heavy('bench-press').workout), b = stressOf(heavy('press').workout);
    expect(sharedAreas(a, b)).toEqual([]);
    expect(heavyAfterVolume(a, b)).toBeUndefined();
  });
  it('gives the heavy day to a later day of the week when its own day could not take it', () => {
    const p = plan(input({ dates: [TUE, '2026-12-10'], history: [toPastDay(MON, [pushUps])], candidates: [heavy('bench-press'), run], outline: new Map([[TUE, { kind: 'heavy', elements: ['W'], label: 'heavy' }]]) }));
    expect(p.map((x) => x.candidateId)).toEqual(['run', 'heavy bench-press']);
    expect(p[1]!.score.outline).toBe(1);
  });
});

describe('about one benchmark a week', () => {
  const done = (date: string, n = 1) => ({ date, workoutIds: ['x'], tags: [], movementKeys: [], heavy: false, benchmarkCount: n });
  it('allows a second one once in four weeks', () => {
    expect(blocked(fran, '2026-12-11', input(), [done(MON)])).toBeUndefined();
    expect(score(fran, '2026-12-11', input(), [done(MON)]).notes.join()).toMatch(/one more benchmark than usual/);
    expect(blocked(fran, '2026-12-11', input(), [done('2026-11-23'), done('2026-11-25'), done(MON)])).toBe('benchmark limit this week');
    expect(blocked(fran, '2026-12-11', input(), [done(MON, 2)])).toBe('benchmark limit this week');
  });
  it('counts one already planned later in the week, and 0 days means never a second', () => {
    const strict = { ...DEFAULT_POLICY, rules: { ...DEFAULT_POLICY.rules, benchmarkExceptionDays: 0 } };
    expect(blocked(fran, TUE, input({ policy: strict, laterDays: [done('2026-12-12')] }), [])).toBe('benchmark limit this week');
    expect(blocked(fran, TUE, input({ policy: strict, laterDays: [done('2026-12-15')] }), [])).toBeUndefined();
  });
  it('0 benchmarks a week means none', () => {
    const off = { ...DEFAULT_POLICY, rules: { ...DEFAULT_POLICY.rules, maxBenchmarksPerWeek: 0 } };
    expect(blocked(fran, TUE, input({ policy: off }), [])).toBe('benchmark limit this week');
  });
  it('keeps it for a different weekday each week', () => {
    const dates = Array.from({ length: 56 }, (_, i) => new Date(Date.parse(MON) + i * 86400000).toISOString().slice(0, 10)).filter((d) => [1, 2, 4, 5, 6].includes(new Date(d).getUTCDay()));
    const wd = [...benchmarkDays(dates).values()].map((d) => new Date(d).getUTCDay());
    expect(wd.length).toBe(8);
    expect(wd.every((d, i) => !i || d !== wd[i - 1])).toBe(true);
  });
});
