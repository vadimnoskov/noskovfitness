import { describe, expect, it } from 'vitest';
import { BALANCE_FLOOR, GOAL_BANDS, balanceOf, balanceZone, inBand, type BalanceDay, type BalanceWeight } from '../src';

const START = '2027-01-04';
const day = (i: number) => new Date(Date.parse(`${START}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
/** A person who uses 2,000 and eats `eats(i)`, writes down `share` of it, and weighs in on most mornings. */
function person(n: number, eats: (i: number) => number, o: { share?: number; full?: (i: number) => boolean; weighs?: (i: number) => boolean } = {}) {
  const days: BalanceDay[] = [], weights: BalanceWeight[] = [];
  let kg = 70;
  for (let i = 0; i < n; i++) {
    if ((o.weighs ?? ((x) => x % 7 < 5))(i)) weights.push({ date: day(i), kg });
    const e = eats(i) * (o.share ?? 1);
    days.push({ date: day(i), kcal: (o.full ?? ((x) => x % 7 !== 6))(i) ? { low: e * 0.85, high: e * 1.15 } : null });
    kg += (eats(i) - 2000) / 7700;
  }
  return { days, weights };
}
const at = (n: number, p: ReturnType<typeof person>) => balanceOf(p.days, p.weights, day(n - 1), START);

describe('Your balance (decision 0056)', () => {
  it('earns color from the first tick and weigh-in, before there is a line', () => {
    const none = balanceOf([], [], day(0), START), now = balanceOf([], [], day(0), START, { full: true, weighed: true }), four = at(4, person(4, () => 2000));
    expect(none).toMatchObject({ state: 'gathering', strength: 0 });
    expect(now.strength).toBeGreaterThan(0.08); expect(now.points.at(-1)).toMatchObject({ date: day(1), full: true, line: null });
    expect(four).toMatchObject({ state: 'gathering', fullDays: 4, weighIns: 4, latest: null, maintenance: null });
    expect(four.strength).toBeGreaterThan(0.3); expect(four.strength).toBeLessThan(0.55);
  });

  it('has a line and clear colors after 7 full days and 5 weigh-ins, and names no side yet', () => {
    const b = at(8, person(8, () => 1700, { full: () => true, weighs: (i) => i < 5 }));
    expect(b).toMatchObject({ state: 'pattern', sided: false, fullDays: 8, weighIns: 5 });
    expect(b.strength).toBeGreaterThanOrEqual(0.55); expect(b.latest).not.toBeNull(); expect(balanceZone(b.latest!)).toBe('even');
  });

  it('a jump on the scale in the first week moves the line only a little', () => {
    const p = person(9, () => 2000); p.weights.forEach((w, i) => { w.kg += i * 0.25; });
    // Taken at its word, 1.5 kg in a week would be far off the top of the graph.
    expect(at(9, p).latest!).toBeLessThan(0.45); expect(at(9, p).sided).toBe(false);
  });

  it('says "probably" at about three weeks and is sure at six', () => {
    const early = at(22, person(22, () => 1700)), late = at(42, person(42, () => 1700));
    expect(early).toMatchObject({ state: 'early', sided: true }); expect(early.latest!).toBeGreaterThan(late.latest!);
    expect(late.state).toBe('ready'); expect(late.strength).toBeGreaterThan(0.95);
  });

  it('four ticks and three weigh-ins a week are enough to keep it going', () => {
    const p = person(42, () => 1800, { full: (i) => [0, 2, 4, 5].includes(i % 7), weighs: (i) => [1, 3, 6].includes(i % 7) });
    for (let n = 16; n <= 42; n++) expect(['pattern', 'early', 'ready']).toContain(at(n, p).state);
  });

  it('finds someone who eats less, the same, or more than they use', () => {
    const less = at(42, person(42, () => 1700)), even = at(42, person(42, () => 2000)), more = at(42, person(42, () => 2300));
    expect(less.latest).toBeCloseTo(-0.36, 1); expect(balanceZone(less.latest!)).toBe('less'); expect(inBand(less.latest!, 'lose')).toBe('in');
    expect(even.latest).toBeCloseTo(0, 1); expect(balanceZone(even.latest!)).toBe('even');
    expect(more.latest).toBeCloseTo(0.36, 1); expect(balanceZone(more.latest!)).toBe('more'); expect(inBand(more.latest!, 'stay')).toBe('above');
  });

  it('says the same for someone who always writes down a fifth less', () => {
    const honest = at(42, person(42, () => 1700)), short = at(42, person(42, () => 1700, { share: 0.8 }));
    expect(Math.abs(short.latest! - honest.latest!)).toBeLessThan(0.05);
    expect((short.maintenance!.low + short.maintenance!.high) / 2).toBeCloseTo(1660, -2);
  });

  it('a day not called complete is a gap, not a day with less food', () => {
    const p = person(42, () => 2000, { full: (i) => i % 3 !== 0 }), b = at(42, p);
    expect(balanceZone(b.latest!)).toBe('even');
    expect(b.points[39]).toMatchObject({ full: false, day: null });
  });

  it('one party barely moves the line', () => {
    const calm = at(42, person(42, () => 1800)), party = at(42, person(42, (i) => (i === 39 ? 3300 : 1800)));
    expect(party.points[39]!.day).toBe(0.95);
    expect(Math.abs(party.latest! - calm.latest!)).toBeLessThan(0.32);
  });

  it('never draws the line below the floor', () => {
    const b = at(42, person(42, (i) => (i < 28 ? 2000 : 900)));
    expect(b.latest).toBe(BALANCE_FLOOR);
    expect(Math.min(...b.points.map((p) => p.day ?? 0))).toBeGreaterThan(-0.7);
  });

  it('fades slowly when the full days or the weigh-ins stop, and never back to grey', () => {
    const full = (i: number) => i < 42 && i % 7 !== 6, weighs = (i: number) => i < 42 && i % 7 < 5;
    const p = person(70, () => 1800, { full, weighs });
    expect(at(45, p).state).toBe('ready');
    expect(at(50, p).state).toBe('fading'); expect(at(50, p).strength).toBeLessThan(at(45, p).strength);
    expect(at(66, p).strength).toBeGreaterThanOrEqual(0.15);
    // Two more ticks and a weigh-in and it is on its way back: nothing starts over.
    expect(balanceOf(p.days, p.weights, day(49), START, { full: true, weighed: true }).strength).toBeGreaterThanOrEqual(at(50, p).strength);
    expect(at(56, person(56, () => 1800, { weighs })).state).toBe('fading');
  });

  it('needs weigh-ins: food alone never gives a line', () => {
    expect(at(42, person(42, () => 1800, { weighs: () => false })).state).toBe('gathering');
  });

  it('counts only up to the day it is asked for', () => {
    const p = person(43, (i) => (i === 42 ? 6000 : 1800));
    expect(at(42, p)).toEqual(at(42, person(42, () => 1800)));
  });

  it('the goal bands touch and never overlap', () => {
    expect(GOAL_BANDS.lose.high).toBeLessThan(GOAL_BANDS.stay.low); expect(GOAL_BANDS.stay.high).toBeLessThan(GOAL_BANDS.gain.low);
    expect(GOAL_BANDS.lose.low).toBeGreaterThan(BALANCE_FLOOR);
  });
});
