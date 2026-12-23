import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_FAMILIES, FAMILIES, FAMILY_BY_ID, resolve, setCatalog, type Family } from '../src/index';

const birdDog: Family = { id: 'bird-dog', name: 'Bird Dog', modality: 'G', pattern: 'core', implements: ['bodyweight'], unit: 'reps', match: ['bird[- ]?dogs?'] };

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
    expect(FAMILIES).toHaveLength(BUILT_IN_FAMILIES.length);
    expect(resolve('10 Burpees').key).toBe('burpee');
  });
});
