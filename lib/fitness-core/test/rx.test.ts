import { describe, it, expect } from 'vitest';
import { individualRx, scaleVolume, rampFactor, paceFactor, estimateMinutes, niceReps } from '../src';
import type { Workout } from '../src/model/types';

const tags = (td: 'short' | 'medium' | 'long' | 'endurance' | 'heavy') => ({ modalityPattern: ['G' as const], movementCount: 2, load: 'bodyweight' as const, volume: 'medium' as const, timeDomain: td, priority: 'task' as const, pathway: 'glycolytic' as const });
const rounds = (n: number): Workout => ({ id: 'r', structure: { kind: 'for-time', rounds: n }, scoreType: 'time', movements: [{ movement: { family: 'pull-up' }, reps: 10 }, { movement: { family: 'push-up' }, reps: 20 }, { movement: { family: 'air-squat' }, reps: 30 }] });

describe('Individual Rx', () => {
  it('ramps volume by conditioning level: 60% + 40% × level', () => {
    expect(rampFactor(0.75)).toBeCloseTo(0.9);
    expect(rampFactor(0.5)).toBeCloseTo(0.8);
    expect(rampFactor(1)).toBe(1);
    expect(rampFactor(null)).toBe(1);
    const rx = individualRx(rounds(5), tags('long'), 1, 0.5);
    expect(rx.workout.structure).toMatchObject({ rounds: 4 });
    expect(rx.changes[0]!.kind).toBe('ramp');
  });
  it('scales volume when the predicted time is outside the window, and says why', () => {
    const w = rounds(10);
    const est = estimateMinutes(w)!;
    const rx = individualRx(w, tags('medium'), 1, null);
    expect(est).toBeGreaterThan(13);
    expect(rx.changes.some((c) => c.kind === 'volume' && /window is 4–12/.test(c.text))).toBe(true);
    expect(rx.predicted!.after).toBeLessThan(rx.predicted!.before);
  });
  it('takes the larger of window and ramp reductions, not both', () => {
    const rx = individualRx(rounds(10), tags('medium'), 1, 0.9);
    expect(rx.changes.filter((c) => c.kind === 'ramp')).toHaveLength(0);
  });
  it('leaves heavy days alone and scales schemes', () => {
    expect(individualRx({ ...rounds(1), structure: { kind: 'sets', scheme: [3, 3, 3] } }, tags('heavy'), 1, 0.25).changes).toEqual([]);
    const v = scaleVolume({ ...rounds(1), structure: { kind: 'for-time', scheme: [21, 15, 9] }, movements: [{ movement: { family: 'thruster' } }] }, 0.8)!;
    expect(v.text).toBe('21-15-9 → 15-10-9');
  });
  it('measures pace from finished for-time results', () => {
    const w = rounds(3), est = estimateMinutes(w)!;
    const res = Array.from({ length: 6 }, () => ({ performed: w, score: { timeSec: est * 60 * 1.3 }, completed: true }));
    expect(paceFactor(res).factor).toBeCloseTo(1.3, 1);
    expect(paceFactor(res.slice(0, 3)).factor).toBe(1);
  });
});

describe('Individual Rx rounding', () => {
  it('does not trim for small ramps, and rounds bigger rep counts to fives', () => {
    const w: Workout = { id: 'j', structure: { kind: 'for-time' }, scoreType: 'time', movements: [{ movement: { family: 'air-squat' }, reps: 50 }, { movement: { family: 'push-up' }, reps: 20 }] };
    const tg = { modalityPattern: ['G' as const], movementCount: 2, load: 'bodyweight' as const, volume: 'medium' as const, timeDomain: 'long' as const, priority: 'task' as const, pathway: 'oxidative' as const };
    expect(individualRx(w, tg, 1, 0.88).changes).toEqual([]);
    const rx = individualRx(w, tg, 1, 0.5);
    expect(rx.workout.movements.map((m) => m.reps)).toEqual([40, 15]);
  });
});

describe('Individual Rx: load step only when it helps', () => {
  it('keeps the Rx weights when lighter loads would barely change the time', () => {
    const w: Workout = { id: 'c', structure: { kind: 'for-time', rounds: 6 }, scoreType: 'time', movements: [
      { movement: { family: 'push-press', implement: 'barbell' }, reps: 12, load: { male: 135, unit: 'lb' } }, { movement: { family: 'box-jump' }, reps: 12 }, { movement: { family: 'run' }, distanceM: 800 }] };
    const tg = { modalityPattern: ['W' as const, 'G' as const, 'M' as const], movementCount: 3, load: 'medium' as const, volume: 'medium' as const, timeDomain: 'long' as const, priority: 'task' as const, pathway: 'oxidative' as const };
    const rx = individualRx(w, tg, 1, null);
    expect(rx.changes.some((c) => c.kind === 'load')).toBe(false);
    expect(rx.changes.some((c) => c.kind === 'volume')).toBe(true);
  });
});

describe('Individual Rx: rounds only when close to the cut needed', () => {
  const w5: Workout = { id: 'c5', structure: { kind: 'for-time', rounds: 5 }, scoreType: 'time', movements: [
    { movement: { family: 'carry' }, distanceM: 400 }, { movement: { family: 'push-press', implement: 'barbell' }, reps: 12, load: { male: 135, unit: 'lb' } }, { movement: { family: 'box-jump' }, reps: 12 }] };
  it('trims reps and distance for a small cut', () => {
    const v = scaleVolume(w5, 0.89)!;
    expect(v.workout.structure).toMatchObject({ rounds: 5 });
    // 400 m × 0.89 rounds back to 400 m; 12 reps → 10 (coach, 2026-12-09: whole fives, no 12 → 11).
    expect(v.text).not.toMatch(/Carry/);
    expect(v.text).toMatch(/12 → 10/);
    expect(v.workout.movements[1]!.load).toEqual({ male: 135, unit: 'lb' });
  });
  it('keeps near-identical counts as written (10 swings stay 10, 15 sit-ups stay 15)', () => {
    const w: Workout = { id: 'k', structure: { kind: 'for-time', rounds: 2 }, scoreType: 'time', movements: [
      { movement: { family: 'kb-swing' }, reps: 10 }, { movement: { family: 'sit-up' }, reps: 15 }] };
    expect(scaleVolume(w, 0.93)).toBeUndefined();
    expect(scaleVolume(w, 0.7)!.text).toMatch(/15 → 10/);
    expect(niceReps(21, 18.9)).toBe(21);
    expect(niceReps(8, 5)).toBe(4);
  });
  it('drops whole rounds when that matches the cut', () => {
    expect(scaleVolume(w5, 0.8)!.text).toBe('5 rounds → 4');
  });
});

describe('teen heavy days', () => {
  const heavy = { modalityPattern: ['W' as const], movementCount: 1, load: 'heavy' as const, volume: 'low' as const, timeDomain: 'heavy' as const, priority: 'task' as const, pathway: 'phosphagen' as const };
  const oneRm: Workout = { id: 'h', name: 'Back Squat : 1 Rep Max', structure: { kind: 'max', what: 'load' }, scoreType: 'load', movements: [{ movement: { family: 'back-squat', implement: 'barbell' } }] };
  it('turns a 1RM into heavy 3s and 2s for under-18s only', () => {
    const t = individualRx(oneRm, heavy, 1, null, 15);
    expect(t.workout.structure).toEqual({ kind: 'sets', scheme: [3, 3, 2, 2, 2] });
    expect(t.changes[0]!.kind).toBe('teen');
    expect(individualRx(oneRm, heavy, 1, null, 45).changes).toEqual([]);
  });
  it('leaves 3RM and 5RM days and sets of 3 alone', () => {
    expect(individualRx({ ...oneRm, name: 'Back Squat : 3 Rep Max' }, heavy, 1, null, 13).changes).toEqual([]);
    expect(individualRx({ ...oneRm, structure: { kind: 'sets', scheme: [3, 3, 3] } }, heavy, 1, null, 13).changes).toEqual([]);
    expect(individualRx({ ...oneRm, name: 'Snatch', structure: { kind: 'sets', scheme: [1, 1, 1, 1] } }, heavy, 1, null, 13).changes[0]!.kind).toBe('teen');
  });
});
