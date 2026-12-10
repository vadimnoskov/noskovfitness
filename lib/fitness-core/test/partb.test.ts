import { describe, expect, it } from 'vitest';
import { parseBtwbRow, deriveTags, plan, isShortTest, writtenPractice, DEFAULT_POLICY, toPastDay, type Candidate, type PlanInput } from '../src/index';

const mk = (id: string, name: string, desc: string, result: string): Candidate => {
  const p = parseBtwbRow({ Date: '2025-01-01', Workout: name, Description: desc, 'Formatted Result': result, Result: '0', Performed: 'prescribed', Notes: '' }, 'male');
  const timeSec = p.result.score.timeSec;
  return { id, workout: p.workout, tags: deriveTags(p.workout, { resultSec: timeSec }), minutes: timeSec ? timeSec / 60 : undefined, benchmark: null };
};
const strictMax: Candidate = (() => {
  const c = mk('strict', 'Strict Pull-ups: Max Set', '1 Strict Pull-ups', '15 reps');
  const workout = { ...c.workout, structure: { kind: 'max' as const, what: 'reps' as const } };
  // A coach repeat that is due makes it today's pick.
  return { ...c, workout, tags: deriveTags(workout), minutes: undefined, repeat: { everyDays: 7 } };
})();
const C = [
  strictMax,
  mk('helen', 'Helen', '3 rounds of:\nRun, 400 m\n21 Kettlebell Swings, 24 kg\n12 Pull-ups', '11 mins'),
  mk('karen', 'Karen', '150 Wall Balls 20 lbs', '8 mins'),
  mk('bs', 'Back Squat : 5-5-5-5-5', 'Sets\n5 Back Squats', '1000 lbs | 200 lbs'),
  mk('du', '100 Double-unders', '100 Double Unders', '1 mins 30 secs'),
  mk('run5k', 'Run 5 km TT', '5000 m Runs', '24 mins'),
];
const gym = { id: 'gym', name: 'Gym', items: [
  { implement: 'barbell', quantity: 2, loads: [{ value: 45, unit: 'lb' as const, qty: 1 }] }, { implement: 'plate', quantity: 20, loads: [{ value: 45, unit: 'lb' as const, qty: 8 }] },
  { implement: 'rack', quantity: 1 }, { implement: 'bar', quantity: 2 }, { implement: 'kettlebell', quantity: 4, loads: [{ value: 24, unit: 'kg' as const, qty: 2 }] },
  { implement: 'jump-rope', quantity: 4 }, { implement: 'medball', quantity: 4, loads: [{ value: 20, unit: 'lb' as const, qty: 2 }] }, { implement: 'wall', quantity: 1 }, { implement: 'none', quantity: 9 },
] };
const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  dates: ['2026-12-16'], history: [], candidates: C, policy: DEFAULT_POLICY, equipmentFor: () => gym,
  lastWorkoutDate: new Map(), lastMovementDate: new Map(), outline: new Map(), ...over,
});

describe('short tests get a part B', () => {
  it('knows a short test: one movement, a max set or a few minutes', () => {
    expect(isShortTest(strictMax)).toBe(true);
    expect(isShortTest(C.find((c) => c.id === 'du')!)).toBe(true);
    for (const id of ['helen', 'karen', 'bs', 'run5k']) expect(isShortTest(C.find((c) => c.id === id)!)).toBe(false);
  });
  it('adds a heavy lift when the week has no heavy day yet', () => {
    const [p] = plan(input());
    expect(p!.candidateId).toBe('strict');
    expect(p!.partB?.candidateId).toBe('bs');
  });
  it('adds a 5–20 minute workout when the week already has its heavy day', () => {
    const bs = C.find((c) => c.id === 'bs')!;
    const [p] = plan(input({ history: [toPastDay('2026-12-14', [bs])], lastWorkoutDate: new Map([['bs', '2026-12-14']]) }));
    expect(p!.candidateId).toBe('strict');
    const b = C.find((c) => c.id === p!.partB?.candidateId)!;
    expect(['helen', 'karen']).toContain(b.id);
    expect(isShortTest(b)).toBe(false);
  });
  it('leaves a normal day alone', () => {
    const [p] = plan(input({ candidates: C.filter((c) => c.id !== 'strict' && c.id !== 'du') }));
    expect(p!.partB).toBeUndefined();
  });
});

describe('written practice', () => {
  it('a published day with its own timed practice is not a short test', () => {
    expect(writtenPractice('Practice backward roll to support on rings for 20 minutes.\nThen,\nRow 750 m for time')).toBe(true);
    expect(writtenPractice('Row 750 m for time')).toBe(false);
    const row = mk('row', 'Row 750 m', '750 m Rows', '2 mins 40 secs');
    expect(isShortTest(row)).toBe(true);
    expect(isShortTest({ ...row, practice: true })).toBe(false);
  });
});
