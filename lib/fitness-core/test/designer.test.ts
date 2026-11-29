import { describe, it, expect } from 'vitest';
import { templateStats, designDrafts, type Workout, type EquipmentProfile } from '../src';

// A small synthetic library of couplets and triplets.
const ft = (a: Workout['movements'][number], b: Workout['movements'][number]): Workout => ({ id: '', structure: { kind: 'for-time', rounds: 5 }, scoreType: 'time', movements: [a, b] });
const am = (a: Workout['movements'][number], b: Workout['movements'][number], c: Workout['movements'][number]): Workout => ({ id: '', structure: { kind: 'amrap', minutes: 20 }, scoreType: 'rounds-reps', movements: [a, b, c] });
const thr = { movement: { family: 'thruster' }, reps: 15, load: { unit: 'lb' as const, male: 95, female: 65 } };
const pull = { movement: { family: 'pull-up' }, reps: 10 };
const run = { movement: { family: 'run' }, distanceM: 400 };
const dl = { movement: { family: 'deadlift' }, reps: 10, load: { unit: 'lb' as const, male: 225, female: 155 } };
const box = { movement: { family: 'box-jump' }, reps: 15 };
const pu = { movement: { family: 'push-up' }, reps: 20 };
const lib = [ft(thr, pull), ft(thr, pull), ft(thr, run), ft(dl, box), ft(dl, box), ft(dl, pull), ft({ ...thr, reps: 21 }, pu), ft(run, pu), ft(run, pu),
  am(run, pu, box), am(run, pu, box), am(pull, pu, box), am(run, pull, box)];

const garage: EquipmentProfile = { id: 'g', name: 'Garage', items: [
  { implement: 'barbell', quantity: 1 }, { implement: 'plate', quantity: 10 }, { implement: 'bar', quantity: 1 }, { implement: 'box', quantity: 1 },
  { implement: 'none', quantity: 1 }, { implement: 'rower', quantity: 1 }, { implement: 'dumbbell', quantity: 2, loads: [{ value: 35, unit: 'lb', qty: 2 }] }] };
const stats = templateStats(lib);
const base = { date: '2030-03-04', stats, profile: garage, groupSize: 1, track: 'full' as const, recentFamilies: new Set<string>() };

describe('workout designer', () => {
  it('takes each movement\'s most common prescription from the library', () => {
    const t = stats.couplet.find((u) => u.family === 'thruster')!;
    expect(t.m.reps).toBe(15);
    expect(t.m.load).toEqual({ unit: 'lb', male: 95, female: 65 });
    expect(stats.couplet.find((u) => u.family === 'box-jump')).toBeUndefined(); // only 2 couplets: under the minimum of 3
  });

  it('drafts a couplet, a triplet, intervals and a dumbbell Tabata, each with why and cards', () => {
    const d = designDrafts(base);
    expect(d.map((x) => x.template)).toEqual(['couplet', 'triplet', 'intervals', 'db-tabata']);
    const c = d[0]!;
    expect(c.workout.structure).toEqual({ kind: 'for-time', rounds: 5 });
    expect(c.workout.movements).toHaveLength(2);
    expect(new Set(c.workout.movements.map((m) => m.movement.family)).size).toBe(2);
    expect(c.cards).toContain('week-couplet');
    expect(d[2]!.workout.structure.kind).toBe('emom');
    expect(d[3]!.workout.movements).toHaveLength(4);
    // The same day always gives the same drafts.
    expect(designDrafts(base).map((x) => x.title)).toEqual(d.map((x) => x.title));
  });

  it('leaves out movements done close to the day and what the location lacks', () => {
    const d = designDrafts({ ...base, recentFamilies: new Set(['thruster', 'deadlift']) });
    expect(d.find((x) => x.template === 'couplet')?.workout.movements.some((m) => ['thruster', 'deadlift'].includes(m.movement.family)) ?? false).toBe(false);
    const bare: EquipmentProfile = { id: 'b', name: 'Bare', items: [] };
    expect(designDrafts({ ...base, profile: bare }).map((x) => x.template)).not.toContain('db-tabata');
  });

  it('on the dumbbell track uses dumbbell versions', () => {
    const d = designDrafts({ ...base, track: 'dumbbell' });
    for (const x of d) for (const m of x.workout.movements) expect(m.movement.implement === 'barbell').toBe(false);
  });
});
