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
/** The line starts here: about a week of taking part. Asking for more loses people long before they see anything. */
export const BALANCE_NEEDS = { fullDays: 7, weighIns: 5 };
/** A point of the line is the average of the full days of the last seven, and needs at least this many of them. */
export const MIN_FULL_OF_7 = 3;
/** How much color a week of taking part earns; the rest comes as the weigh-ins make it surer. */
const EARNED = 0.55;
/** How far from even people usually are, in calories a day. The weight trend has to show more than its own noise to move the line that far. */
const USUAL_OFF = 300;
/** The least a scale jumps around by itself, in kg: a few lucky mornings are not a trend. */
const SCALE_NOISE = 0.4;
/** How much of the weight trend is believed (0 to 1) before the words say "probably", and before they say it plainly. */
const PROBABLY = 0.4, PLAINLY = 0.75;
/** The top edge of the graph (1) is about this many calories a day above even, the bottom edge (-1) as many below. */
export const KCAL_PER_UNIT = 830;
/** The line never goes below this, so eating less and less is never drawn as going further. */
export const BALANCE_FLOOR = -0.62;
export const GOAL_BANDS: Record<GoalBand, { low: number; high: number }> = { lose: { low: -0.43, high: -0.15 }, stay: { low: -0.14, high: 0.14 }, gain: { low: 0.15, high: 0.43 } };
const KCAL_PER_KG = 7700;

export interface BalancePoint { date: string; full: boolean; line: number | null; day: number | null }
/**
 * gathering = no line yet, color grows with each full day and weigh-in; pattern = the line shows higher and lower days
 * against their own usual, the side isn't known yet; early = probably this side; ready = fairly sure;
 * fading = there was a line, but little new to go on lately.
 */
export type BalanceState = 'gathering' | 'pattern' | 'early' | 'ready' | 'fading';
export interface Balance {
  state: BalanceState;
  /** 0 = grey, 1 = full color. */
  strength: number;
  /** The scale has said enough to name a side. */
  sided: boolean;
  /** In the last six weeks, with today. */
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

/** The slope of the weights in kg a day, and how unsure it is. Water moves a scale for days at a time, so neighboring mornings aren't independent: the error counts double. */
function slopeOf(ws: BalanceWeight[]): { slope: number; error: number } {
  const x = ws.map((w) => daysBetween(ws[0]!.date, w.date)), mx = mean(x), my = mean(ws.map((w) => w.kg));
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0), slope = ws.reduce((s, w, i) => s + (x[i]! - mx) * (w.kg - my), 0) / sxx;
  const rest = ws.reduce((s, w, i) => s + (w.kg - my - slope * (x[i]! - mx)) ** 2, 0) / (ws.length - 2);
  return { slope, error: (2 * Math.sqrt(Math.max(rest, SCALE_NOISE ** 2))) / Math.sqrt(sxx) };
}

/**
 * The graph up to and including `asOf`, which is yesterday for the client: a new point each morning, not after each meal.
 * `today` only adds color: a tick or a weigh-in shows right away.
 */
export function balanceOf(days: BalanceDay[], weights: BalanceWeight[], asOf: string, startedOn?: string | null, today = { full: false, weighed: false }): Balance {
  const from = plus(asOf, 1 - BALANCE_DAYS), inside = (d: string) => d >= from && d <= asOf;
  const kcal = new Map(days.filter((d) => d.kcal && d.date <= asOf).map((d) => [d.date, d.kcal!]));
  const full = [...kcal].filter(([d]) => inside(d)), ws = weights.filter((w) => inside(w.date)).sort((a, b) => a.date.localeCompare(b.date));
  const lastSeven = (d: string) => Array.from({ length: 7 }, (_, i) => kcal.get(plus(d, -i))).filter((r): r is Range => !!r);
  const week = lastSeven(asOf), logged = week.length ? { low: Math.round(mean(week.map((r) => r.low))), high: Math.round(mean(week.map((r) => r.high))) } : null;
  const first = startedOn && startedOn > from ? startedOn : from;
  const dates = Array.from({ length: Math.max(0, daysBetween(first, asOf) + 1) }, (_, i) => plus(first, i));
  const base = { fullDays: full.length + Number(today.full), weighIns: ws.length + Number(today.weighed), logged, loggedDays: week.length };
  const earned = (EARNED * (Math.min(1, base.fullDays / BALANCE_NEEDS.fullDays) + Math.min(1, base.weighIns / BALANCE_NEEDS.weighIns))) / 2;
  const since = (ds: string[], now: boolean) => (now ? 0 : ds.length ? daysBetween(ds.reduce((a, b) => (a > b ? a : b)), asOf) : BALANCE_DAYS);
  const sinceFull = since(full.map(([d]) => d), today.full), sinceWeight = since(ws.map((w) => w.date), today.weighed);
  /** Missing days take color away bit by bit and never to nothing. */
  const faded = (strength: number, quiet: number) => two(quiet < 4 ? strength : Math.min(strength, Math.max(0.15, strength - 0.06 * (quiet - 3))));
  if (full.length < BALANCE_NEEDS.fullDays || ws.length < BALANCE_NEEDS.weighIns)
    return { ...base, state: 'gathering', sided: false, strength: faded(earned, Math.min(sinceFull, sinceWeight)), points: [...dates.map((date) => ({ date, full: kcal.has(date) })), ...(today.full ? [{ date: plus(asOf, 1), full: true }] : [])].slice(-BALANCE_DAYS).map((p) => ({ ...p, line: null, day: null })), latest: null, maintenance: null };

  const eaten = full.map(([, r]) => mid(r)), avg = mean(eaten), { slope, error } = slopeOf(ws), noise = error * KCAL_PER_KG;
  // At first the scale says next to nothing, so the line starts from "about even" and moves as the weigh-ins earn it.
  const believed = USUAL_OFF ** 2 / (USUAL_OFF ** 2 + noise ** 2), uses = avg - believed * slope * KCAL_PER_KG;
  const spread = Math.sqrt(eaten.reduce((s, v) => s + (v - avg) ** 2, 0) / (eaten.length - 1) / eaten.length);
  // Times 1.5 makes it a range that holds about nine times in ten (tried on made-up people, see decision 0056).
  const unsure = Math.max(100, 1.5 * Math.hypot(Math.sqrt(believed) * noise, spread));
  const unit = (v: number) => (v - uses) / KCAL_PER_UNIT;
  const points = dates.map((date) => {
    const near = lastSeven(date), own = kcal.get(date);
    return { date, full: !!own, line: near.length >= MIN_FULL_OF_7 ? two(clamp(unit(mean(near.map(mid))), BALANCE_FLOOR, 0.95)) : null, day: own ? two(clamp(unit(mid(own)), BALANCE_FLOOR - 0.06, 0.95)) : null };
  });
  const last = points.filter((p) => p.line !== null).at(-1), quiet = Math.max(last ? daysBetween(last.date, asOf) : BALANCE_DAYS, sinceWeight - 6), fading = quiet >= 4;
  const strength = Math.min(1, EARNED + (1 - EARNED) * (believed / 0.8));
  return { ...base, state: fading ? 'fading' : believed < PROBABLY ? 'pattern' : believed < PLAINLY ? 'early' : 'ready', sided: believed >= PROBABLY, strength: faded(strength, quiet), points, latest: last?.line ?? null,
    maintenance: { low: Math.round(uses - unsure), high: Math.round(uses + unsure) } };
}

/** Where the line is now, in words the client's screen and the coach's page share. */
export const balanceZone = (v: number): 'much_less' | 'less' | 'even' | 'more' | 'much_more' => (v < -0.43 ? 'much_less' : v < -0.14 ? 'less' : v <= 0.14 ? 'even' : v <= 0.43 ? 'more' : 'much_more');
export const inBand = (v: number, goal: GoalBand): 'below' | 'in' | 'above' => (v < GOAL_BANDS[goal].low ? 'below' : v > GOAL_BANDS[goal].high ? 'above' : 'in');
