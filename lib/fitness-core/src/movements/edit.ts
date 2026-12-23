/**
 * Adding and changing a movement from the console's Movements screen: turns the form into a catalog record, checked and
 * with messages the coach can act on. What the form doesn't show (text patterns, version names, conditional rules) is
 * kept from the record as it was.
 */
import { FAMILIES, FAMILY_BY_ID, spellingPattern, type Family, type HomeVersion, type Implement, type Modality, type PlannerFacts } from './catalog';
import { refOfKey, keyOf, type MovementRef } from './resolver';

/** Equipment a movement can be done with, and equipment it can need on top. */
export const HAND_EQUIPMENT: Implement[] = ['bodyweight', 'barbell', 'dumbbell', 'kettlebell', 'medball', 'sandbag', 'plate', 'bar', 'rings', 'parallettes', 'box', 'rope', 'ghd', 'wall', 'sled', 'rower', 'air-bike', 'bike-erg', 'ski-erg', 'jump-rope'];
export const EXTRA_EQUIPMENT: Implement[] = ['rack', 'bench', 'box', 'wall', 'ghd', 'p-bars'];
export const MOVEMENT_PATTERNS: [string, string][] = [
  ['squat', 'Squat'], ['squat-press', 'Squat and press'], ['squat-overhead', 'Overhead squat'], ['single-leg', 'Single leg'], ['hinge', 'Hinge (deadlift, swing)'], ['hinge-pull', 'Hinge and pull'],
  ['clean', 'Clean'], ['clean-jerk', 'Clean and jerk'], ['snatch', 'Snatch'], ['press', 'Overhead press'], ['vertical-push', 'Vertical push (dip, handstand push-up)'], ['horizontal-push', 'Horizontal push (push-up, bench)'],
  ['vertical-pull', 'Vertical pull (pull-up)'], ['horizontal-pull', 'Horizontal pull (row)'], ['pull-push', 'Pull and push (muscle-up)'], ['inversion', 'Upside down'], ['core', 'Core on the floor'], ['core-hang', 'Core hanging'],
  ['full-body', 'Full body'], ['jump', 'Jump'], ['locomotion', 'Travelling'], ['carry', 'Carry and hold'], ['skill', 'Skill practice'], ['accessory', 'Accessory'],
  ['cycle', 'Bike'], ['row', 'Row'], ['ski', 'Ski'], ['swim', 'Swim'], ['jump-rope', 'Jump rope'],
];
/** Movements whose shown name is put together by the engine, so the name can't be edited here. */
export const FIXED_NAME: ReadonlySet<string> = new Set(['jump-rope', 'carry', 'clean-and-jerk', 'skill-drill']);

/** What the form sends. `homeKey`: undefined = leave its home version alone, null = none, else a movement key. */
export interface MovementInput {
  name: string; modality: string; pattern: string; unit: string; implements: string[]; spellings: string[]; instructions?: string | null;
  skill: string; impact: string; secPerRep?: number | null; secPerMeter?: number | null; secPerCalorie?: number | null;
  easy: boolean; occasional: boolean; overhead: boolean;
  dumbbells?: string | null;
  /** Always-needed extra equipment. */
  extra: string[];
  /** Warm-up lines, in the order the record has them; one line for a movement without any. */
  warmUp: string[];
  easier: string[]; harder: string[];
  homeKey?: string | null; homeTimes?: number | null;
}

const fail = (msg: string): never => { throw new Error(msg); };
const text = (s: string, max: number, what: string) => { const t = s.trim().replace(/\s+/g, ' '); return t.length > max ? fail(`${what} is too long (at most ${max} characters).`) : t; };
const oneOf = <T extends string>(v: string, list: readonly T[], what: string): T => (list.includes(v as T) ? v as T : fail(`Choose ${what}.`));
const list = (xs: string[], max: number, what: string) => { const out = [...new Set(xs.map((x) => text(x, 80, what)).filter(Boolean))]; return out.length > max ? fail(`At most ${max} ${what}s.`) : out; };
function number(v: number | null | undefined, max: number, what: string): number | undefined {
  if (v === null || v === undefined) return undefined;
  return Number.isFinite(v) && v > 0 && v <= max ? Math.round(v * 100) / 100 : fail(`${what} must be between 0 and ${max}.`);
}

/** The id of a new movement: its name in plain letters, unique in the catalog. */
export function movementId(name: string): string {
  const base = name.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'movement';
  let id = base;
  for (let n = 2; FAMILY_BY_ID[id]; n++) id = `${base}-${n}`;
  return id;
}

/** The catalog record for a form. `usedImplements`: equipment that workouts already use it with (can't be taken off). */
export function movementFrom(input: MovementInput, before?: Family, usedImplements: Iterable<string> = [], used = false): Family {
  const name = text(input.name, 60, 'The name');
  if (!/[a-z]{2}/i.test(name)) fail('Give the movement a name.');
  const shown = before?.baseName ?? before?.name;
  if (before && FIXED_NAME.has(before.id) && name !== shown) fail(`${shown} has a name the app puts together itself, so it can't be renamed here.`);
  // "Burpees", "burpee" and "Burpee" are one name.
  const alike = (a: string, b: string) => { const t = a.toLowerCase().trim(); return spellingPattern(b).exec(t)?.[0] === t; };
  const clash = FAMILIES.find((f) => f.id !== before?.id && [f.name, f.baseName, ...(f.spellings ?? [])].some((n) => n && (alike(name, n) || alike(n, name))));
  if (clash) fail(`There is already a movement called ${clash.baseName ?? clash.name}.`);

  const imps = [...new Set(input.implements.length ? input.implements : ['bodyweight'])] as Implement[];
  for (const i of imps) if (!HAND_EQUIPMENT.includes(i) && !before?.implements.includes(i)) fail(`${i} can't be chosen as equipment.`);
  if (before) {
    if (used && imps[0] !== before.implements[0]) fail(`Its usual equipment stays ${before.implements[0]}: the workouts that have it rely on that.`);
    for (const i of usedImplements) if (!imps.includes(i as Implement)) fail(`Workouts already use it with ${i}, so ${i} has to stay.`);
  }
  const modality = oneOf<Modality>(input.modality, ['G', 'W', 'M'], 'a type');
  const held = imps.includes('dumbbell') || imps.includes('kettlebell');
  const dumbbells = held && input.dumbbells ? oneOf(input.dumbbells, ['one', 'one-in-both-hands'] as const, 'how the dumbbells are held') : undefined;
  if (!MOVEMENT_PATTERNS.some(([p]) => p === input.pattern) && input.pattern !== before?.pattern) fail('Choose what kind of movement it is.');

  const old = before?.facts;
  const warm = input.warmUp.map((w) => text(w, 200, 'The warm-up line'));
  const warmUp = old?.warmUp?.length ? old.warmUp.map((w, i) => ({ ...w, text: warm[i] || w.text })) : warm[0] ? [{ drill: before?.id ?? movementId(name), text: warm[0] }] : undefined;
  const extra = input.extra.map((e) => oneOf(e, EXTRA_EQUIPMENT, 'the extra equipment from the list'));
  const needs: NonNullable<PlannerFacts['needs']> = [...(old?.needs ?? []).filter((n) => n.when || (extra as string[]).includes(n.equipment) || !EXTRA_EQUIPMENT.includes(n.equipment))];
  for (const e of extra) if (!needs.some((n) => !n.when && n.equipment === e)) needs.push({ equipment: e });

  let home: HomeVersion[] | undefined = old?.home;
  // Sent back as it was: keep the record's own, which can say more than the form shows (seconds instead of reps).
  const now = home?.length === 1 && home[0]!.to !== 'same' ? home[0]! : undefined;
  const asBefore = !!now && keyOf(now.to as MovementRef) === input.homeKey && (now.times ?? 1) === (input.homeTimes ?? 1);
  if (input.homeKey === null) home = undefined;
  else if (input.homeKey !== undefined && !asBefore) {
    const to = refOfKey(input.homeKey);
    if (!FAMILY_BY_ID[to.family]) fail('Choose the home version from the list.');
    if (before && keyOf(to) === before.id) fail("A movement can't be its own home version. Choose \"no swap\" instead.");
    const times = number(input.homeTimes, 20, 'The number of reps in the home version');
    home = [{ to, ...(times && times !== 1 ? { times } : {}), ...(FAMILY_BY_ID[to.family]!.unit === 'time' ? { seconds: 30 } : {}) }];
  }

  const secPerRep = number(input.secPerRep, 120, 'Seconds per rep'), secPerMeter = number(input.secPerMeter, 60, 'Seconds per metre'), secPerCalorie = number(input.secPerCalorie, 60, 'Seconds per calorie');
  const facts: PlannerFacts = {
    mainStress: old?.mainStress ?? '', alsoWorks: old?.alsoWorks ?? '', role: old?.role ?? 'metcon', station: old?.station ?? '',
    skill: oneOf(input.skill, ['low', 'medium', 'high'] as const, 'the skill level'), impact: oneOf(input.impact, ['low', 'medium', 'high'] as const, 'the impact'),
    easier: list(input.easier, 8, 'easier version'), harder: list(input.harder, 8, 'harder version'), ...(old?.note ? { note: old.note } : {}),
    ...(secPerRep ? { secPerRep } : {}), ...(secPerMeter ? { secPerMeter } : {}), ...(secPerCalorie ? { secPerCalorie } : {}),
    ...(input.easy ? { easy: true as const } : {}), ...(input.occasional ? { occasional: true as const } : {}), ...(input.overhead ? { overhead: true as const } : {}),
    ...(old?.kipped ? { kipped: true as const } : {}), ...(old?.supportOnly ? { supportOnly: true as const } : {}),
    ...(dumbbells ? { dumbbells } : {}), ...(warmUp ? { warmUp } : {}), ...(needs.length ? { needs } : {}), ...(home ? { home } : {}),
  };
  const instructions = input.instructions?.trim();
  if (instructions && instructions.length > 2000) fail('The instructions are too long (at most 2,000 characters).');
  const spellings = list(input.spellings, 30, 'spelling');
  for (const s of spellings) if (!/[a-z]{2}/i.test(s)) fail(`"${s}" is too short to be a spelling.`);

  const base: Family = before ? { ...before } : { id: movementId(name), name, modality, pattern: input.pattern, implements: imps, unit: 'reps', match: [], own: true };
  const out: Family = {
    ...base, modality, pattern: input.pattern, implements: imps, facts,
    unit: oneOf(input.unit, ['reps', 'time', 'distance', 'calories', 'distance-or-calories'] as const, 'how it is counted'),
    // A renamed movement whose plain form has its own name (Dip shows as Ring Dip) changes that one.
    ...(before?.baseName ? { baseName: name } : { name }),
  };
  // A movement held in the hands can be written with one arm, unless both hands hold one weight.
  if (!before && held && !dumbbells) out.count = ['double', 'single', 'alternating'];
  delete out.spellings; delete out.instructions;
  if (spellings.length) out.spellings = spellings;
  if (instructions) out.instructions = instructions;
  return out;
}
