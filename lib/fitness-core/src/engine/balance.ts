/**
 * The balance of a stretch of programming: how its workouts divide over the sections of the Level 2 guide's analysis
 * worksheet (time, total work, scheme, load, priority, modality), and how close that is to the coach's targets
 * (decision 0052). The planner, the published profile and the Balance screen all count here.
 */
import type { WorkoutTags } from '../model/types';
import type { ProgrammingPolicy } from './policy';

export type Targets = ProgrammingPolicy['targets'];
export type Section = keyof Targets;
export const SECTIONS: Section[] = ['timeDomain', 'volume', 'movementCount', 'load', 'priority', 'modality'];

export const schemeOf = (n: number) => (n <= 1 ? '1' : n >= 4 ? '4+' : String(n)) as '1' | '2' | '3' | '4+';

/**
 * The bucket (or, for modality, buckets) a workout counts in; none where the section does not apply: a heavy day has no
 * task or time priority (the guide's worksheet), and a load the coach still has to set is not counted.
 */
export function bucketsOf(section: Section, t: WorkoutTags): string[] {
  switch (section) {
    case 'timeDomain': return [t.timeDomain];
    case 'volume': return [t.volume];
    case 'movementCount': return [schemeOf(t.movementCount)];
    case 'load': return t.loadUnknown ? [] : [t.load];
    case 'priority': return t.timeDomain === 'heavy' ? [] : [t.priority];
    case 'modality': return t.modalityPattern;
  }
}

/** Shares (0–100) of each bucket; every movement counts once for modality. */
export function sharesOf(section: Section, items: { tags: WorkoutTags; weight?: number }[]): Map<string, number> {
  const sum = new Map<string, number>();
  let total = 0;
  for (const { tags, weight = 1 } of items) for (const b of bucketsOf(section, tags)) { sum.set(b, (sum.get(b) ?? 0) + weight); total += weight; }
  for (const [k, v] of sum) sum.set(k, (v * 100) / total);
  return sum;
}

/** 100 = exactly on target. Each point a bucket is off costs one point; the sections count equally. */
export function targetFit(targets: Targets, items: { tags: WorkoutTags }[]): { total: number; sections: Record<Section, number> } {
  const sections = {} as Record<Section, number>;
  for (const s of SECTIONS) {
    const actual = sharesOf(s, items);
    sections[s] = Math.round(Math.max(0, 100 - Object.entries(targets[s]).reduce((a, [k, t]) => a + Math.abs((actual.get(k) ?? 0) - t), 0)));
  }
  return { total: Math.round(SECTIONS.reduce((a, s) => a + sections[s], 0) / SECTIONS.length), sections };
}

/** "The bulk" of the guide's programming: a couplet or triplet of about 15 minutes or less, not a heavy day. */
export const BULK_MINUTES = 15;
export const isShortMix = (t: WorkoutTags, minutes: number | undefined) =>
  t.timeDomain !== 'heavy' && (t.movementCount === 2 || t.movementCount === 3) && (minutes !== undefined ? minutes <= BULK_MINUTES + 0.5 : t.timeDomain === 'short' || t.timeDomain === 'medium');

/** A cardio day: only running, rowing or another machine, intervals or one piece. */
export const isCardioDay = (t: WorkoutTags) => t.timeDomain !== 'heavy' && t.modalityPattern.length > 0 && t.modalityPattern.every((m) => m === 'M');
