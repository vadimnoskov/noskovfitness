import { describe, it, expect } from 'vitest';
import { skillRows, SKILLS, type Workout, type EquipmentProfile, type SkillInput } from '../src';

const W = (name: string, movements: Workout['movements']): [string, Workout] => [name, { id: name, name, structure: { kind: 'for-time' }, scoreType: 'time', movements }];
const workouts = new Map<string, Workout>([
  W('Row 2 km TT', [{ movement: { family: 'row' }, distanceM: 2000 }]),
  W('Run 1 mi TT', [{ movement: { family: 'run' }, distanceM: 1609 }]),
  W('Cindy', [{ movement: { family: 'pull-up' }, reps: 5 }, { movement: { family: 'push-up' }, reps: 10 }, { movement: { family: 'air-squat' }, reps: 15 }]),
  W('Tabata Squat', [{ movement: { family: 'air-squat' } }]),
  W('Back Squat : 5 Rep Max', [{ movement: { family: 'back-squat' } }]),
  W('Deadlift : 1 Rep Max', [{ movement: { family: 'deadlift' } }]),
  W('Shoulder Press : 1 Rep Max', [{ movement: { family: 'press' } }]),
  W('Strict Pull-ups : Max Set', [{ movement: { family: 'pull-up' } }]),
  W('Power Clean : 1 Rep Max', [{ movement: { family: 'clean' } }]),
  W('Broad Jump : Max Distance', [{ movement: { family: 'broad-jump' } }]),
  W('Row 500 m TT', [{ movement: { family: 'row' }, distanceM: 500 }]),
  W('Run 400 m TT', [{ movement: { family: 'run' }, distanceM: 400 }]),
]);
const home: EquipmentProfile = { id: 'h', name: 'Home', items: [{ implement: 'none', quantity: 1 }, { implement: 'dumbbell', quantity: 2 }] };
const base: SkillInput = { today: '2030-06-30', profile: home, workouts, last: new Map(), rxFamilies: new Set(), points: [], ratings: {} };
const row = (rows: ReturnType<typeof skillRows>, k: string) => rows.find((r) => r.key === k)!;

describe('ten skills', () => {
  it('lists all ten, the practice ones rated', () => {
    expect(SKILLS.map((s) => s.key)).toHaveLength(10);
    expect(SKILLS.filter((s) => s.rated).map((s) => s.key)).toEqual(['flexibility', 'coordination', 'agility', 'balance', 'accuracy']);
  });

  it('takes the next test when the location lacks the equipment or the person the movement', () => {
    const r = skillRows(base);
    expect(row(r, 'endurance').lines[0]!.test).toBe('Run 1 mi TT'); // no rower at home
    expect(row(r, 'endurance').lines[0]!.why).toMatch(/Row 2 km TT: not possible at Home/);
    expect(row(r, 'stamina').lines[0]!.test).toBe('Tabata Squat'); // no bar, no pull-ups yet
    expect(row(r, 'power').lines[0]!.test).toBe('Broad Jump : Max Distance'); // no barbell
    expect(row(r, 'strength').lines.map((l) => l.line)).toEqual(['Squat', 'Hinge', 'Press', 'Pull']);
    expect(row(r, 'strength').lines[3]!.test).toBeUndefined(); // no bar: no pull test, and it says so
  });

  it('a gym with a rower and someone who does pull-ups get the first choices, due quarterly', () => {
    const gym: EquipmentProfile = { id: 'g', name: 'Gym', items: [{ implement: 'rower', quantity: 1 }, { implement: 'bar', quantity: 1 }, { implement: 'barbell', quantity: 1 }, { implement: 'none', quantity: 1 }] };
    const last = new Map([['Row 2 km TT', { date: '2030-05-01', text: '7:40' }]]);
    const r = skillRows({ ...base, profile: gym, rxFamilies: new Set(['pull-up', 'push-up']), last });
    expect(row(r, 'endurance').lines[0]).toMatchObject({ test: 'Row 2 km TT', due: false, dueOn: '2030-07-31' });
    expect(row(r, 'stamina').lines[0]!.test).toBe('Cindy');
    expect(row(r, 'power').lines[0]!.test).toBe('Power Clean : 1 Rep Max');
  });

  it('reads the curve as a share of the person\'s own best, per band', () => {
    const points = [{ minutes: 1.5, power: 400, date: '2028-01-01', id: 'a' }, { minutes: 1.2, power: 300, date: '2030-03-01', id: 'b' }, { minutes: 25, power: 120, date: '2030-04-01', id: 'c' }];
    const r = skillRows({ ...base, points });
    expect(row(r, 'speed').reading).toEqual({ recent: 300, best: 400, pct: 75, band: [1, 2] });
    expect(row(r, 'endurance').reading!.pct).toBe(100);
    expect(row(r, 'stamina').reading).toBeUndefined();
  });

  it('keeps the coach\'s ratings and the movement check for flexibility', () => {
    const r = skillRows({ ...base, ratings: { balance: { rating: 3, date: '2030-06-01', note: 'single-leg hold 30 s' } }, screen: { mark: 'needs-work', date: '2030-05-01' } });
    expect(row(r, 'balance').rating).toEqual({ rating: 3, date: '2030-06-01', note: 'single-leg hold 30 s' });
    expect(row(r, 'flexibility').evidence).toMatch(/overhead squat: needs work/);
  });
});
