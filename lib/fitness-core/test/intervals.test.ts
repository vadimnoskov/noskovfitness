import { describe, it, expect } from 'vitest';
import { parsePublishedRow, estimateMinutes, deriveTags, workoutTitle, movementLine, amountsMissing, scoreText } from '../src/index';

const row = (wodRaw: string) => parsePublishedRow({ title: '', url: '', cleanID: '20250819', wodRaw });
const ECHO = `On a 25-minute clock, complete 5 rounds of:
Echo bike for 50 seconds, rest 10 seconds
Echo bike for 40 seconds, rest 20 seconds
Echo bike for 30 seconds, rest 30 seconds
Echo bike for 20 seconds, rest 40 seconds
Echo bike for 10 seconds, rest 50 seconds

Post total distance biked to comments.`;

describe('timed intervals ("X for N seconds, rest M seconds")', () => {
  it('reads a descending bike piece as a 25-minute every-minute clock scored by distance', () => {
    const p = row(ECHO);
    const w = p.workout!;
    expect(p.flags).toEqual([]);
    expect(w.structure).toEqual({ kind: 'emom', minutes: 25 });
    expect(w.scoreType).toBe('distance');
    expect(w.movements.map((m) => [m.movement.family, m.seconds])).toEqual([['bike', 50], ['bike', 40], ['bike', 30], ['bike', 20], ['bike', 10]]);
    expect(movementLine(w.movements[0]!)).toBe('Air Bike 50 s, rest 10 s');
    expect(amountsMissing(w)).toEqual([]);
    expect(estimateMinutes(w)).toBe(25);
    expect(deriveTags(w).timeDomain).toBe('endurance');
    expect(workoutTitle(w)).toBe('EMOM 25 min: Air Bike');
  });

  it('a 30-second period becomes every 30 s, and a non-machine piece is scored by reps', () => {
    const w = row('10 rounds of:\nBurpees for 20 seconds, rest 10 seconds\nAir squats for 20 seconds, rest 10 seconds').workout!;
    expect(w.structure).toEqual({ kind: 'emom', minutes: 10, everySec: 30 });
    expect(w.scoreType).toBe('reps');
  });

  it('uneven periods stay as they were (not guessed)', () => {
    const w = row('5 rounds for time of:\nRow for 60 seconds, rest 30 seconds\nRow for 30 seconds, rest 30 seconds').workout!;
    expect(w.structure.kind).not.toBe('emom');
  });

  it('shows long distances in km and miles', () => {
    expect(scoreText({ score: { distanceM: 8047 }, completed: true })).toBe('8.05 km (5 mi)');
  });
});

describe('interval ladders with loads and notes', () => {
  it('reads a power clean ladder for reps with its loads', () => {
    const w = row('3 rounds for max reps:\nPower clean for 30 seconds, rest 30 seconds\nPower clean for 25 seconds, rest 35 seconds\nPower clean for 20 seconds, rest 40 seconds\nThere is no rest between rounds.\nMen: 155 lb.\nWomen: 105 lb.').workout!;
    expect(w.structure).toEqual({ kind: 'emom', minutes: 9 });
    expect(w.scoreType).toBe('reps');
    expect(w.movements[0]!.load?.male).toBe(155);
  });
});

describe('stimulus for timed intervals', () => {
  it('paces by effort length instead of "steady, no long stops"', async () => {
    const { stimulusFor } = await import('../src/index');
    const w = row(ECHO).workout!;
    const s = stimulusFor(w, deriveTags(w));
    expect(s.intent).toMatch(/^Intervals: hard efforts of 10–50 s, resting the rest of each 60-second period/);
    expect(s.intent).toMatch(/push the pace as the efforts get shorter/);
  });
});
