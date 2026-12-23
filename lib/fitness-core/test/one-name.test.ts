import { describe, expect, it } from 'vitest';
import { canonical, keyOf, minimalMovement, nameOf, resolve } from '../src/index';

/** Coach, 2026-12-22: DB, Dumbbell and Double Dumbbell Power Clean are one movement; one dumbbell is Single-arm. */
describe('one name per dumbbell movement', () => {
  it('two dumbbells is the default, however it is written', () => {
    for (const t of ['10 DB power cleans', '10 dumbbell power cleans', '10 double dumbbell power cleans', '10 double DB power cleans']) {
      expect(resolve(t), t).toMatchObject({ key: 'clean|implement=dumbbell|receive=power', name: 'Dumbbell Power Clean' });
    }
    expect(resolve('10 single-arm dumbbell power cleans').name).toBe('Single-arm Dumbbell Power Clean');
  });
  it('a dumbbell snatch and a get-up are done with one, so a pair is the one that says so', () => {
    expect(resolve('10 dumbbell snatches').name).toBe('Dumbbell Snatch');
    expect(resolve('10 single-arm dumbbell snatches').key).toBe(resolve('10 dumbbell snatches').key);
    expect(resolve('10 double dumbbell snatches').name).toBe('Double Dumbbell Snatch');
    expect(nameOf({ family: 'tgu', implement: 'dumbbell', count: 'single' })).toBe('Dumbbell Turkish Get-up');
  });
  it('kettlebells keep their count: one or two is written', () => {
    expect(resolve('10 double kettlebell deadlifts').name).toBe('Double Kettlebell Deadlift');
  });
  it('workouts saved with the longer form have the same name and key', () => {
    const old = { family: 'thruster', implement: 'dumbbell', count: 'double' } as const;
    expect([keyOf(old), nameOf(old), canonical(old)]).toEqual(['thruster|implement=dumbbell', 'Dumbbell Thruster', { family: 'thruster', implement: 'dumbbell' }]);
    expect(canonical({ family: 'thruster', implement: 'dumbbell', count: 'single' }).count).toBe('single');
  });
  it('a home version uses the same name', () => {
    expect(nameOf(minimalMovement({ movement: { family: 'thruster' }, reps: 10 }, false)!.movement)).toBe('Dumbbell Thruster');
  });
});
