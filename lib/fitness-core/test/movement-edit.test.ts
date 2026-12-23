import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_FAMILIES, EXTRA_EQUIPMENT, FAMILY_BY_ID, movementFrom, resolve, resolveSequence, setCatalog, toMinimal, type MovementInput, type Workout } from '../src/index';

const form = (p: Partial<MovementInput> = {}): MovementInput => ({
  name: 'Bird Dog', modality: 'G', pattern: 'core', unit: 'reps', implements: ['bodyweight'], spellings: [], skill: 'low', impact: 'low', easy: true, occasional: false, overhead: false,
  extra: [], warmUp: [], easier: [], harder: [], ...p,
});
const add = (p: Partial<MovementInput>) => { const f = movementFrom(form(p)); setCatalog([...BUILT_IN_FAMILIES, f]); return f; };
const change = (id: string, p: Partial<MovementInput>, used: string[] = [], isUsed = false) => {
  const b = FAMILY_BY_ID[id]!, x = b.facts!;
  return movementFrom({ ...form({ name: b.baseName ?? b.name, modality: b.modality, pattern: b.pattern, unit: b.unit, implements: b.implements, skill: x.skill, impact: x.impact, secPerRep: x.secPerRep, secPerMeter: x.secPerMeter,
    secPerCalorie: x.secPerCalorie, easy: !!x.easy, occasional: !!x.occasional, overhead: !!x.overhead, dumbbells: x.dumbbells, extra: (x.needs ?? []).filter((n) => !n.when && EXTRA_EQUIPMENT.includes(n.equipment)).map((n) => n.equipment), warmUp: (x.warmUp ?? []).map((w) => w.text),
    easier: x.easier, harder: x.harder }), ...p }, b, used, isUsed);
};
afterEach(() => setCatalog(BUILT_IN_FAMILIES));

describe('adding a movement', () => {
  it('its name and spellings are read, singular or plural, with a space or a hyphen', () => {
    add({ spellings: ['quadruped reach'] });
    for (const t of ['10 Bird Dogs', 'bird-dog', '12 quadruped reaches', '10 bird dogs per side']) expect(resolve(t), t).toMatchObject({ key: 'bird-dog', name: 'Bird Dog' });
  });
  it('wins over a movement whose word it contains, and leaves that one alone', () => {
    expect(resolve('20 plank jacks').key).toBe('plank');
    add({ name: 'Plank Jack' });
    expect(resolve('20 plank jacks')).toMatchObject({ key: 'plank-jack' });
    expect(resolve('20 plank jacks').review).toBeUndefined();
    expect(resolve('30-sec plank').key).toBe('plank');
    expect(resolve('plank jacks and push-ups').review).toBe('complex');
    expect(resolveSequence('10 burpees').map((r) => r.key)).toEqual(['burpee']);
  });
  it('DB and dumbbell are the same word, and one arm is a version of it', () => {
    add({ name: 'Dumbbell Halo', modality: 'W', implements: ['dumbbell'] });
    expect(resolve('10 DB halos').key).toBe('dumbbell-halo');
    expect(resolve('10 single-arm dumbbell halos').key).toBe('dumbbell-halo|count=single');
  });
  it('its home version is used', () => {
    add({ name: 'Ring Fly', implements: ['rings'], homeKey: 'push-up', homeTimes: 2 });
    const w: Workout = { id: 'w', structure: { kind: 'for-time' }, movements: [{ movement: { family: 'ring-fly' }, reps: 10 }], scoreType: 'time' };
    expect(toMinimal(w)!.workout.movements[0]).toMatchObject({ movement: { family: 'push-up' }, reps: 20 });
  });
  it('says what is wrong', () => {
    expect(() => movementFrom(form({ name: ' ' }))).toThrow(/name/);
    expect(() => movementFrom(form({ name: 'burpee' }))).toThrow(/already/);
    expect(() => movementFrom(form({ name: 'Broad-jumps' }))).toThrow(/already a movement called Broad Jump/);
    expect(() => movementFrom(form({ pattern: '' }))).toThrow(/kind of movement/);
    expect(() => movementFrom(form({ secPerRep: -1 }))).toThrow(/between/);
    expect(() => movementFrom(form({ homeKey: 'nothing' }))).toThrow(/home version/);
  });
});

describe('changing a movement', () => {
  it('saving a built-in movement without changes changes nothing', () => {
    for (const f of BUILT_IN_FAMILIES) expect(change(f.id, {}), f.id).toEqual(f);
    // The form shows the home version's movement, not that it is held for 20 seconds; sent back as it was, that stays.
    expect(change('l-sit', { homeKey: 'hollow|variant=hollow', homeTimes: null }).facts!.home).toEqual(FAMILY_BY_ID['l-sit']!.facts!.home);
  });
  it('a new name keeps the key, and Ring Dip stays apart from Bar Dip', () => {
    const dip = change('dip', { name: 'Dip on Rings' });
    setCatalog(BUILT_IN_FAMILIES.map((f) => (f.id === 'dip' ? dip : f)));
    expect(resolve('10 dips')).toMatchObject({ key: 'dip', name: 'Dip on Rings' });
    expect(resolve('10 bar dips').name).toBe('Bar Dip');
  });
  it('equipment that workouts rely on stays', () => {
    expect(() => change('thruster', { implements: ['dumbbell', 'barbell', 'kettlebell'] }, [], true)).toThrow(/usual equipment/);
    expect(() => change('thruster', { implements: ['barbell'] }, ['dumbbell'], true)).toThrow(/dumbbell has to stay/);
    expect(() => change('carry', { name: 'Walk' })).toThrow(/can't be renamed/);
  });
});
