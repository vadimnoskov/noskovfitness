/**
 * Style profile: the mix of a body of programming in the same buckets the planner's targets use (see balance.ts).
 * Measured from the published workouts it shows what well-built programming actually looks like, and can be adopted as
 * the targets.
 */
import type { WorkoutTags } from '../model/types';
import { SECTIONS, sharesOf, type Targets } from './balance';
import { DEFAULT_POLICY } from './policy';

/** Shares that add up to exactly 100 (largest-remainder rounding). */
function percents(keys: string[], shares: Map<string, number>): Record<string, number> {
  const raw = keys.map((k) => ({ k, v: shares.get(k) ?? 0 }));
  const out = Object.fromEntries(raw.map(({ k, v }) => [k, Math.floor(v)]));
  let left = 100 - raw.reduce((a, { v }) => a + Math.floor(v), 0);
  for (const { k } of [...raw].sort((a, b) => (b.v % 1) - (a.v % 1))) { if (left-- <= 0) break; out[k]!++; }
  return out;
}

export function styleProfile(items: { tags: WorkoutTags; weight: number }[]): Targets & { workouts: number } {
  const targets = Object.fromEntries(SECTIONS.map((s) => [s, percents(Object.keys(DEFAULT_POLICY.targets[s]), sharesOf(s, items))])) as unknown as Targets;
  return { workouts: items.length, ...targets };
}
