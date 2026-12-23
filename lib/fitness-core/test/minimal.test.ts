import { describe, expect, it } from 'vitest';
import { parseBtwbRow, toMinimal, workoutLines, type Workout } from '../src/index';

const w = (name: string, desc: string, result = '10 mins'): Workout =>
  parseBtwbRow({ Date: '2025-01-01', Workout: name, Description: desc, 'Formatted Result': result, Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout;
const lines = (x: Workout, sex: 'male' | 'female' = 'female') => workoutLines(toMinimal(x, { jumpRope: false })!.workout, { sex });

describe('minimal-equipment track', () => {
  it('Fran: dumbbell thrusters at 25/15 and bent-over rows for pull-ups', () => {
    const v = toMinimal(w('Fran', '21-15-9 reps of:\nThrusters, 95 lbs\nPull-ups'))!;
    expect(workoutLines(v.workout, { sex: 'female' })).toEqual(['21-15-9 reps, for time of:', 'Double Dumbbell Thruster, 15 lb', 'Double Dumbbell Bent-over Row, 15 lb']);
    expect(v.workout.name).toBe('Fran (minimal equipment)');
    expect(v.changes.join('\n')).toMatch(/Pull-up → Double Dumbbell Bent-over Row/);
  });
  it('Helen: run stays, kettlebell swings become single dumbbell swings', () => {
    expect(lines(w('Helen', '3 rounds for time of:\n400 m Run\n21 Kettlebell Swings, 24 kg\n12 Pull-ups'))).toEqual(
      ['3 rounds for time of:', 'Run, 400 m', '21 Dumbbell Swing, 15 lb', '12 Double Dumbbell Bent-over Row, 15 lb']);
  });
  it('heavy days become slow sets of at least 5 with the person\'s own load', () => {
    const v = toMinimal(w('Back Squat : 1-1-1-1-1', 'Sets\n1 Back Squats', '300 lbs'))!;
    expect(v.workout.structure).toEqual({ kind: 'sets', scheme: [5, 5, 5, 5, 5] });
    expect(workoutLines(v.workout)[0]).toMatch(/^Dumbbell Goblet Squat 5-5-5-5-5, slow: about 4 seconds down, 2-second pause, then up fast/);
    expect(v.workout.movements[0]!.load).toBeUndefined();
  });
  it('machines become running and double-unders single-unders or jumping jacks', () => {
    const x = w('Row and DU', '3 rounds for time of:\n500 m Row\n50 Double Unders');
    expect(lines(x)).toEqual(['3 rounds for time of:', 'Run, 400 m', '100 Jumping Jack']);
    expect(workoutLines(toMinimal(x, { jumpRope: true })!.workout)).toContain('100 Single-under');
  });
  it('a plank pull-through stays one dumbbell, never a pair', () => {
    expect(lines(w('Pull-through', '3 rounds for time of:\n10 Plank Pull-throughs\n10 Burpees'))).toEqual(['3 rounds for time of:', '10 Plank Pull-through, 15 lb', '10 Burpee']);
  });
  it('no high-skill gymnastics', () => {
    const x = w('MU HSPU T2B', 'AMRAP 12 mins:\n5 Muscle-ups\n10 Handstand Push-ups\n15 Toes-to-bar');
    const text = lines(x).join('\n');
    expect(text).not.toMatch(/Muscle-up|Handstand|Toes/);
    expect(text).toMatch(/10 Double Dumbbell Bent-over Row/);
  });
});

describe('minimal-equipment names', () => {
  it('names a converted workout after what it is when the old name says what was swapped away', () => {
    const row = { id: 'r', name: 'Row 2 km TT', structure: { kind: 'for-time' }, movements: [{ movement: { family: 'row' }, distanceM: 2000 }], scoreType: 'time' } as never;
    expect(toMinimal(row)!.workout.name).toBe('Run 1.6 km TT');
    const jackie = { id: 'j', name: 'Jackie', structure: { kind: 'for-time' }, movements: [{ movement: { family: 'row' }, distanceM: 1000 }, { movement: { family: 'thruster' }, reps: 50 }], scoreType: 'time' } as never;
    expect(toMinimal(jackie)!.workout.name).toBe('Jackie (minimal equipment)');
  });
});
