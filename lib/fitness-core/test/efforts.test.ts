import { describe, it, expect } from 'vitest';
import { parsePublishedRow, workoutLines } from '../src/index';

const read = (wodRaw: string) => parsePublishedRow({ title: '', url: '', cleanID: '00230605', wodRaw });

describe('repeated efforts', () => {
  it('reads "10 200-m sandbag runs" as 10 efforts of 200 m, not 10 bare sandbag runs', () => {
    const p = read('10 200-m sandbag runs\nRest as needed between efforts.\n♀ 20 lb ♂ 30 lb');
    expect(p.workout!.structure).toMatchObject({ kind: 'intervals', rounds: 10, scored: 'time' });
    expect(p.workout!.movements).toHaveLength(1);
    expect(p.workout!.movements[0]!.distanceM).toBe(200);
    expect(p.workout!.movements[0]!.reps).toBeUndefined();
    expect(p.workout!.movements[0]!.load).toMatchObject({ male: 30, female: 20 });
    expect(workoutLines(p.workout!)).toEqual(['10 efforts, each for time, rest as needed between:', 'Sandbag Run, 200 m, 30/20 lb']);
    expect(p.flags).toEqual([]);
  });
  it('reads sprints the same way', () => {
    const p = read('6 400-meter sprints\nRest as needed between efforts.');
    expect(p.workout!.structure).toMatchObject({ kind: 'intervals', rounds: 6 });
    expect(p.workout!.movements[0]).toMatchObject({ movement: { family: 'run' }, distanceM: 400 });
  });
});
