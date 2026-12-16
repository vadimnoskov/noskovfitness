import { describe, expect, it } from 'vitest';
import { readWrittenWorkout, textCheck, type Workout } from '../src/index';

const read = (t: string) => readWrittenWorkout(t).workout as Workout;

describe('text check (library review)', () => {
  it('a faithful reading matches', () => {
    const t = '3 rounds for time of:\nRun 400 meters\n21 kettlebell swings, 53/35 lb\n12 pull-ups';
    expect(textCheck(t, read(t))).toEqual({ ok: true, missing: [] });
  });
  it('names the numbers the reading lost', () => {
    const lost = { structure: { kind: 'for-time' }, movements: [{ movement: { family: 'run' }, distanceM: 800 }, { movement: { family: 'snatch' } }, { movement: { family: 'run' }, distanceM: 800 }], scoreType: 'time' } as unknown as Workout;
    expect(textCheck('For time:\nRun 800 meters\nSnatch, 30 reps\nRun 800 meters', lost)).toEqual({ ok: false, missing: [30] });
  });
  it('accepts converted distances and ignores prose lines', () => {
    const t = 'For time:\nRun 1,600 meters\n50 air squats\nPost time to comments. Compare to 120305.';
    expect(textCheck(t, read('For time:\nRun 1600 meters\n50 air squats')).ok).toBe(true);
  });
  it('accepts wall-ball targets in feet', () => {
    const t = '4 rounds for time of:\n10 triple-unders\n20 chest-to-bar pull-ups\n30 wall-ball shots\n♀ 14-lb medicine ball to a 9-foot target\n♂ 20-lb medicine ball to a 10-foot target';
    expect(textCheck(t, read(t)).missing).toEqual([]);
  });
});
