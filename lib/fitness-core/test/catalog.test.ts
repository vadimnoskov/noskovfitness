import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_FAMILIES, FAMILIES, FAMILY_BY_ID, checkEquipment, estimateMinutes, resolve, setCatalog, stimulusFor, suggestWarmUp, toMinimal, type Family, type PlannerFacts, type Workout } from '../src/index';

const birdDog: Family = { id: 'bird-dog', name: 'Bird Dog', modality: 'G', pattern: 'core', implements: ['bodyweight'], unit: 'reps', match: ['bird[- ]?dogs?'] };

const facts: PlannerFacts = { mainStress: 'midline', alsoWorks: '', role: 'metcon', skill: 'low', impact: 'low', station: 'none', easier: [], harder: [] };

describe('replacing the movement catalog', () => {
  afterEach(() => setCatalog(BUILT_IN_FAMILIES));

  it('starts with the built-in list', () => {
    expect(FAMILIES.map((f) => f.id)).toEqual(BUILT_IN_FAMILIES.map((f) => f.id));
  });
  it('a movement added to it is read from text at once, and gone when it is taken out', () => {
    expect(resolve('10 Bird Dogs').review).toBe('unknown');
    setCatalog([...BUILT_IN_FAMILIES, birdDog]);
    expect(resolve('10 Bird Dogs')).toMatchObject({ key: 'bird-dog', name: 'Bird Dog' });
    setCatalog(BUILT_IN_FAMILIES);
    expect(resolve('10 Bird Dogs').review).toBe('unknown');
    expect(FAMILY_BY_ID['bird-dog']).toBeUndefined();
  });
  it('a renamed movement and variant show the new names under the same key', () => {
    const before = resolve('GHD Sit-ups');
    setCatalog(BUILT_IN_FAMILIES.map((f) => (f.id === 'sit-up' ? { ...f, variantNames: { ...f.variantNames, ghd: 'Sit-up on the GHD' } } : f)));
    expect(resolve('GHD Sit-ups')).toMatchObject({ key: before.key, name: 'Sit-up on the GHD' });
  });
  it('refuses a broken list and keeps the one in use', () => {
    expect(() => setCatalog([])).toThrow(/empty/);
    expect(() => setCatalog([birdDog, birdDog])).toThrow(/twice/);
    expect(() => setCatalog([{ ...birdDog, match: ['bird('] }])).toThrow(/can't be read/);
    expect(() => setCatalog([{ ...birdDog, implements: [] }])).toThrow(/no equipment/);
    expect(() => setCatalog([{ ...birdDog, facts: { ...facts, home: [{ to: { family: 'nothing' } }] } }])).toThrow(/not in the catalog/);
    expect(FAMILIES).toHaveLength(BUILT_IN_FAMILIES.length);
    expect(resolve('10 Burpees').key).toBe('burpee');
  });
});

describe('facts of a movement', () => {
  afterEach(() => setCatalog(BUILT_IN_FAMILIES));
  const w: Workout = { id: 'w', structure: { kind: 'for-time', rounds: 3 }, movements: [{ movement: { family: 'bird-dog' }, reps: 20 }], scoreType: 'time' };
  const gym = { id: 'g', name: 'Gym', items: [{ implement: 'box' as const, quantity: 4 }] };

  it('are used by the estimate, set breaks, warm-up, home version and equipment check', () => {
    setCatalog([...BUILT_IN_FAMILIES, { ...birdDog, facts }]);
    const plain = estimateMinutes(w)!;
    expect(stimulusFor(w, undefined).breaks).toHaveLength(1);
    expect(toMinimal(w)!.workout.movements[0]!.movement.family).toBe('bird-dog');
    expect(checkEquipment(w, gym, 4).ok).toBe(true);

    setCatalog([...BUILT_IN_FAMILIES, { ...birdDog, facts: { ...facts, secPerRep: 6, easy: true, needs: [{ equipment: 'bench' }], warmUp: [{ drill: 'bird-dog', text: '5 slow bird dogs per side' }], home: [{ to: { family: 'plank' }, seconds: 30 }] } }]);
    expect(estimateMinutes(w)!).toBeGreaterThan(plain * 2);
    expect(stimulusFor(w, undefined).breaks).toHaveLength(0);
    expect(suggestWarmUp(w).specific[0]).toBe('5 slow bird dogs per side');
    expect(toMinimal(w)!.workout.movements[0]).toMatchObject({ movement: { family: 'plank' }, seconds: 30 });
    expect(checkEquipment(w, gym, 4).problems).toEqual(['Bird Dog: no bench at Gym']);
  });
  it('every built-in movement has them', () => {
    expect(BUILT_IN_FAMILIES.filter((f) => !f.facts).map((f) => f.id)).toEqual([]);
  });
});
