/**
 * Movement catalog: the single source of truth for what a movement IS.
 *
 * Identity rule (prevents BTWB-style duplicates):
 *   movement = family + a small set of controlled attributes (implement, count, start, receive, style, variant, position).
 * How a movement is PRESCRIBED is not identity and lives on the workout:
 *   reps / calories / meters, load, height, unbroken, tempo, pause, deficit, weighted (added load), synchronized.
 *
 * The list itself lives in the database (table movement_families); seed.ts is the built-in copy it starts from.
 *
 * Families list only the attribute values that make sense for them. Anything typed by a coach or imported
 * must resolve to one family + allowed attributes (see resolver.ts); it never creates a movement silently.
 */

import type { MovementPrescription } from '../model/types';
import type { MovementRef } from './resolver';
import { BUILT_IN_FAMILIES } from './seed';

export type Modality = 'G' | 'W' | 'M';

export type Implement =
  | 'bodyweight' | 'barbell' | 'dumbbell' | 'kettlebell' | 'medball' | 'sandbag' | 'plate'
  | 'rings' | 'bar' | 'parallettes' | 'box' | 'rope' | 'ghd' | 'wall' | 'sled'
  | 'rower' | 'air-bike' | 'bike-erg' | 'ski-erg' | 'jump-rope' | 'none'
  /** Equipment that is not an implement of a movement but is required by some (checked by the engine). */
  | 'rack' | 'bench' | 'p-bars' | 'pool';

export type Count = 'single' | 'double' | 'alternating';
export type Start = 'floor' | 'hang' | 'high-hang' | 'block';
export type Receive = 'power' | 'squat' | 'split';
export type Style = 'strict' | 'kipping' | 'butterfly' | 'jumping' | 'banded' | 'legless';
export type Position = 'front-rack' | 'back-rack' | 'overhead' | 'goblet' | 'suitcase' | 'farmers' | 'bear-hug';

/** Which prescriptions a warm-up drill, a home version or a piece of equipment applies to. Every part given must fit. */
export interface When {
  implement?: Implement[]; style?: Style[]; count?: Count[]; variant?: string[];
  /** With a load in the prescription (a weighted pull-up). */
  loaded?: true;
  /** Prescribed as a distance. */
  distance?: true;
  /** The person has this at home. */
  has?: 'jump-rope';
}

/** What replaces a movement at home, with a few light dumbbells and room to run. The first one that fits is used. */
export interface HomeVersion {
  when?: When;
  /** 'same': it stays as it is. */
  to: 'same' | MovementRef;
  /** Reps × this (a muscle-up is worth 2 rows). */
  times?: number;
  /** Used when the workout gives no time. */
  seconds?: number;
  /** For machines and swimming: metres of the replacement per metre and per calorie (or rep). */
  metersPerMeter?: number; metersPerCalorie?: number;
}

/** Everything the engine knows about a movement beyond its name. The rules that use these facts stay in code. */
export interface PlannerFacts {
  mainStress: string; alsoWorks: string; role: string;
  /** Skill needed: high keeps it out of designed triplets and flags it when nobody has done it in 12 months. */
  skill: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  station: string;
  /** Easier and harder versions, as suggested to people. */
  easier: string[]; harder: string[]; note?: string;
  /** Time estimate at Rx: seconds per rep, metre and calorie. Without them: 2.2 s (gymnastics) or 3 s per rep, 0.5 s per metre, 4 s per calorie. */
  secPerRep?: number; secPerMeter?: number; secPerCalorie?: number;
  /** Easy to keep going: no advice on breaking up the sets. */
  easy?: true;
  /** In a conditioning workout only about once a month. */
  occasional?: true;
  /** Goes overhead: not with a barbell where the ceiling is low. */
  overhead?: true;
  /** Usually done with a kip: strict where the bar can't take one. */
  kipped?: true;
  /** A weight under the hands or feet is a support, not a load: it stays gymnastics. */
  supportOnly?: true;
  /** Its dumbbell version uses one dumbbell (in one hand, or held in both); without this, a pair. */
  dumbbells?: 'one' | 'one-in-both-hands';
  /** Rehearsal before the workout; the first that fits. Movements with the same `drill` share one line. */
  warmUp?: { when?: When; drill: string; text: string }[];
  /** Equipment on top of what is in the hands. `instead`: replaces it. `orBench`: a bench will do. */
  needs?: { equipment: Implement; when?: When; instead?: true; orBench?: true }[];
  /** Without this it stays as it is (bodyweight) or becomes its dumbbell version. */
  home?: HomeVersion[];
}

export interface Family {
  id: string;
  name: string;
  modality: Modality;
  /** Functional pattern used by analysis and balance checks. */
  pattern: string;
  /** Allowed implements; the first one is the default (not shown in the display name). */
  implements: Implement[];
  count?: Count[];
  start?: Start[];
  receive?: Receive[];
  style?: Style[];
  position?: Position[];
  /** Family-specific named variants (e.g. deadlift: sumo, romanian). */
  variants?: string[];
  /** Count assumed when none is written, per implement (e.g. dumbbell snatch = single-arm, switch hands any time). */
  defaultCount?: Partial<Record<Implement, Count>>;
  /** Natural unit for prescription. */
  unit: 'reps' | 'distance' | 'calories' | 'time' | 'distance-or-calories';
  /** Regex sources that identify the family in free text. Checked in catalog order (specific first). */
  match: string[];
  /** Regex sources that identify a variant in the same text: [variant, source], first match wins. */
  variantMatch?: [string, string][];
  /** Full display name per variant; without one it is "<Variant> <name>". */
  variantNames?: Record<string, string>;
  /** Display name when no variant is set, if not `name` (Dip → Ring Dip). */
  baseName?: string;
  /** Families whose keyword is part of this one's text (a box jump in a burpee box jump): naming both is not a complex. */
  contains?: string[];
  facts?: PlannerFacts;
  /** Spellings the coach added, in plain words. They win over every pattern, the longest first. */
  spellings?: string[];
  /** How to do it, in the coach's words. */
  instructions?: string;
  /** Added by the coach (not in the built-in list). Its name is a spelling too. */
  own?: true;
}

/** The catalog in use, in matching order. Filled below from the built-in list; replaced in place by setCatalog. */
export const FAMILIES: Family[] = [];
export const FAMILY_BY_ID: Record<string, Family> = {};

export interface FamilyMatcher { family: Family; match: RegExp[]; variants: [string, RegExp][] }
let matchers: FamilyMatcher[] = [];
let spelled: { family: Family; words: string; rx: RegExp }[] = [];
let matcherById = new Map<string, FamilyMatcher>();
export const familyMatchers = (): readonly FamilyMatcher[] => matchers;
/**
 * A plain-words spelling as a pattern: whole words, spaces or hyphens between them, singular or plural, and DB and KB
 * for dumbbell and kettlebell (either way round).
 */
export function spellingPattern(words: string): RegExp {
  const parts = words.toLowerCase().split(/[\s-]+/).filter(Boolean).map((w) => (
    /^(db|dumbbells?)$/.test(w) ? '(?:dumbbells?|dumbells?|db)' : /^(kb|kettlebells?)$/.test(w) ? '(?:kettlebells?|kb)' : w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  return new RegExp(`(?<![a-z0-9])${parts.join('[- ]*')}(?:e?s)?(?![a-z0-9])`);
}
/** The movement whose added spelling (or own name) is in the text, longest first, and the text without it. */
export function spelledIn(s: string): { family: Family; rest: string } | undefined {
  for (const x of spelled) if (x.rx.test(s)) return { family: x.family, rest: s.replace(x.rx, ' ') };
  return undefined;
}
export const matcherOf = (id: string): FamilyMatcher | undefined => matcherById.get(id);

/**
 * Use this catalog from now on. Everything is checked and compiled first, so a bad row (a duplicate id, a broken
 * pattern, no equipment, a home version that doesn't exist) throws and leaves the catalog that was in use untouched.
 */
export function setCatalog(families: Family[]): void {
  if (!families.length) throw new Error('The movement catalog is empty.');
  const seen = new Set<string>();
  const next = families.map((family): FamilyMatcher => {
    if (seen.has(family.id)) throw new Error(`Movement ${family.id} is in the catalog twice.`);
    seen.add(family.id);
    if (!family.implements.length) throw new Error(`Movement ${family.id} has no equipment (use bodyweight or none).`);
    try {
      return { family, match: family.match.map((m) => new RegExp(m)), variants: (family.variantMatch ?? []).map(([v, m]) => [v, new RegExp(m)]) };
    } catch (e) { throw new Error(`Movement ${family.id} has a spelling that can't be read: ${(e as Error).message}`); }
  });
  for (const f of families) for (const h of f.facts?.home ?? []) {
    if (h.to !== 'same' && !seen.has(h.to.family)) throw new Error(`The home version of ${f.id} is ${h.to.family}, which is not in the catalog.`);
  }
  spelled = families.flatMap((family) => [...(family.spellings ?? []), ...(family.own ? [family.name] : [])].map((words) => ({ family, words, rx: spellingPattern(words) })))
    .sort((a, b) => b.words.length - a.words.length);
  matchers = next;
  matcherById = new Map(next.map((m) => [m.family.id, m]));
  FAMILIES.splice(0, FAMILIES.length, ...families);
  for (const id of Object.keys(FAMILY_BY_ID)) delete FAMILY_BY_ID[id];
  for (const f of families) FAMILY_BY_ID[f.id] = f;
}

export const factsOf = (id: string): PlannerFacts | undefined => FAMILY_BY_ID[id]?.facts;

/** Whether a prescription is the kind `when` describes. `has`: equipment the person has at home. */
export function fits(when: When | undefined, m: MovementPrescription, has: readonly string[] = []): boolean {
  if (!when) return true;
  const r = m.movement, imp = r.implement ?? FAMILY_BY_ID[r.family]?.implements[0];
  const one = <T>(list: T[] | undefined, v: T | undefined) => !list || (v !== undefined && list.includes(v));
  return one(when.implement, imp) && one(when.style, r.style) && one(when.count, r.count) && one(when.variant, r.variant)
    && (!when.loaded || !!m.load) && (!when.distance || !!m.distanceM) && (!when.has || has.includes(when.has));
}

setCatalog(BUILT_IN_FAMILIES);
