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
  it('is grey with nothing to say in the first weeks', () => {
    const b = at(14, person(14, () => 2000));
    expect(b).toMatchObject({ state: 'gathering', strength: 0, fullDays: 12, weighIns: 10, latest: null, maintenance: null });
    expect(b.points).toHaveLength(14);
    expect(b.points.every((p) => p.line === null && p.day === null)).toBe(true);
    expect(b.points.filter((p) => p.full)).toHaveLength(12);
  });

  it('starts at about three weeks and is in full color at six', () => {
    const early = at(24, person(24, () => 2000)), late = at(42, person(42, () => 2000));
    expect(early.state).toBe('ready'); expect(early.strength).toBeGreaterThanOrEqual(0.5); expect(early.strength).toBeLessThan(0.7);
    expect(late.strength).toBe(1);
  });

  it('finds someone who eats less, the same, or more than they use', () => {
    const less = at(42, person(42, () => 1700)), even = at(42, person(42, () => 2000)), more = at(42, person(42, () => 2300));
    expect(less.latest).toBeCloseTo(-0.36, 1); expect(balanceZone(less.latest!)).toBe('less'); expect(inBand(less.latest!, 'lose')).toBe('in');
    expect(even.latest).toBeCloseTo(0, 1); expect(balanceZone(even.latest!)).toBe('even');
    expect(more.latest).toBeCloseTo(0.36, 1); expect(balanceZone(more.latest!)).toBe('more'); expect(inBand(more.latest!, 'stay')).toBe('above');
  });

  it('says the same for someone who always writes down a fifth less', () => {
    const honest = at(42, person(42, () => 1700)), short = at(42, person(42, () => 1700, { share: 0.8 }));
    expect(Math.abs(short.latest! - honest.latest!)).toBeLessThan(0.03);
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

  it('fades when the full days or the weigh-ins stop, and goes back to grey', () => {
    const full = (i: number) => i < 42 && i % 7 !== 6, weighs = (i: number) => i < 42 && i % 7 < 5;
    const p = person(70, () => 1800, { full, weighs });
    expect(at(48, p).state).toBe('fading');
    expect(at(48, p).strength).toBeLessThan(0.6);
    expect(at(66, p)).toMatchObject({ state: 'gathering', strength: 0 });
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
