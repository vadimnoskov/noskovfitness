/**
 * The workout designer (Phase 8b): rule-based drafts the coach approves. Templates come only from the knowledge cards:
 *  - week-couplet / week-bulk-short-couplets: two elements of complementary function, usually 5 rounds for time;
 *  - week-triplet: three light-to-moderate elements, as many rounds as possible in about 20 minutes;
 *  - cond-intervals (L1 Table 3): monostructural intervals by pathway (work, rest ratio, number of efforts);
 *  - eq-db-tabata: four dumbbell Tabatas a minute apart: total body, upper body, lower body, midsection.
 * The cards give no reps or loads, so each movement's reps, distance and Rx load are taken from the published library:
 * its most common prescription in published couplets (5 rounds for time) or triplets (AMRAPs of 15–25 minutes).
 * Drafts are never saved or planned until the coach picks one.
 */
import type { Workout, MovementPrescription, EquipmentProfile } from '../model/types';
import { FAMILY_BY_ID, type Modality } from '../movements/catalog';
import { keyOf, nameOf } from '../movements/resolver';
import { movementModality } from './tags';
import { checkEquipment } from '../engine/equipment';
import { toDumbbell, dumbbellReady, type Track } from './tracks';
import { movementLine, structureLabel } from './format';
import { MOVEMENT_FACTS } from '../knowledge/movements';

const FACT_SKILL = new Map(MOVEMENT_FACTS.map((f) => [f.key, f.skill]));

export type TemplateKey = 'couplet' | 'triplet' | 'intervals' | 'db-tabata';
export interface Draft { template: TemplateKey; title: string; workout: Workout; text: string; why: string[]; cards: string[] }

/** One movement's most common prescription in a template, from the library. */
export interface Usual { key: string; family: string; modality: Modality; pattern: string; m: MovementPrescription; n: number }
export interface TemplateStats { couplet: Usual[]; triplet: Usual[] }

const mode = <T,>(xs: T[], k: (x: T) => string) => {
  const c = new Map<string, { x: T; n: number }>();
  for (const x of xs) { const key = k(x); const e = c.get(key) ?? { x, n: 0 }; e.n++; c.set(key, e); }
  return [...c.values()].sort((a, b) => b.n - a.n)[0]!.x;
};

/** Couplets: 3–5 rounds for time, two movements. Triplets: AMRAP 15–25 minutes, three movements. */
export function templateStats(library: Workout[], minCount = 3): TemplateStats {
  const collect = (pick: (w: Workout) => boolean) => {
    const by = new Map<string, MovementPrescription[]>();
    for (const w of library) {
      if (!pick(w)) continue;
      for (const m of w.movements) {
        if (!m.reps && !m.distanceM && !m.calories) continue;
        const k = keyOf(m.movement);
        by.set(k, [...(by.get(k) ?? []), m]);
      }
    }
    const out: Usual[] = [];
    for (const [key, ms] of by) {
      if (ms.length < minCount) continue;
      const m = mode(ms, (x) => `${x.reps ?? ''}|${x.distanceM ?? ''}|${x.calories ?? ''}|${x.load?.male ?? ''}|${x.load?.female ?? ''}`);
      const fam = FAMILY_BY_ID[m.movement.family];
      if (!fam) continue;
      out.push({ key, family: m.movement.family, modality: movementModality(m), pattern: fam.pattern, m: { movement: m.movement, ...(m.reps ? { reps: m.reps } : {}), ...(m.distanceM ? { distanceM: m.distanceM } : {}), ...(m.calories ? { calories: m.calories } : {}), ...(m.load ? { load: m.load } : {}) }, n: ms.length });
    }
    return out.sort((a, b) => b.n - a.n);
  };
  return {
    couplet: collect((w) => w.structure.kind === 'for-time' && !w.structure.scheme && (w.structure.rounds ?? 0) >= 3 && (w.structure.rounds ?? 0) <= 5 && w.movements.length === 2),
    triplet: collect((w) => w.structure.kind === 'amrap' && w.structure.minutes >= 15 && w.structure.minutes <= 25 && w.movements.length === 3),
  };
}

export interface DesignInput {
  date: string;
  stats: TemplateStats;
  profile: EquipmentProfile;
  groupSize: number;
  track: Track;
  /** Movement families done or planned close to the date (left out so the draft is fresh). */
  recentFamilies: Set<string>;
  /** Modalities the day should have (the week outline's slot), when known, e.g. ['G', 'W']. */
  elements?: Modality[];
}

/** A stable pseudo-random order for a date, so the same day always shows the same drafts. */
function shuffle<T>(xs: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

const textOf = (w: Workout, sex: 'male' | 'female' = 'male') => [structureLabel(w.structure), ...w.movements.map((m) => movementLine(m, sex))].join('\n');

/** Fits the location and the track (a dumbbell version on the dumbbell track). */
function fit(w: Workout, inp: DesignInput): Workout | undefined {
  const v = inp.track === 'dumbbell' ? (dumbbellReady(w) ? w : toDumbbell(w)) : w;
  if (!v) return undefined;
  return checkEquipment(v, inp.profile, inp.groupSize).ok ? v : undefined;
}

/** Pick movements of different patterns (complementary function), following the modalities asked for. */
function pick(pool: Usual[], count: number, inp: DesignInput, seed: string, wanted?: Modality[]): Usual[] | undefined {
  const fresh = shuffle(pool.filter((u) => !inp.recentFamilies.has(u.family)), seed);
  const slots = wanted && wanted.length === count ? wanted : undefined;
  const out: Usual[] = [];
  for (let i = 0; i < count; i++) {
    const want = slots?.[i];
    const u = fresh.find((x) => !out.some((o) => o.pattern === x.pattern || o.family === x.family) && (!want || x.modality === want)
      && (slots || !out.some((o) => o.modality === x.modality) || i >= 2));
    if (!u) return undefined;
    out.push(u);
  }
  return out;
}

function draftFrom(template: 'couplet' | 'triplet', inp: DesignInput, tries = 24): Draft | undefined {
  // Only movements this location (and track) can do; triplets are light-to-moderate elements, so no high-skill movements.
  const pool = inp.stats[template].filter((u) => {
    if (template === 'triplet' && FACT_SKILL.get(u.family) === 'high') return false;
    return !!fit({ id: '', structure: { kind: 'for-time' }, scoreType: 'time', movements: [u.m] }, inp);
  });
  const count = template === 'couplet' ? 2 : 3;
  for (let t = 0; t < tries; t++) {
    const chosen = pick(pool, count, inp, `${inp.date}|${template}|${t}`, inp.elements);
    if (!chosen) return undefined;
    const base: Workout = {
      id: '', structure: template === 'couplet' ? { kind: 'for-time', rounds: 5 } : { kind: 'amrap', minutes: 20 },
      scoreType: template === 'couplet' ? 'time' : 'rounds-reps', movements: chosen.map((u) => u.m),
    };
    const w = fit(base, inp);
    if (!w) continue;
    const names = w.movements.map((m) => nameOf(m.movement));
    return {
      template, title: `${template === 'couplet' ? '5 rounds for time' : 'AMRAP 20 min'}: ${names.join(' / ')}`, workout: w, text: textOf(w),
      why: [
        template === 'couplet'
          ? 'Couplet: two moderately-to-intensely challenging elements, 5 rounds for time; the first round hard but possible (Template).'
          : 'Triplet: three light-to-moderate elements for as many rounds as possible in 20 minutes, at a blistering pace (Template).',
        `Movements of different patterns (${chosen.map((c) => c.pattern).join(', ')}), not done close to this day.`,
        `Reps and Rx loads: each movement's most common prescription in published ${template}s (${chosen.map((c) => `${nameOf(c.m.movement)} ${c.n}×`).join(', ')}).`,
      ],
      cards: template === 'couplet' ? ['week-couplet', 'week-bulk-short-couplets'] : ['week-triplet'],
    };
  }
  return undefined;
}

/** L1 Table 3, by pathway: work seconds, rest ratio, number of efforts (the low end of the table's range). */
export const INTERVAL_PATHWAYS = [
  { key: 'phosphagen', workSec: 20, rest: 3, efforts: 25, name: 'Phosphagen' },
  { key: 'glycolytic', workSec: 60, rest: 2, efforts: 10, name: 'Glycolytic' },
  { key: 'oxidative', workSec: 180, rest: 1, efforts: 4, name: 'Oxidative' },
] as const;
const MACHINES: { family: string; implement?: string }[] = [{ family: 'row', implement: 'rower' }, { family: 'bike', implement: 'air-bike' }, { family: 'run' }, { family: 'ski', implement: 'ski-erg' }];

function intervalsDraft(inp: DesignInput): Draft | undefined {
  const order = shuffle(INTERVAL_PATHWAYS.map((p) => p), `${inp.date}|pathway`);
  const machines = shuffle(MACHINES.filter((m) => FAMILY_BY_ID[m.family]), `${inp.date}|machine`);
  for (const p of order) {
    for (const mc of machines) {
      const period = p.workSec * (1 + p.rest);
      const w: Workout = { id: '', structure: { kind: 'emom', minutes: Math.round((period * p.efforts) / 60), everySec: period }, scoreType: 'distance',
        movements: [{ movement: { family: mc.family, ...(mc.implement ? { implement: mc.implement as never } : {}) }, seconds: p.workSec, note: `rest ${p.workSec * p.rest} s` }] };
      const v = fit(w, inp);
      if (!v) continue;
      const name = nameOf(v.movements[0]!.movement);
      return {
        template: 'intervals', title: `${p.efforts} intervals: ${name} ${p.workSec >= 60 ? `${p.workSec / 60} min` : `${p.workSec} s`} on, ${p.workSec * p.rest >= 60 ? `${(p.workSec * p.rest) / 60} min` : `${p.workSec * p.rest} s`} off`,
        workout: v, text: `${p.efforts} efforts, every ${period} s:\n${name} ${p.workSec} s, rest ${p.workSec * p.rest} s\nScore: total distance`,
        why: [`Interval training, ${p.name.toLowerCase()} pathway: ${p.workSec} s of work, rest 1:${p.rest}, ${p.efforts} efforts (L1, What Is Fitness? Part 1, Table 3: "The bulk of metabolic training should be interval training").`],
        cards: ['cond-intervals'],
      };
    }
  }
  return undefined;
}

/** Four dumbbell Tabatas: total body, upper body, lower body, midsection (Tabata dumbbell template). */
const DB_TABATA: { part: string; options: MovementPrescription[] }[] = [
  { part: 'total body', options: [{ movement: { family: 'kb-swing', implement: 'dumbbell', count: 'single' } }, { movement: { family: 'snatch', implement: 'dumbbell', count: 'single' } }] },
  { part: 'upper body', options: [{ movement: { family: 'press', implement: 'dumbbell', count: 'double' } }, { movement: { family: 'push-press', implement: 'dumbbell', count: 'double' } }, { movement: { family: 'push-up' } }] },
  { part: 'lower body', options: [{ movement: { family: 'front-squat', implement: 'dumbbell', count: 'double' } }, { movement: { family: 'lunge', implement: 'dumbbell', count: 'double' } }] },
  { part: 'midsection', options: [{ movement: { family: 'sit-up' } }, { movement: { family: 'v-up' } }] },
];

function dbTabataDraft(inp: DesignInput): Draft | undefined {
  if (!inp.profile.items.some((i) => i.implement === 'dumbbell' && i.quantity > 0)) return undefined;
  const movements = DB_TABATA.map((b, i) => shuffle(b.options, `${inp.date}|tabata|${i}`).find((m) => !inp.recentFamilies.has(m.movement.family)) ?? b.options[0]!);
  const w: Workout = { id: '', structure: { kind: 'tabata', rounds: 4 }, scoreType: 'reps', movements: movements.map((m) => ({ ...m, note: 'a weight you could lift about 20 times' })) };
  const v = checkEquipment(w, inp.profile, inp.groupSize).ok ? w : undefined;
  if (!v) return undefined;
  return {
    template: 'db-tabata', title: `Dumbbell Tabata: ${movements.map((m) => nameOf(m.movement)).join(' / ')}`, workout: v,
    text: `Tabata x4 (20 s on, 10 s off, 8 rounds each; 1 minute between):\n${movements.map((m, i) => `${DB_TABATA[i]!.part}: ${nameOf(m.movement)}`).join('\n')}\nModerate load: a weight you could lift about 20 times`,
    why: ['Dumbbell Tabata template: four Tabatas a minute apart, total body, upper body, lower body, midsection; moderate load, "stimulate, not annihilate" (Tabata dumbbell article).'],
    cards: ['eq-db-tabata'],
  };
}

/** Up to four drafts for a day: a couplet, a triplet, intervals, and a dumbbell Tabata where there are dumbbells. */
export function designDrafts(inp: DesignInput): Draft[] {
  return [draftFrom('couplet', inp), draftFrom('triplet', inp), intervalsDraft(inp), dbTabataDraft(inp)].filter((d): d is Draft => !!d);
}
