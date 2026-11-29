import { describe, it, expect } from 'vitest';
import { learnLoads, loadFactorFor, personalize, type Workout, type LearnResult } from '../src';

const thrusters = (female: number, male = 95, femaleRx = 65): Workout => ({ id: 'w', name: 'Fran-like', structure: { kind: 'for-time', scheme: [21, 15, 9] }, scoreType: 'time',
  movements: [{ movement: { family: 'thruster', implement: 'barbell' }, load: { unit: 'lb', male, female } }, { movement: { family: 'pull-up' } }] });
const swings = (female: number): Workout => ({ id: 's', structure: { kind: 'amrap', minutes: 10 }, scoreType: 'rounds-reps',
  movements: [{ movement: { family: 'kb-swing', implement: 'kettlebell' }, reps: 20, load: { unit: 'lb', male: 53, female } }] });
const res = (date: string, performed: Workout, standard?: Workout, timeDomain = 'short'): LearnResult => ({ date, performed, ...(standard ? { standard } : {}), timeDomain });

describe('learning weights from results', () => {
  const std = thrusters(65);
  const results = [res('2030-05-01', thrusters(45), std), res('2030-05-20', thrusters(55), std), res('2030-06-10', thrusters(50), std)];

  it('learns the median share of Rx per movement and implement, after 3 results', () => {
    const l = learnLoads(results, 'female', '2030-06-30');
    expect(l.byFamily.thruster!.factor).toBeCloseTo(0.75); // 50/65 = 0.77 → 0.75
    expect(l.byFamily.thruster!.n).toBe(3);
    expect(l.byKind.barbell!.factor).toBeCloseTo(0.75);
    expect(learnLoads(results.slice(0, 2), 'female', '2030-06-30').byFamily.thruster).toBeUndefined();
  });

  it('ignores heavy days, max lifts, old results and typos', () => {
    const heavy = [1, 2, 3].map((d) => res(`2030-06-0${d}`, thrusters(30), std, 'heavy'));
    expect(learnLoads(heavy, 'female', '2030-06-30').byFamily.thruster).toBeUndefined();
    const old = results.map((r) => ({ ...r, date: r.date.replace('2030', '2029') }));
    expect(learnLoads(old, 'female', '2030-06-30').byFamily.thruster).toBeUndefined();
    const typo = [...results, res('2030-06-20', thrusters(650), std)];
    expect(learnLoads(typo, 'female', '2030-06-30').byFamily.thruster!.n).toBe(3);
  });

  it('the coach setting wins; a movement without its own results uses the implement', () => {
    const l = learnLoads(results, 'female', '2030-06-30');
    expect(loadFactorFor('thruster', 'barbell', { barbell: 0.9 }, l)).toMatchObject({ factor: 0.9, source: 'coach' });
    expect(loadFactorFor('front-squat', 'barbell', null, l)).toMatchObject({ factor: 0.75, source: 'learned' });
    expect(loadFactorFor('kb-swing', 'kettlebell', null, l)).toMatchObject({ factor: 1, source: 'standard' });
  });

  it("a person's version uses the learned weight and says why", () => {
    const l = learnLoads(results, 'female', '2030-06-30');
    const v = personalize(thrusters(65), { id: 'a', sex: 'female', learned: l });
    expect(v.workout.movements[0]!.load!.female).toBe(50); // 65 × 0.75 = 48.75 → nearest 5 lb
    expect(v.changes[0]!.why).toMatch(/what you used lately: 75% of Rx on 3 recent barbell thruster results/);
    // Rx results keep the person at Rx.
    const rx = learnLoads([1, 2, 3].map((d) => res(`2030-06-0${d}`, swings(35), swings(35))), 'female', '2030-06-30');
    expect(rx.byFamily['kb-swing']!.factor).toBe(1);
  });
});
