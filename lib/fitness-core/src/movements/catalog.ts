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
}

/** The catalog in use, in matching order. Filled below from the built-in list; replaced in place by setCatalog. */
export const FAMILIES: Family[] = [];
export const FAMILY_BY_ID: Record<string, Family> = {};

export interface FamilyMatcher { family: Family; match: RegExp[]; variants: [string, RegExp][] }
let matchers: FamilyMatcher[] = [];
let matcherById = new Map<string, FamilyMatcher>();
export const familyMatchers = (): readonly FamilyMatcher[] => matchers;
export const matcherOf = (id: string): FamilyMatcher | undefined => matcherById.get(id);

/**
 * Use this catalog from now on. Everything is checked and compiled first, so a bad row (a duplicate id, a broken
 * pattern, no equipment) throws and leaves the catalog that was in use untouched.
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
  matchers = next;
  matcherById = new Map(next.map((m) => [m.family.id, m]));
  FAMILIES.splice(0, FAMILIES.length, ...families);
  for (const id of Object.keys(FAMILY_BY_ID)) delete FAMILY_BY_ID[id];
  for (const f of families) FAMILY_BY_ID[f.id] = f;
}

setCatalog(BUILT_IN_FAMILIES);
