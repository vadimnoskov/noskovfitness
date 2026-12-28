/**
 * How the estimates in Food are written (decision 0069). Pure code, tested in lib/fitness-core/test/food-numbers.test.ts.
 */
import type { JournalNumbers, JournalRange } from '@workspace/api-zod';

const middle = (r: JournalRange) => (r.low + r.high) / 2;

/** One number when the food was weighed or read from a label, otherwise a range, so people see how sure we are. */
export function amount(r: JournalRange, locale: string): string {
  const width = r.high - r.low, m = middle(r), say = (n: number) => n.toLocaleString(locale);
  if (width <= 2 || width <= m * 0.1) return say(m > 100 ? Math.round(m / 10) * 10 : Math.round(m));
  const step = m > 300 ? 10 : m > 50 ? 5 : 1;
  return `${say(Math.floor(r.low / step) * step)}–${say(Math.ceil(r.high / step) * step)}`;
}

/** The share of the calories that comes from protein, carbs and fat, adding up to 100. Null when there is nothing to share, like black coffee. */
export function shares(n: Pick<JournalNumbers, 'protein' | 'carbs' | 'fat'>): [number, number, number] | null {
  if (!n.protein || !n.carbs || !n.fat) return null;
  const kcal = [middle(n.protein) * 4, middle(n.carbs) * 4, middle(n.fat) * 9], all = kcal.reduce((a, b) => a + b, 0);
  if (!all) return null;
  const exact = kcal.map((k) => (k / all) * 100), out = exact.map(Math.floor);
  const left = 100 - out.reduce((a, b) => a + b, 0);
  exact.map((x, i) => ({ i, rest: x - out[i]! })).sort((a, b) => b.rest - a.rest).slice(0, left).forEach(({ i }) => { out[i]!++; });
  return out as [number, number, number];
}
