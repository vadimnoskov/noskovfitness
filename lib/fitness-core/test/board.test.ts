import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY, deriveTags, moveTarget, neighbours, plan, rankDay, ruleChecks, shortFormat, shortTitle, weekCheck, workoutFacts,
  type BoardItem, type Candidate, type EquipmentProfile, type MovementPrescription, type PlanInput, type Workout,
} from '../src/index';

/** What the Program screen shows and counts (decision 0053). */
const mv = (family: string, more: Partial<MovementPrescription> = {}): MovementPrescription => ({ movement: { family }, ...more });
const wk = (structure: Workout['structure'], ...movements: MovementPrescription[]): Workout => ({ id: 'w', structure, movements, scoreType: 'time' });
const lb = (male: number) => ({ load: { male, unit: 'lb' as const } });
const item = (date: string, w: Workout, minutes = 10, benchmark?: { category: string }): BoardItem => { const tags = deriveTags(w); return { date, tags, facts: workoutFacts(w, tags, minutes, benchmark) }; };

const fran = wk({ kind: 'for-time', scheme: [21, 15, 9] }, mv('thruster', lb(95)), mv('pull-up'));
const squat = wk({ kind: 'sets', scheme: [5, 5, 5, 5, 5] }, mv('back-squat'));
const run = wk({ kind: 'for-time' }, mv('run', { distanceM: 5000 }));
const lunges = wk({ kind: 'for-time' }, mv('lunge', { reps: 150 }));
const muscleUps = wk({ kind: 'for-time' }, mv('muscle-up', { reps: 30 }));

describe('a card on the board', () => {
  it('has a short name and format', () => {
    expect(shortTitle(fran)).toBe('Thruster + Pull-up');
    expect(shortTitle({ ...fran, name: 'Fran' }, { category: 'girl' })).toBe('Fran');
    expect(shortTitle(wk({ kind: 'for-time' }, mv('run'), mv('pull-up'), mv('push-up'), mv('air-squat')))).toBe('Run + Pull-up + 2 more');
    expect(shortFormat(squat)).toBe('5×5');
    expect(shortFormat(wk({ kind: 'sets', scheme: [5, 3, 1] }, mv('back-squat')))).toBe('5-3-1');
  });
  it('knows how much work it is and what it ticks', () => {
    expect(item('2027-01-04', fran).facts).toMatchObject({ reps: 90, cardio: false, shortMix: true, skill: false, benchmark: false });
    expect(item('2027-01-04', squat).facts.heavyReps).toBe(25);
    expect(item('2027-01-04', run).facts).toMatchObject({ meters: 5000, cardio: true });
    expect(item('2027-01-04', muscleUps).facts.skill).toBe(true);
  });
});

describe('the weeks on the board', () => {
  it('checks a week for its heavy, cardio, skill and benchmark days', () => {
    const items = [item('2027-01-04', squat), item('2027-01-05', run, 25), item('2027-01-07', fran, 6, { category: 'girl' }), item('2027-01-11', muscleUps)];
    expect(weekCheck(items, '2027-01-04')).toEqual({ workouts: 3, heavy: 1, cardio: 1, skill: 0, benchmarks: 1 });
    // A run next to other work the same day is not a cardio day.
    expect(weekCheck([item('2027-01-05', run), item('2027-01-05', squat)], '2027-01-04').cardio).toBe(0);
  });
  it('finds heavy work after high volume for the same muscles, on neighbouring days only', () => {
    expect(neighbours([item('2027-01-04', lunges), item('2027-01-05', squat)]).heavyAfterVolume).toEqual([{ date: '2027-01-05', area: 'legs' }]);
    expect(neighbours([item('2027-01-04', lunges), item('2027-01-06', squat)])).toEqual({ heavyAfterVolume: [], sameMuscles: [] });
  });
  it('says how each rule holds, per week or per workout', () => {
    const r = ruleChecks([item('2027-01-04', squat), item('2027-01-05', run, 25), item('2027-01-11', fran)], { ...DEFAULT_POLICY.rules, heavyPerWeek: 1, heavyRepsMax: 20 });
    expect(r.heavyPerWeek).toEqual({ ok: false, have: 1, of: 2 });
    expect(r.heavyRepsMax).toEqual({ ok: false, have: 0, of: 1 });
    expect(r.shortMixShare.have).toBe(33);
    expect(ruleChecks([], DEFAULT_POLICY.rules).heavyPerWeek).toEqual({ ok: true, have: 0, of: 0 });
  });
});

describe('dragging a target', () => {
  it('shares the rest in the proportions they had, and stays at 100', () => {
    expect(moveTarget({ a: 50, b: 30, c: 20 }, 'a', 0)).toEqual({ a: 0, b: 60, c: 40 });
    for (let v = 0; v <= 100; v += 7) expect(Object.values(moveTarget({ a: 20, b: 10, c: 30, d: 28, e: 12 }, 'c', v)).reduce((x, y) => x + y, 0)).toBe(100);
    expect(moveTarget({ a: 100, b: 0, c: 0 }, 'a', 40)).toEqual({ a: 40, b: 30, c: 30 });
  });
});

describe('the choices for one day', () => {
  const gym: EquipmentProfile = { id: 'gym', name: 'Gym', items: [{ implement: 'barbell', quantity: 4, loads: [{ value: 45, unit: 'lb' }] }, { implement: 'plate', quantity: 40, loads: [{ value: 45, unit: 'lb', qty: 20 }] },
    { implement: 'rack', quantity: 4 }, { implement: 'bar', quantity: 4 }, { implement: 'none', quantity: 9 }, { implement: 'rings', quantity: 4 }] };
  const candidates: Candidate[] = Object.entries({ fran, squat, run, lunges, muscleUps }).map(([id, w]) => ({ id, workout: { ...w, id }, tags: deriveTags(w), minutes: 10, benchmark: null }));
  const input: PlanInput = { dates: ['2027-01-05'], history: [], candidates, policy: DEFAULT_POLICY, equipmentFor: () => gym, lastWorkoutDate: new Map([['fran', '2027-01-02']]), lastMovementDate: new Map(), outline: new Map() };
  it('lists every workout, best first, those against a rule last with the reason', () => {
    const list = rankDay(input, '2027-01-05');
    expect(list.map((x) => x.c.id).sort()).toEqual(candidates.map((c) => c.id).sort());
    expect(list.at(-1)).toMatchObject({ c: { id: 'fran' }, reason: expect.any(String) });
    expect(list[0]!.reason).toBeUndefined();
  });
  it('puts first what the planner itself would pick', () => {
    expect(rankDay(input, '2027-01-05')[0]!.c.id).toBe(plan(input)[0]!.candidateId);
  });
});
