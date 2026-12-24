/**
 * "Your balance" (decision 0056): is someone eating more or less than they use, without a calorie number.
 *
 * What a person uses is measured in their own logged calories: the average of their full days, minus what the weight
 * trend says was stored or used up. Someone who always writes down a little less than they eat gets a lower number on
 * both sides, so it cancels out. Only days they called complete count; other days are gaps, never "ate less".
 */
import { daysBetween, type Range } from './journal';

/** One day of the journal. kcal is null when the day isn't complete or something on it hasn't been read. */
export interface BalanceDay { date: string; kcal: Range | null }
export interface BalanceWeight { date: string; kg: number }
export type GoalBand = 'lose' | 'stay' | 'gain';

/** The graph and the measurement look at the last six weeks. */
export const BALANCE_DAYS = 42;
/** Before this there is no line and no color: about three weeks of writing most days and four weigh-ins a week. */
export const BALANCE_NEEDS = { fullDays: 18, weighIns: 12, span: 20 };
/** A point of the line is the average of the full days of the last seven, and needs at least this many of them. */
export const MIN_FULL_OF_7 = 4;
/** The top edge of the graph (1) is about this many calories a day above even, the bottom edge (-1) as many below. */
export const KCAL_PER_UNIT = 830;
/** The line never goes below this, so eating less and less is never drawn as going further. */
export const BALANCE_FLOOR = -0.62;
export const GOAL_BANDS: Record<GoalBand, { low: number; high: number }> = { lose: { low: -0.43, high: -0.15 }, stay: { low: -0.14, high: 0.14 }, gain: { low: 0.15, high: 0.43 } };
const KCAL_PER_KG = 7700;

export interface BalancePoint { date: string; full: boolean; line: number | null; day: number | null }
export interface Balance {
  /** gathering = too little to say anything; fading = there was a line, but nothing new to go on lately. */
  state: 'gathering' | 'ready' | 'fading';
  /** 0 = grey, 1 = full color. */
  strength: number;
  fullDays: number; weighIns: number;
  points: BalancePoint[];
  latest: number | null;
  /** For the coach only: calories a day as logged. */
  maintenance: Range | null; logged: Range | null; loggedDays: number;
}

const plus = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const mid = (r: Range) => (r.low + r.high) / 2;
const two = (n: number) => Math.round(n * 100) / 100 + 0;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** The slope of the weights in kg a day, and how unsure it is. */
function slopeOf(ws: BalanceWeight[]): { slope: number; error: number } {
  const x = ws.map((w) => daysBetween(ws[0]!.date, w.date)), mx = mean(x), my = mean(ws.map((w) => w.kg));
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0), slope = ws.reduce((s, w, i) => s + (x[i]! - mx) * (w.kg - my), 0) / sxx;
  const rest = ws.reduce((s, w, i) => s + (w.kg - my - slope * (x[i]! - mx)) ** 2, 0) / (ws.length - 2);
  return { slope, error: Math.sqrt(rest / sxx) };
}

/** Everything up to and including `asOf`, which is yesterday for the client: a new point each morning, not after each meal. */
export function balanceOf(days: BalanceDay[], weights: BalanceWeight[], asOf: string, startedOn?: string | null): Balance {
  const from = plus(asOf, 1 - BALANCE_DAYS), inside = (d: string) => d >= from && d <= asOf;
  const kcal = new Map(days.filter((d) => d.kcal && d.date <= asOf).map((d) => [d.date, d.kcal!]));
  const full = [...kcal].filter(([d]) => inside(d)), ws = weights.filter((w) => inside(w.date)).sort((a, b) => a.date.localeCompare(b.date));
  const span = ws.length ? daysBetween(ws[0]!.date, ws.at(-1)!.date) : 0;
  const lastSeven = (d: string) => Array.from({ length: 7 }, (_, i) => kcal.get(plus(d, -i))).filter((r): r is Range => !!r);
  const week = lastSeven(asOf), logged = week.length ? { low: Math.round(mean(week.map((r) => r.low))), high: Math.round(mean(week.map((r) => r.high))) } : null;
  const first = startedOn && startedOn > from ? startedOn : from;
  const dates = Array.from({ length: Math.max(0, daysBetween(first, asOf) + 1) }, (_, i) => plus(first, i));
  const base = { fullDays: full.length, weighIns: ws.length, logged, loggedDays: week.length };
  if (full.length < BALANCE_NEEDS.fullDays || ws.length < BALANCE_NEEDS.weighIns || span < BALANCE_NEEDS.span)
    return { ...base, state: 'gathering', strength: 0, points: dates.map((date) => ({ date, full: kcal.has(date), line: null, day: null })), latest: null, maintenance: null };

  const eaten = full.map(([, r]) => mid(r)), avg = mean(eaten), { slope, error } = slopeOf(ws);
  const uses = avg - slope * KCAL_PER_KG;
  const spread = Math.sqrt(eaten.reduce((s, v) => s + (v - avg) ** 2, 0) / (eaten.length - 1) / eaten.length);
  // Water moves a scale for days at a time, so neighboring mornings aren't independent: the weight error counts double.
  // Times 1.5 makes it a range that holds about nine times in ten (tried on made-up people, see decision 0056).
  const unsure = Math.max(100, 1.5 * Math.hypot(2 * error * KCAL_PER_KG, spread));
  const unit = (v: number) => (v - uses) / KCAL_PER_UNIT;
  const points = dates.map((date) => {
    const near = lastSeven(date), own = kcal.get(date);
    return { date, full: !!own, line: near.length >= MIN_FULL_OF_7 ? two(clamp(unit(mean(near.map(mid))), BALANCE_FLOOR, 0.95)) : null, day: own ? two(clamp(unit(mid(own)), BALANCE_FLOOR - 0.06, 0.95)) : null };
  });
  const last = points.filter((p) => p.line !== null).at(-1);
  const quiet = Math.max(last ? daysBetween(last.date, asOf) : BALANCE_DAYS, daysBetween(ws.at(-1)!.date, asOf) - 7);
  const grown = clamp(Math.min((span - BALANCE_NEEDS.span) / 18, (ws.length - BALANCE_NEEDS.weighIns) / 10, (full.length - BALANCE_NEEDS.fullDays) / 10), 0, 1);
  const strength = 0.5 + 0.5 * grown, fading = quiet >= 3;
  return { ...base, state: fading ? 'fading' : 'ready', strength: two(fading ? Math.max(0.2, Math.min(strength, 0.6) - 0.06 * (quiet - 2)) : strength), points, latest: last?.line ?? null,
    maintenance: { low: Math.round(uses - unsure), high: Math.round(uses + unsure) } };
}

/** Where the line is now, in words the client's screen and the coach's page share. */
export const balanceZone = (v: number): 'much_less' | 'less' | 'even' | 'more' | 'much_more' => (v < -0.43 ? 'much_less' : v < -0.14 ? 'less' : v <= 0.14 ? 'even' : v <= 0.43 ? 'more' : 'much_more');
export const inBand = (v: number, goal: GoalBand): 'below' | 'in' | 'above' => (v < GOAL_BANDS[goal].low ? 'below' : v > GOAL_BANDS[goal].high ? 'above' : 'in');
