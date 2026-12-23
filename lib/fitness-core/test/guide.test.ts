import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY, SECTIONS, blocked, bucketsOf, deriveTags, heavyReps, isCardioDay, isShortMix, keyOf, loadUnknown, plan, score, targetFit, weekOutline, mondayOf, workAmount, worksheetRowsOfKey,
  type Candidate, type EquipmentProfile, type MovementPrescription, type PlanInput, type Workout,
} from '../src/index';

/** How the Level 2 guide's analysis worksheet counts a workout (decision 0052). */
const mv = (family: string, more: Partial<MovementPrescription> = {}, ref: object = {}): MovementPrescription => ({ movement: { family, ...ref }, ...more });
const wk = (structure: Workout['structure'], ...movements: MovementPrescription[]): Workout => ({ id: 'w', structure, movements, scoreType: 'time' });
const lb = (male: number) => ({ load: { male, unit: 'lb' as const } });
const cand = (id: string, w: Workout, more: Partial<Candidate> = {}): Candidate => ({ id, workout: { ...w, id }, tags: deriveTags(w), minutes: 10, benchmark: null, ...more });

const fran = wk({ kind: 'for-time', scheme: [21, 15, 9] }, mv('thruster', lb(95)), mv('pull-up'));
const diane = wk({ kind: 'for-time', scheme: [21, 15, 9] }, mv('deadlift', lb(225)), mv('hspu'));
const cindy = wk({ kind: 'amrap', minutes: 20 }, mv('pull-up', { reps: 5 }), mv('push-up', { reps: 10 }), mv('air-squat', { reps: 15 }));
const run = (m: number, rounds = 1) => wk({ kind: 'for-time', rounds }, mv('run', { distanceM: m }));

describe('total work, as on the guide\'s worksheet', () => {
  it('counts reps over schemes and rounds', () => {
    expect(workAmount(fran)).toMatchObject({ reps: 90, meters: 0, total: 90 });
    expect(deriveTags(fran).volume).toBe('medium');
    expect(deriveTags(wk({ kind: 'for-time' }, mv('snatch', { reps: 30, ...lb(135) }))).volume).toBe('low');
  });
  it('counts every round of an AMRAP, estimated or as logged', () => {
    const a = workAmount(cindy);
    expect(a.rounds).toBeGreaterThan(12);
    expect(a.reps).toBeGreaterThan(400);
    expect(deriveTags(cindy).volume).toBe('high');
    expect(workAmount(cindy, 20).reps).toBe(600);
  });
  it('puts 800 m next to 50 reps and 3,200 m next to 200', () => {
    expect(['low', 'medium', 'medium', 'high']).toEqual([deriveTags(run(400)).volume, deriveTags(run(800)).volume, deriveTags(run(400, 8)).volume, deriveTags(run(5000)).volume]);
  });
  it('counts timed stations and Tabatas', () => {
    expect(workAmount(wk({ kind: 'for-time', rounds: 3 }, mv('push-up', { seconds: 60 }))).reps).toBe(72);
    expect(deriveTags(wk({ kind: 'tabata' }, mv('air-squat'))).volume).toBe('medium');
    expect(workAmount(wk({ kind: 'sets', scheme: [5, 5, 5] }, mv('back-squat'), mv('run', { distanceM: 400 }))).meters).toBe(400);
  });
});

describe('time and load bands', () => {
  it('cuts time at 5, 10 and 20 minutes', () => {
    const td = (min: number) => deriveTags(run(1000), { resultSec: min * 60 }).timeDomain;
    expect([4.9, 5, 10.3, 11, 20.4, 21].map(td)).toEqual(['short', 'medium', 'medium', 'long', 'long', 'endurance']);
  });
  it('reads a load on the scale of its lift: Diane medium, Fran light', () => {
    expect([deriveTags(diane).load, deriveTags(fran).load]).toEqual(['medium', 'light']);
    expect(deriveTags(wk({ kind: 'for-time' }, mv('deadlift', { reps: 10, ...lb(315) }))).load).toBe('heavy');
    const isabel = wk({ kind: 'for-time' }, mv('snatch', { reps: 30, load: { male: 135, female: 95, unit: 'lb' } }));
    expect([deriveTags(isabel).load, deriveTags(isabel, { sex: 'female' }).load]).toEqual(['medium', 'medium']);
  });
  it('never calls a barbell without a weight bodyweight: it waits for the coach', () => {
    const w = wk({ kind: 'for-time', rounds: 5 }, mv('sit-up', { reps: 20 }), mv('jerk', { reps: 5 }));
    expect(deriveTags(w)).toMatchObject({ load: 'medium', loadUnknown: true });
    expect(bucketsOf('load', deriveTags(w))).toEqual([]);
    expect(blocked(cand('x', w), '2026-12-07', input(), [])).toMatch(/barbell without a weight/);
    expect(blocked(cand('x', w, { repeat: { everyDays: 7 } }), '2026-12-07', input(), [])).toBeUndefined();
    const set: Workout = { ...w, tags: { load: 'heavy' } };
    expect(loadUnknown(set)).toBe(false);
    expect(deriveTags(set)).toMatchObject({ load: 'heavy' });
    expect(deriveTags(wk({ kind: 'sets', scheme: [5, 5, 5] }, mv('back-squat'))).loadUnknown).toBeUndefined();
    // A dumbbell or a ball without a weight is a load as well, a light one.
    expect(deriveTags(wk({ kind: 'for-time' }, mv('wall-ball', { reps: 50 })))).toMatchObject({ load: 'light' });
  });
});

const gym: EquipmentProfile = { id: 'gym', name: 'Gym', limits: [], items: (['barbell', 'plate', 'dumbbell', 'medball', 'bar', 'rings', 'box', 'rope', 'ghd', 'wall', 'rower', 'jump-rope', 'rack', 'none', 'bodyweight'] as const).map((implement) => ({ implement, quantity: 8 })) };
const input = (over: Partial<PlanInput> = {}): PlanInput => ({ dates: [], history: [], candidates: [], policy: DEFAULT_POLICY, equipmentFor: () => gym, lastWorkoutDate: new Map(), lastMovementDate: new Map(), outline: new Map(), ...over });

describe('the guide\'s rules in the planner', () => {
  it('keeps heavy days at or under the most working reps', () => {
    const five = cand('a', wk({ kind: 'sets', scheme: [5, 5, 5, 5, 5] }, mv('back-squat'))), ten = cand('b', wk({ kind: 'sets', scheme: [10, 10, 10, 10] }, mv('back-squat')));
    expect([heavyReps(five), heavyReps(ten)]).toEqual([25, 40]);
    expect(blocked(five, '2026-12-07', input(), [])).toBeUndefined();
    expect(blocked(ten, '2026-12-07', input(), [])).toMatch(/40 heavy reps: more than 30/);
  });
  it('knows short couplets and triplets and cardio days', () => {
    expect([isShortMix(deriveTags(fran), 5), isShortMix(deriveTags(cindy), 20), isCardioDay(deriveTags(run(5000))), isCardioDay(deriveTags(fran))]).toEqual([true, false, true, false]);
  });
  it('favours a worksheet movement that has been missing', () => {
    const ghd = cand('g', wk({ kind: 'for-time' }, mv('sit-up', { reps: 50 }, { variant: 'ghd' }))), key = keyOf(ghd.workout.movements[0]!.movement);
    const s = (last: string) => score(ghd, '2026-12-07', input({ lastMovementDate: new Map([[key, last]]) }), []);
    expect(s('2026-10-01').notes.join()).toMatch(/brings back ghd sit-up/);
    expect(s('2026-12-01').notes.join()).not.toMatch(/brings back/);
  });
  it('ticks the worksheet rows of a movement', () => {
    const rows = (k: string) => worksheetRowsOfKey(k).map((r) => r.id);
    expect([rows('sit-up|variant=ghd'), rows('sit-up'), rows('clean-and-jerk'), rows('jump-rope|variant=double-under'), rows('jump-rope'), rows('dip')])
      .toEqual([['ghd-sit-up'], ['sit-up'], ['clean', 'jerk'], ['double-under'], [], ['ring-dip']]);
  });
  it('looks for as many heavy and cardio days a week as the coach asks', () => {
    const week = ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-12'], kinds = (o: ReturnType<typeof weekOutline>) => [...o.values()].map((s) => s.kind).sort();
    expect(kinds(weekOutline(week))).toEqual(['heavy', 'mono']);
    expect(kinds(weekOutline(week, new Set(), { heavy: 1, cardio: 2 }))).toEqual(['heavy', 'mono', 'mono']);
    expect(kinds(weekOutline(week, new Set(), { heavy: 0, cardio: 1 }))).toEqual(['mono']);
    expect(kinds(weekOutline(week, new Set(), { cardioWeeks: new Set([mondayOf(week[0]!)]) }))).toEqual(['heavy']);
  });
  it('gives the cardio day to a cardio workout', () => {
    const c = [cand('fran', fran), cand('5k', run(5000), { minutes: 25 })];
    expect(plan(input({ dates: ['2026-12-07'], candidates: c, outline: new Map([['2026-12-07', { kind: 'mono', elements: ['M'], label: 'cardio' }]]) }))[0]!.candidateId).toBe('5k');
  });
});

describe('fit to targets', () => {
  it('leaves priority out on heavy days, and is 100 only when every bucket is on target', () => {
    expect(bucketsOf('priority', deriveTags(wk({ kind: 'sets', scheme: [5] }, mv('deadlift'))))).toEqual([]);
    const t = { tags: deriveTags(fran) };
    const all = Object.fromEntries(SECTIONS.map((s) => [s, Object.fromEntries(Object.keys(DEFAULT_POLICY.targets[s]).map((k) => [k, bucketsOf(s, t.tags).filter((b) => b === k).length * (s === 'modality' ? 50 : 100)]))]));
    expect(targetFit(all as never, [t]).total).toBe(100);
    expect(targetFit(DEFAULT_POLICY.targets, [t]).total).toBeLessThan(50);
  });
  it('has default targets that add up to 100 in every section', () => {
    for (const s of SECTIONS) expect(Object.values(DEFAULT_POLICY.targets[s]).reduce((a, b) => a + b, 0)).toBe(100);
  });
});
