/**
 * Week outline (Planner v2). The CrossFit Template ("A Theoretical Template", L1) describes 5-day weeks of single
 * elements, couplets and triplets, but calls itself "as much descriptive as prescriptive", and routine is the enemy
 * (Foundations). So the outline does not lay out a fixed sequence of day types. It only makes sure each week has what it
 * needs, on varied days:
 *   - a heavy day ("heavy days at least once a week", L2), and
 *   - an interval or single monostructural day ("the bulk of metabolic training should be interval training", L1).
 * Which open day gets each changes week to week (never the same weekday as the week before); the other days are free,
 * so single elements, couplets, triplets and chippers come from the targets. A workout that fits its day's need gets a
 * bonus (the "week outline" weight); a non-heavy pick on the heavy day costs a penalty (see the planner).
 */
import type { WorkoutTags } from '../model/types';
import type { Modality } from '../movements/catalog';

export type SlotKind = 'heavy' | 'mono';
export interface Slot { kind: SlotKind; elements: Modality[]; label: string }
const HEAVY: Slot = { kind: 'heavy', elements: ['W'], label: 'this week\'s heavy day' };
const MONO: Slot = { kind: 'mono', elements: ['M'], label: 'this week\'s interval or single monostructural day' };

const DAY = 86400000;
export const mondayOf = (d: string) => { const t = Date.parse(d); return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10); };
const weekday = (d: string) => (new Date(d).getUTCDay() + 6) % 7;
/** A small deterministic hash, so the same week always gets the same days (re-plans are stable) but weeks differ. */
const hash = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/**
 * The heavy and interval days for each week of open training dates. `heavyWeeks` = Mondays of weeks that already have a
 * heavy day (done or approved): those weeks get no heavy slot, and `cardioWeeks` the same for a cardio day. `want` = how
 * many of each a week should have (the coach's rules).
 */
export function weekOutline(dates: string[], heavyWeeks: Set<string> = new Set(), want: { heavy?: number; cardio?: number; cardioWeeks?: Set<string> } = {}): Map<string, Slot> {
  const { heavy = 1, cardio = 1, cardioWeeks } = want;
  const out = new Map<string, Slot>();
  const byWeek = new Map<string, string[]>();
  for (const d of [...dates].sort()) { const m = mondayOf(d); byWeek.set(m, [...(byWeek.get(m) ?? []), d]); }
  let prevHeavy = -1, prevMono = -1;
  for (const [monday, ds] of [...byWeek].sort((a, b) => a[0].localeCompare(b[0]))) {
    const h = hash(monday);
    const pick = (avoidWeekday: number, avoidDates: string[], salt: number) => {
      const ok = ds.filter((d) => weekday(d) !== avoidWeekday && !avoidDates.includes(d));
      const pool = ok.length ? ok : ds.filter((d) => !avoidDates.includes(d));
      return pool.length ? pool[(h + salt) % pool.length] : undefined;
    };
    let heavyDay: string | undefined;
    if (heavy > 0 && !heavyWeeks.has(monday)) { heavyDay = pick(prevHeavy, [], 0); if (heavyDay) { out.set(heavyDay, HEAVY); prevHeavy = weekday(heavyDay); } }
    // The interval day: a different day, and not next to the heavy day when there is room.
    const notNext = heavyDay ? ds.filter((d) => Math.abs(Date.parse(d) - Date.parse(heavyDay!)) <= DAY) : [];
    const wantMono = cardio > 0 && !cardioWeeks?.has(monday);
    let monoDay = wantMono && ds.length > 2 ? pick(prevMono, notNext, 7) : undefined;
    if (wantMono && !monoDay && ds.length > 1) monoDay = pick(prevMono, heavyDay ? [heavyDay] : [], 7);
    if (monoDay && monoDay !== heavyDay) { out.set(monoDay, MONO); prevMono = weekday(monoDay); }
    // More than one a week when the coach asks for it: on the days left, not next to one of the same kind.
    for (const [slot, n] of [[HEAVY, heavy], [MONO, cardio]] as const) for (let i = 1; i < n; i++) {
      const same = [...out].filter(([d, sl]) => sl === slot && mondayOf(d) === monday).map(([d]) => d);
      const free = ds.filter((d) => !out.has(d)), apart = free.filter((d) => same.every((x) => Math.abs(Date.parse(d) - Date.parse(x)) > DAY));
      const pool = apart.length ? apart : free;
      if (pool.length > 1 || (pool.length && ds.length > 3)) out.set(pool[(h + i) % pool.length]!, slot);
    }
  }
  return out;
}

/**
 * The day each week (by its Monday) that the week's benchmark is kept for, so it does not always land on the first open
 * day: not a heavy or interval day, and not the same weekday as the week before, when there is room. A later day can
 * still get it.
 */
export function benchmarkDays(dates: string[], outline: Map<string, Slot> = new Map()): Map<string, string> {
  const out = new Map<string, string>();
  const byWeek = new Map<string, string[]>();
  for (const d of [...dates].sort()) { const m = mondayOf(d); byWeek.set(m, [...(byWeek.get(m) ?? []), d]); }
  let prev = -1;
  for (const [monday, ds] of [...byWeek].sort((a, b) => a[0].localeCompare(b[0]))) {
    const free = ds.filter((d) => !outline.has(d)), other = free.filter((d) => weekday(d) !== prev);
    const pool = other.length ? other : free.length ? free : ds;
    const day = pool[hash(`${monday} benchmark`) % pool.length]!;
    out.set(monday, day); prev = weekday(day);
  }
  return out;
}

/** How well a workout fits its slot, 0–1. */
export function slotFit(slot: Slot, tags: WorkoutTags, structureKind?: string): number {
  const heavy = tags.timeDomain === 'heavy';
  const mods = [...new Set(tags.modalityPattern)];
  if (slot.kind === 'heavy') return heavy ? 1 : 0;
  if (heavy || !mods.every((m) => m === 'M')) return mods.includes('M') && !heavy ? 0.3 : 0;
  // Every-minute machine work (e.g. bike 50 s, rest 10 s …) is interval training too.
  return structureKind === 'intervals' || structureKind === 'tabata' || structureKind === 'emom' || tags.timeDomain === 'short' || tags.timeDomain === 'medium' ? 1 : 0.7;
}
