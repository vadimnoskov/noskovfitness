import { describe, it, expect } from 'vitest';
import { toDumbbell, dumbbellReady, movementLine, type Workout } from '../src';

const fran: Workout = { id: 'f', name: 'Fran', structure: { kind: 'for-time', scheme: [21, 15, 9] }, scoreType: 'time',
  movements: [{ movement: { family: 'thruster' }, load: { unit: 'lb', male: 95, female: 65 } }, { movement: { family: 'pull-up' } }] };
const helen: Workout = { id: 'h', name: 'Helen', structure: { kind: 'for-time', rounds: 3 }, scoreType: 'time',
  movements: [{ movement: { family: 'run' }, distanceM: 400 }, { movement: { family: 'kb-swing', implement: 'kettlebell' }, reps: 21, load: { unit: 'lb', male: 53, female: 35 } }, { movement: { family: 'pull-up' }, reps: 12 }] };

describe('dumbbell track: the heaviest pair here', () => {
  it('accepts a location whose heaviest pair is lighter than 50/35, and uses it', async () => {
    const { checkEquipment, personalize } = await import('../src');
    const home = { id: 'h', name: 'Home', items: [{ implement: 'dumbbell' as const, quantity: 4, loads: [{ value: 20, unit: 'lb' as const, qty: 2 }, { value: 30, unit: 'lb' as const, qty: 2 }] }, { implement: 'bar' as const, quantity: 1 }] };
    const d = toDumbbell(fran)!;
    const check = checkEquipment(d, home, 1);
    expect(check.ok).toBe(true);
    expect(check.warnings.join(' ')).toMatch(/heaviest here 30 lb/);
    const v = personalize(d, { id: 'a', sex: 'male' }, home);
    expect(v.workout.movements[0]!.load!.male).toBe(30);
    expect(v.changes[0]!.why).toBe('the heaviest pair here');
    // A plain dumbbell Rx (not the track's) still needs a weight near it.
    const plain = { ...d, movements: [{ ...d.movements[0]!, load: { unit: 'lb' as const, male: 50, female: 35 } }, d.movements[1]!] };
    expect(checkEquipment(plain, home, 1).ok).toBe(false);
  });
});

describe('dumbbell track', () => {
  it('turns barbell movements into a pair of dumbbells at 50/35 lb', () => {
    const d = toDumbbell(fran)!;
    expect(d.name).toBe('Fran (dumbbell version)');
    expect(d.movements[0]!.movement).toMatchObject({ family: 'thruster', implement: 'dumbbell', count: 'double' });
    expect(d.movements[0]!.load).toEqual({ male: 50, female: 35, unit: 'lb', upTo: true });
    expect(d.movements[1]).toBe(fran.movements[1]); // pull-ups as they are (the location decides)
    expect(movementLine(d.movements[0]!, 'female')).toMatch(/Dumbbell Thruster 35 lb/);
  });

  it('a kettlebell swing becomes one dumbbell', () => {
    expect(toDumbbell(helen)!.movements[1]!.movement).toMatchObject({ family: 'kb-swing', implement: 'dumbbell', count: 'single' });
  });

  it('leaves no Rx on heavy days, and skips what has no dumbbell version', () => {
    const dl: Workout = { id: 'd', name: 'Deadlift 5-5-5', structure: { kind: 'sets', scheme: [5, 5, 5] }, scoreType: 'load', movements: [{ movement: { family: 'deadlift' } }] };
    expect(toDumbbell(dl)!.movements[0]!.load).toBeUndefined();
    const gm: Workout = { id: 'g', structure: { kind: 'for-time' }, scoreType: 'time', movements: [{ movement: { family: 'good-morning' }, reps: 10 }] };
    expect(toDumbbell(gm)).toBeUndefined();
    const cindy: Workout = { id: 'c', name: 'Cindy', structure: { kind: 'amrap', minutes: 20 }, scoreType: 'rounds-reps', movements: [{ movement: { family: 'pull-up' }, reps: 5 }] };
    expect(toDumbbell(cindy)).toBeUndefined(); // nothing to convert
    expect(dumbbellReady(cindy)).toBe(true);
    expect(dumbbellReady(fran)).toBe(false);
  });
});
