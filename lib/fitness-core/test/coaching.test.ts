import { describe, expect, it } from 'vitest';
import { parseBtwbRow, coachingNotes, compareResult, prescribedReps, capFromText } from '../src/index';

const row = (Workout: string, Description: string, fr: string) => parseBtwbRow({ Date: '2025-01-01', Workout, Description, 'Formatted Result': fr, Result: '0', Performed: 'prescribed', Notes: '' }, 'male').workout;
const fran = row('Fran', '21 Thrusters 95 lbs\n21 Pull-ups\n15 Thrusters 95 lbs\n15 Pull-ups\n9 Thrusters 95 lbs\n9 Pull-ups', '5 mins');
const w241 = row('24.1', '21 Dumbbell Snatches, 50 lbs\n21 Lateral Burpee Over Dumbbells\n15 Dumbbell Snatches, 50 lbs\n15 Lateral Burpee Over Dumbbells\n9 Dumbbell Snatches, 50 lbs\n9 Lateral Burpee Over Dumbbells\nTime cap: 15 mins', '14 mins');

describe('time caps', () => {
  it('reads the cap from the workout text and counts total reps', () => {
    expect(capFromText('Time cap: 15 mins')).toBe(15);
    expect(capFromText('For Time (15 Min Cap):')).toBe(15);
    expect(w241.structure).toMatchObject({ kind: 'for-time', capMin: 15 });
    expect(prescribedReps(w241)).toBe(90);
  });
});

describe('coaching notes', () => {
  it('uses last and best results to set a target with checkpoints', () => {
    const notes = coachingNotes(fran, [{ date: '2025-07-13', score: { timeSec: 304 }, rx: true, completed: true }, { date: '2021-12-17', score: { timeSec: 240 }, rx: true, completed: true }]);
    expect(notes[0]).toContain('Last time (2025-07-13): 5:04');
    expect(notes[0]).toContain('Best: 4:00 (2021-12-17)');
    // The 2021 best is too old to set today's target: a step up from recent form (5:04) instead (at least 5 s, on a :05 mark).
    expect(notes.join(' ')).toMatch(/Target: under 4:55/);
    expect(notes.join(' ')).toMatch(/checkpoints for 3 rounds: 2:18 · 3:56 · 4:55/);
  });
  it('targets recent form, not an old best, and gives the rowing split (coach, 2026-12-14)', () => {
    const row2k = { id: 'row2k', name: 'Row 2 km TT', structure: { kind: 'for-time' }, movements: [{ movement: { family: 'row', implement: 'rower' }, distanceM: 2000 }], scoreType: 'time' } as unknown as Parameters<typeof coachingNotes>[0];
    const r = (date: string, timeSec: number) => ({ date, score: { timeSec }, rx: true, completed: true });
    const notes = coachingNotes(row2k, [r('2025-11-14', 455), r('2025-02-24', 485), r('2024-10-24', 447), r('2023-02-08', 447), r('2011-02-20', 430)], '2026-12-14');
    const all = notes.join(' ');
    expect(notes[0]).toContain('Last time (2025-11-14): 7:35.');
    expect(notes[0]).toContain('Best: 7:10 (2011-02-20)');
    // Only the last two years count for the target: 7:35 and 8:05 (2024-10-24 is just over two years back).
    expect(all).toMatch(/Target: under 7:30, a step up from your recent form \(7:35, 8:05\)/);
    expect(all).toMatch(/That's 1:52 per 500 m or faster/);
    // A better time within two years is named as the recent best.
    const n2 = coachingNotes(row2k, [r('2025-11-14', 455), r('2025-06-01', 447), r('2011-02-20', 430)], '2026-12-14');
    expect(n2[0]).toContain('Best in the last 2 years: 7:27 (2025-06-01). All-time best: 7:10 (2011-02-20).');
    expect(all).toMatch(/That's 1:52 per 500 m or faster/);
  });
  it('gives warm-up and working sets for strength from the last top set', () => {
    const bs = row('Back Squat : 5-5-5-5-5', 'Sets\n5 Back Squats', '1000 lbs');
    const notes = coachingNotes(bs, [{ date: '2026-01-22', score: { loads: [135, 155, 165, 185, 205] }, rx: true, completed: true }]);
    expect(notes.join(' ')).toMatch(/Warm-up: empty bar ×10, 80 ×5, 125 ×3, 155 ×2/);
    expect(notes.join(' ')).toMatch(/Working sets: 185 · .* · 210/);
  });
  it('says something useful the first time', () => {
    expect(coachingNotes(w241, [])[0]).toMatch(/First time/);
  });
});

describe('comparison after logging', () => {
  it('compares with last and best and spots a new best', () => {
    const prev = [{ date: '2025-07-13', score: { timeSec: 304 }, rx: true, completed: true }, { date: '2021-12-17', score: { timeSec: 240 }, rx: true, completed: true }];
    expect(compareResult('time', { date: 'now', score: { timeSec: 289 }, rx: true, completed: true }, prev)).toEqual({ vsLast: '0:15 faster', vsBest: '0:49 slower', isBest: false, count: 2 });
    expect(compareResult('time', { date: 'now', score: { reps: 150 }, rx: true, completed: false }, prev).vsLast).toBe('capped this time (finished before)');
    const capped = [{ date: 'd', score: { reps: 140 }, rx: true, completed: false }];
    expect(compareResult('time', { date: 'now', score: { reps: 150 }, rx: true, completed: false }, capped).vsLast).toBe('10 more reps at the cap');
    expect(compareResult('time', { date: 'now', score: { timeSec: 230 }, rx: true, completed: true }, prev).isBest).toBe(true);
    expect(compareResult('time', { date: 'now', score: { reps: 80 }, rx: true, completed: false }, prev).isBest).toBe(false);
  });
});
