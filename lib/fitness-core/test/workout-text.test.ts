import { describe, it, expect } from 'vitest';
import { workoutLines, workoutText, foldRounds, type Workout, type MovementPrescription } from '../src/index';

const lb = (male: number, female: number) => ({ unit: 'lb' as const, male, female });
const snatch = (reps: number): MovementPrescription => ({ reps, movement: { family: 'snatch', implement: 'dumbbell' }, load: lb(50, 35) });
const burpee = (reps: number): MovementPrescription => ({ reps, movement: { family: 'burpee', implement: 'dumbbell', variant: 'lateral-over' } });
const w = (structure: Workout['structure'], movements: MovementPrescription[]): Workout => ({ id: 'x', structure, movements, scoreType: 'time' });

describe('workout text (BTWB style)', () => {
  it('writes Fran as a rep scheme', () => {
    const fran = w({ kind: 'for-time', scheme: [21, 15, 9] }, [
      { movement: { family: 'thruster' }, load: lb(95, 65) },
      { movement: { family: 'pull-up' } },
    ]);
    expect(workoutLines(fran)).toEqual(['21-15-9 reps, for time of:', 'Thruster, 95/65 lb', 'Pull-up']);
  });

  it('folds an imported round-by-round list back into 21-15-9 (Open 24.1)', () => {
    const list = [21, 15, 9].flatMap((n) => [snatch(n), burpee(n), snatch(n), burpee(n)]);
    const lines = workoutLines(w({ kind: 'for-time', capMin: 15 }, list));
    expect(lines[0]).toBe('21-15-9 reps, for time of:');
    expect(lines).toHaveLength(6);
    expect(lines[1]).toBe('Dumbbell Snatch, 50/35 lb');
    expect(lines.at(-1)).toBe('Time cap: 15 minutes');
  });

  it('folds identical rounds into "N rounds for time of:" (Helen)', () => {
    const round: MovementPrescription[] = [
      { movement: { family: 'run' }, distanceM: 400 },
      { reps: 21, movement: { family: 'kb-swing' }, load: lb(53, 35) },
      { reps: 12, movement: { family: 'pull-up' } },
    ];
    const lines = workoutLines(w({ kind: 'for-time' }, [...round, ...round, ...round]));
    expect(lines[0]).toBe('3 rounds for time of:');
    expect(lines[1]).toBe('Run, 400 m');
    expect(lines[2]).toMatch(/^21 .*Swing, 53\/35 lb$/);
    expect(lines[3]).toBe('12 Pull-up');
  });

  it('leaves a chipper alone', () => {
    const chip = w({ kind: 'for-time' }, [snatch(50), burpee(40), snatch(30)]);
    expect(foldRounds(chip)).toBeUndefined();
    expect(workoutLines(chip)[0]).toBe('For time:');
  });

  it('writes AMRAPs and a person\'s own load', () => {
    const cindy = w({ kind: 'amrap', minutes: 20 }, [snatch(5)]);
    expect(workoutLines(cindy, { sex: 'female' })).toEqual(['Complete as many rounds as possible in 20 minutes of:', '5 Dumbbell Snatch, 35 lb']);
  });

  it('writes plain intervals without a dangling comma, and copies as-written workouts as written', () => {
    expect(workoutLines(w({ kind: 'intervals', rounds: 3, restSec: 0, scored: 'reps' }, [snatch(5)]))[0]).toBe('3 rounds of:');
    expect(workoutLines(w({ kind: 'intervals', rounds: 5, workSec: 20, restSec: 60, scored: 'reps' }, [snatch(5)]))[0]).toBe('5 rounds (20 seconds of work, resting 1 minute between rounds) of:');
    const asWritten = { ...w({ kind: 'max', what: 'reps' }, [burpee(0)]), name: 'Open 25.1', originalText: 'Complete as many reps as possible in 15 minutes of:\n3 lateral burpees over the dumbbell\n3 dumbbell hang clean-to-overheads\n30-foot walking lunge' };
    expect(workoutText(asWritten)).toBe('Open 25.1\n' + asWritten.originalText);
  });
});

describe('unbroken', () => {
  it('keeps "unbroken" on the line', () => {
    const fs = w({ kind: 'for-time', scheme: [5, 10, 15, 20, 15, 10, 5] }, [{ movement: { family: 'jump-rope', variant: 'double-under' }, params: { unbroken: true } }]);
    expect(workoutLines(fs)).toEqual(['5-10-15-20-15-10-5 reps, for time of:', 'Unbroken Double-under']);
  });
});

describe('rounds with a rest line', () => {
  it('reads "3 rounds of: 120 Air Squats, Rest 1 min" as rounds with rest, from both sources', async () => {
    const { parseBtwbRow, parsePublishedRow, workoutLines, workoutTitle } = await import('../src/index');
    const b = parseBtwbRow({ Date: '2025-01-01', Workout: '3 RFT: Air Squat', Description: '3 rounds of:\n120 Air Squats\nRest 1 min', 'Formatted Result': '12 mins', Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout;
    expect(b.structure).toEqual({ kind: 'intervals', rounds: 3, restSec: 60, scored: 'time' });
    expect(workoutLines(b)).toEqual(['3 rounds, each for time, resting 1 minute between rounds, of:', '120 Air Squat']);
    expect(workoutTitle({ ...b, name: undefined })).toBe('3 rounds, rest 1 min: Air Squat');
    const p = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: '3 rounds of:\n120 air squats\nRest 1 minute' }).workout!;
    expect(p.structure).toEqual({ kind: 'intervals', rounds: 3, restSec: 60, scored: 'time' });
  });

  it('reads "Resting 1:30 between each round" (minutes:seconds) from both sources', async () => {
    const { parseBtwbRow, parsePublishedRow, workoutLines, workoutTitle, restSecIn } = await import('../src/index');
    const text = '6 rounds, each round for time, of:\n40 Ski Erg Calories\n40 Bike Erg Calories\nResting 1:30 between each round.';
    const b = parseBtwbRow({ Date: '2026-12-12', Workout: '6 efforts: Ski Erg / Bike Erg', Description: text, 'Formatted Result': '43:05', Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout;
    expect(b.structure).toEqual({ kind: 'intervals', rounds: 6, restSec: 90, scored: 'time' });
    expect(workoutLines(b)).toEqual(['6 rounds, each for time, resting 1:30 between rounds, of:', 'Ski Erg, 40 calories', 'Bike Erg, 40 calories']);
    expect(workoutTitle({ ...b, name: undefined })).toBe('6 rounds, rest 1:30: Ski Erg / Bike Erg');
    const p = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: text }).workout!;
    expect(p.structure).toEqual({ kind: 'intervals', rounds: 6, restSec: 90, scored: 'time' });
    expect([restSecIn('Rest 2 minutes 30 seconds'), restSecIn('rest 90 seconds'), restSecIn('Rest as needed'), restSecIn('rest for 3 minutes')]).toEqual([150, 90, undefined, 180]);
  });
});

describe('lifts with their own sets', () => {
  it('reads "Shoulder press 1s, push press 3s, push jerk 5s" with each lift\'s sets, and splits logged loads by lift', async () => {
    const { parsePublishedRow, parseBtwbRow, workoutLines, workoutTitle, liftSets, scoreText, isSingleRepMax, plannedReps } = await import('../src/index');
    const w = parsePublishedRow({ title: '', url: '', cleanID: '00000000', wodRaw: 'Shoulder press 1-1-1-1-1 reps\nPush press 3-3-3-3-3 reps\nPush jerk 5-5-5-5-5 reps' }).workout!;
    expect(workoutLines(w)).toEqual(['Heaviest load for each set, lift after lift:', 'Strict Press 1-1-1-1-1', 'Push Press 3-3-3-3-3', 'Push Jerk 5-5-5-5-5']);
    expect(workoutTitle({ ...w, name: undefined })).toBe('Strict Press 5×1, Push Press 5×3, Push Jerk 5×5');
    expect(liftSets(w)!.map((l) => l.scheme.length)).toEqual([5, 5, 5]);
    expect(isSingleRepMax(w)).toBe(false);
    expect(plannedReps(w)!.reps.get('press')).toBe(5);
    const loads = [115, 120, 125, 130, 130, 140, 145, 150, 155, 155, 155, 160, 165, 165, 0];
    expect(scoreText({ score: { loads }, completed: true }, w)).toBe('Strict Press 130 · Push Press 155 · Push Jerk 165 lb top');
    const b = parseBtwbRow({ Date: '2025-01-01', Workout: 'Lifting: Shoulder Press, Push Press, and Push Jerks', Description: 'Shoulder Press 1-1-1-1-1, using heaviest weight per set\nPush Press 3-3-3-3-3, using heaviest weight per set\nPush Jerk 5-5-5-5-5, using heaviest weight per set', 'Formatted Result': '165 lbs', Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout;
    expect(b.movements.map((m) => m.sets)).toEqual([[1, 1, 1, 1, 1], [3, 3, 3, 3, 3], [5, 5, 5, 5, 5]]);
  });
});

describe('workouts the coach writes', () => {
  it('reads one-line tests as max reps of the movement', async () => {
    const { readWrittenWorkout, workoutLines, nameOf } = await import('../src/index');
    for (const t of ['Max reps strict pull-ups', 'Max set strict pull-ups', 'Strict pull-ups, max reps in one set']) {
      const w = readWrittenWorkout(t).workout!;
      expect(w.structure).toEqual({ kind: 'max', what: 'reps' });
      expect(w.movements.map((m) => nameOf(m.movement))).toEqual(['Strict Pull-up']);
    }
    expect(workoutLines(readWrittenWorkout('3 rounds for time of:\nRun 400 meters\n21 kettlebell swings, 53 lb').workout!)[0]).toBe('3 rounds for time of:');
  });
});

describe('scaling efforts with rest', () => {
  it('keeps every round and trims each round (6 x 40/40 cal at 0.8 -> 6 x 30/30)', async () => {
    const { parseBtwbRow, scaleVolume } = await import('../src/index');
    const text = '6 rounds, each round for time, of:\n40 Ski Erg Calories\n40 Bike Erg Calories\nResting 1:30 between each round.';
    const w = parseBtwbRow({ Date: '2026-12-12', Workout: '6 efforts: Ski Erg / Bike Erg', Description: text, 'Formatted Result': '43:05', Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout;
    const v = scaleVolume(w, 0.8)!;
    expect(v.workout.structure).toEqual({ kind: 'intervals', rounds: 6, restSec: 90, scored: 'time' });
    expect(v.workout.movements.map((m) => m.calories)).toEqual([30, 30]);
    expect(v.text).toBe('Ski Erg 40 cal → 30, Bike Erg 40 cal → 30');
  });
});
