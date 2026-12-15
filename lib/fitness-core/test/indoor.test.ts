import { describe, expect, it } from 'vitest';
import { readWrittenWorkout, toMinimal, toIndoor, workoutLines, type Workout } from '../src/index';

const home = (text: string, name?: string) => toMinimal({ ...(readWrittenWorkout(text).workout as Workout), id: 'w', name }, { jumpRope: true })!.workout;
const lines = (w: Workout) => workoutLines(w, { sex: 'female' });

describe('indoor (no running) versions', () => {
  it('Helen: each 400 m becomes jacks, toe-taps and climbers, still 3 rounds for time', () => {
    const v = toIndoor(home('3 rounds for time of:\nRun 400 m\n21 kettlebell swings, 53/35 lb\n12 pull-ups', 'Helen'))!;
    expect(lines(v.workout)).toEqual(['3 rounds for time of:', '30 Jumping Jack', '40 Toe-Tap', '30 Mountain Climber', '21 Dumbbell Swing, 15 lb', '12 Double Dumbbell Bent-over Row, 15 lb']);
    expect(v.workout.name).toBe('Helen (indoor)');
    expect(v.workout.scoreType).toBe('time');
    expect(v.changes[1]).toBe('Run 400 m → 30 Jumping Jack, 40 Toe-Tap, 30 Mountain Climber (about 2:24)');
  });
  it('longer runs inside a workout use the five-move mix, a pass per 5 minutes, each move about a minute or less', () => {
    const v = toIndoor(home('For time:\nRun 1 mile\n50 air squats\nRun 1 mile'))!;
    const reps = v.workout.movements.filter((m) => m.movement.family !== 'air-squat');
    expect(reps).toHaveLength(20);
    expect(reps.every((m) => (m.reps ?? 0) <= 40 || m.movement.family === 'toe-tap' || m.distanceM)).toBe(true);
    expect(v.workout.movements[0]!.movement.family).not.toBe(v.workout.movements[5]!.movement.family);
  });
  it('a workout that is only a run becomes rounds for time of the mix; a timed run an AMRAP', () => {
    const tt = toIndoor({ id: 'r', name: 'Run 5 km TT', structure: { kind: 'for-time' }, movements: [{ movement: { family: 'run' }, distanceM: 5000 }], scoreType: 'time' } as Workout)!.workout;
    expect(tt.structure).toEqual({ kind: 'for-time', rounds: 10 });
    expect(tt.scoreType).toBe('time');
    expect(lines(tt)).toContain('Shuttle Run, 50 m');
    const timed = toIndoor({ id: 't', structure: { kind: 'for-time' }, movements: [{ movement: { family: 'run' }, seconds: 1200 }], scoreType: 'time' } as Workout)!.workout;
    expect(timed.structure).toEqual({ kind: 'amrap', minutes: 20 });
    expect(timed.scoreType).toBe('rounds-reps');
  });
  it('no run, no indoor version; reps are always fives', () => {
    expect(toIndoor(home('21-15-9 reps for time of:\nThrusters, 95/65 lb\nPull-ups'))).toBeUndefined();
    const v = toIndoor(home('5 rounds for time of:\nRun 200 m\n10 burpees'))!;
    expect(v.workout.movements.every((m) => !m.reps || m.reps % 5 === 0)).toBe(true);
  });
});
