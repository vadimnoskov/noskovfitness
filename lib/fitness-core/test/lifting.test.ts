import { describe, expect, it } from 'vitest';
import { liftPlan, readWrittenWorkout, withCap, type Workout } from '../src/index';
import { liftFacts, loadsOf, mergeSets, planIndex, readSets, setsToText, withRests } from '../../../artifacts/mobile/src/lib/lifting';

const mv = (family: string, extra: object = {}) => ({ movement: { family }, ...extra }) as Workout['movements'][number];
const w = (x: Partial<Workout>) => ({ id: 'w', scoreType: 'load', movements: [mv('back-squat')], ...x }) as Workout;
const max = liftPlan(w({ name: 'Back Squat : 1 Rep Max', structure: { kind: 'max', what: 'load' } as never }))!;
const five = liftPlan(w({ structure: { kind: 'sets', scheme: [5, 5, 5, 5, 5] } }))!;

describe('heavy days (decision 0062)', () => {
  it('plans a max, sets, sets with a rest and a lift on the clock', () => {
    expect(max).toMatchObject({ kind: 'max', sets: [], maxReps: 1, restSec: null, barbell: true });
    expect(liftPlan(w({ name: 'Back Squat : 5 Rep Max', structure: { kind: 'max', what: 'load' } as never }))!.maxReps).toBe(5);
    expect(five).toMatchObject({ kind: 'sets', restSec: null });
    expect(five.sets.map((s) => s.reps)).toEqual([5, 5, 5, 5, 5]);
    expect(liftPlan(w({ structure: { kind: 'sets', scheme: [10, 8, 6, 4, 2], restSec: 90 } }))!.restSec).toBe(90);
    const clock = liftPlan(w({ structure: { kind: 'emom', minutes: 20, everySec: 120 }, scoreType: 'none', movements: [mv('clean', { reps: 2 })] }))!;
    expect(clock).toMatchObject({ kind: 'clock', everySec: 120 });
    expect(clock.sets).toHaveLength(10);
  });

  it('leaves conditioning, bodyweight EMOMs and slow home sets on the ordinary clock', () => {
    expect(liftPlan(w({ structure: { kind: 'for-time' }, scoreType: 'time' }))).toBeUndefined();
    expect(liftPlan(w({ structure: { kind: 'emom', minutes: 10 }, scoreType: 'none', movements: [mv('pull-up', { reps: 5 })] }))).toBeUndefined();
    expect(liftPlan(w({ structure: { kind: 'emom', minutes: 10 }, scoreType: 'none', movements: [mv('deadlift', { reps: 15 })] }))).toBeUndefined();
    expect(liftPlan(w({ structure: { kind: 'sets', scheme: [5, 5, 5] }, movements: [mv('goblet-squat', { params: { slow: true } })] }))).toBeUndefined();
  });

  it('reads the rest between sets from the text', () => {
    const s = { kind: 'sets' as const, scheme: [10, 8, 6, 4, 2] };
    expect(withCap(s, 'Bench press 10-8-6-4-2 reps\nRest 1:30 between sets')).toEqual({ ...s, restSec: 90 });
    expect(withCap(s, 'Bench press 10-8-6-4-2 reps\nRest as needed')).toEqual(s);
    expect(withCap(s, 'Deadlift 5-4-3-2-1 reps\nRest 5 minutes\nRow 1000 m')).toEqual(s);
  });

  it('reads a lift on the clock as a coach writes it', () => {
    const plan = (t: string) => { const p = liftPlan({ ...readWrittenWorkout(t).workout } as Workout); return p && [p.kind, p.sets.length, p.everySec]; };
    expect(plan('Every 2:00 for 10 sets:\n2 Power Clean')).toEqual(['clock', 10, 120]);
    expect(plan('Every 90 seconds for 8 sets, for load:\n3 Back Squat')).toEqual(['clock', 8, 90]);
    expect(plan('Every minute for 10 sets:\n1 Power Clean')).toEqual(['clock', 10, 60]);
    expect(plan('Every 2 minutes for 20 minutes:\n2 Power Clean')).toEqual(['clock', 10, 120]);
  });

  it("reads Vadim's squat day as typed", () => {
    const { sets, bad } = readSets('45x10, 95x5, 115 x 5, 135x3, 165×3, 195x2, 225x2, 255, 265, 275', 1);
    expect(bad).toEqual([]);
    expect(sets).toHaveLength(10);
    expect(loadsOf(max, sets)).toEqual([275]);
    expect(setsToText(sets, 1)).toBe('45x10, 95x5, 115x5, 135x3, 165x3, 195x2, 225x2, 255, 265, 275');
  });

  it('reads spaces, units, misses and half kilos, and says what it could not read', () => {
    expect(readSets('60x5 80x3 100kg 102,5 missed', 1)).toEqual({ sets: [{ load: 60, reps: 5 }, { load: 80, reps: 3 }, { load: 100, reps: 1 }, { load: 102.5, reps: 1, missed: true }], bad: [] });
    expect(readSets('45x10, heavy', 1).bad).toEqual(['heavy']);
    expect(loadsOf(max, readSets('255, 265, 275 missed', 1).sets)).toEqual([265]);
  });

  it('counts only sets of enough reps for a 5 rep max', () => {
    expect(loadsOf({ ...max, maxReps: 5 }, readSets('185x5, 205x5, 225x3', 5).sets)).toEqual([205]);
  });

  it('repeats a missed heavy set, but the clock moves on', () => {
    const sets = [{ load: 135, reps: 5, warmUp: true }, { load: 205, reps: 5 }, { load: 215, reps: 5, missed: true }];
    expect(planIndex(five, sets)).toBe(1);
    expect(planIndex({ ...five, kind: 'clock' }, sets)).toBe(2);
    expect(loadsOf(five, sets)).toEqual([205]);
  });

  it('keeps recorded rests when a weight is fixed', () => {
    const rec = [{ load: 45, reps: 10 }, { load: 95, reps: 5, restSec: 70 }];
    expect(withRests(readSets('45x10, 105x5', 1).sets, rec)[1]).toEqual({ load: 105, reps: 5, restSec: 70 });
    expect(withRests(readSets('45x10, 75x5, 95x5', 1).sets, rec)[1]).toEqual({ load: 75, reps: 5 });
  });

  it('saves warm-ups with the heavy sets from the boxes', () => {
    const rec = [{ load: 135, reps: 5, warmUp: true }, { load: 205, reps: 5, restSec: 180 }, { load: 215, reps: 5, missed: true, restSec: 200 }];
    expect(mergeSets(five, [{ load: 135, reps: 5 }], rec, [210, 215])).toEqual([
      { load: 135, reps: 5, warmUp: true }, { load: 210, reps: 5, restSec: 180 }, { load: 215, reps: 5, missed: true, restSec: 200 }, { load: 215, reps: 5 }]);
    expect(mergeSets(five, [], [], [205, 205])).toEqual([]);
  });

  it('sums up a day for the comparison', () => {
    const f = liftFacts([{ load: 225, reps: 2 }, { load: 255, reps: 1, restSec: 180 }, { load: 265, reps: 1, restSec: 220 }, { load: 275, reps: 1, restSec: 260 }, { load: 285, reps: 1, missed: true, restSec: 240 }]);
    expect(f).toEqual({ top: 275, count: 5, misses: 1, totalSec: 900, nearRestSec: 220, lastJump: 10 });
  });
});
