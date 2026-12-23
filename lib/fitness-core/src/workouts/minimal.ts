/**
 * The minimal-equipment track (coach, 2026-12-10). It follows the family's program day by day: each workout becomes
 * its version for a home with a few pairs of light dumbbells (often 5, 10 and 15 lb), room to run and maybe a jump
 * rope, and no high-skill gymnastics. Same day, same time domain and the same pattern of stress where possible:
 *  - barbell, kettlebell, medicine ball and sandbag movements → their dumbbell versions, Rx 25/15 lb per hand or the
 *    heaviest pair the person has;
 *  - pulling from a bar or rings → dumbbell bent-over rows; handstand push-ups → dumbbell strict presses; toes-to-bar
 *    and knees-to-elbows → sit-ups; box jumps → jump squats; pistols → lunges; dips → push-ups; and so on;
 *  - rowers, bikes and ski ergs → running; double-unders → single-unders (or jumping jacks without a rope);
 *  - heavy days can't go heavy with light dumbbells, so they become slow sets: lower for about 4 seconds, pause for 2,
 *    then stand or press up fast (time under tension). Singles and doubles become sets of 5.
 * A movement with no reasonable home version makes the whole workout unconvertible (the planner then tries the
 * family day's alternatives).
 */
import type { Workout, MovementPrescription, Load, Structure } from '../model/types';
import type { HomeVersion, Implement } from '../movements/catalog';
import { FAMILY_BY_ID, fits } from '../movements/catalog';
import { nameOf, canonical, type MovementRef } from '../movements/resolver';

export const MIN_RX: Load = { male: 25, female: 15, unit: 'lb', upTo: true };
/** How a slow set is written for people who won't read "@42X1". */
export const SLOW_TEXT = 'slow: about 4 seconds down, 2-second pause, then up fast';

export interface MinimalOptions { jumpRope?: boolean }
export interface MinimalVersion { workout: Workout; changes: string[] }

const LOADED: Implement[] = ['barbell', 'kettlebell', 'medball', 'sandbag', 'plate', 'dumbbell'];
const round = (x: number, step: number) => Math.max(step, Math.round(x / step) * step);

function implementOf(m: MovementPrescription): Implement | undefined {
  return m.movement.implement ?? FAMILY_BY_ID[m.movement.family]?.implements[0];
}

/** A copy of a movement reference with its parts in one fixed order (the database keeps its own), so equal workouts read as equal text. */
const REF_ORDER = ['family', 'implement', 'count', 'position', 'start', 'receive', 'style', 'variant'] as const;
const refOf = (ref: MovementRef) => { const r = canonical(ref); return Object.fromEntries(REF_ORDER.filter((k) => r[k]).map((k) => [k, r[k]])) as unknown as MovementRef; };

/** A whole new movement for an old one, with its amount scaled (reps × k, or the same time or distance). */
function swap(m: MovementPrescription, to: MovementRef, k = 1): MovementPrescription {
  const out: MovementPrescription = { movement: to };
  if (m.reps) out.reps = Math.max(1, Math.round(m.reps * k));
  if (m.seconds) out.seconds = m.seconds;
  if (m.distanceM) out.distanceM = m.distanceM;
  if (m.calories && !m.reps) out.reps = Math.max(1, Math.round(m.calories * k));
  if (m.params?.unbroken) out.params = { unbroken: true };
  if (to.implement === 'dumbbell') out.load = MIN_RX;
  return out;
}

/** A replacement run (or other distance) for a machine or swimming, roughly the same time. */
function asDistance(m: MovementPrescription, h: HomeVersion, to: MovementRef): MovementPrescription {
  const perCal = h.metersPerCalorie ?? 15;
  const out: MovementPrescription = { movement: to };
  if (m.distanceM) { const d = m.distanceM * (h.metersPerMeter ?? 1); out.distanceM = round(d, d >= 1000 ? 100 : 50); }
  else if (m.calories) out.distanceM = round(m.calories * perCal, 50);
  else if (m.seconds) out.seconds = m.seconds;
  else if (m.reps) out.distanceM = round(m.reps * perCal, 50);
  return out;
}

/** The home version of one movement; undefined when there is none. `heavy`: a strength day (slow sets, own load). */
export function minimalMovement(m: MovementPrescription, heavy: boolean, opts: MinimalOptions = {}): MovementPrescription | undefined {
  const f = m.movement.family;
  const fam = FAMILY_BY_ID[f];
  if (!fam) return undefined;
  const imp = implementOf(m);
  // The movement's own home version, when it has one.
  const home = fam.facts?.home?.find((h) => fits(h.when, m, opts.jumpRope ? ['jump-rope'] : []));
  if (home) {
    if (home.to === 'same') return m;
    if (home.metersPerMeter || home.metersPerCalorie) return asDistance(m, home, refOf(home.to));
    const out = swap(home.seconds ? { ...m, seconds: m.seconds ?? home.seconds } : m, refOf(home.to), home.times);
    // A weightlifting movement stays one: on a heavy day its stand-in is a slow set. Rows for pull-ups are not.
    const held = implementOf(out);
    return fam.modality === 'W' && held && LOADED.includes(held) ? loaded(out, heavy) : out;
  }
  if (fam.modality === 'M') return m;
  // Everything else: bodyweight stays; loaded movements become their dumbbell version.
  if (!imp || !LOADED.includes(imp)) {
    if (m.movement.implement && !fam.implements.includes('bodyweight') && fam.implements.some((i) => !LOADED.includes(i))) return undefined;
    return m;
  }
  if (!fam.implements.includes('dumbbell')) return undefined;
  const { position: _p, ...ref } = m.movement;
  const count = fam.facts?.dumbbells || m.movement.count === 'single' ? 'single' : m.movement.count === 'alternating' ? 'alternating' : 'double';
  const { count: _c, ...noCount } = ref;
  const carried = fam.pattern === 'carry' ? { position: m.movement.position ?? 'farmers' } : {};
  return loaded(swap(m, fam.facts?.dumbbells === 'one-in-both-hands' ? { ...noCount, implement: 'dumbbell' } : canonical({ ...ref, implement: 'dumbbell', count, ...carried })), heavy);
}

/** Loads for a converted dumbbell movement: the light Rx, or on a heavy day the person's own load and a slow tempo. */
function loaded(m: MovementPrescription, heavy: boolean): MovementPrescription {
  if (!heavy) return { ...m, load: MIN_RX };
  const { load: _l, ...rest } = m;
  return { ...rest, params: { ...m.params, slow: true } };
}

/** Heavy-day structures: singles, doubles and max lifts become slow sets of 5. */
function minimalStructure(s: Structure): Structure {
  if (s.kind === 'sets') return { ...s, scheme: s.scheme.map((r) => Math.max(5, r)) };
  if (s.kind === 'max' && s.what === 'load') return { kind: 'sets', scheme: [5, 5, 5, 5, 5] };
  return s;
}

const isHeavy = (w: Workout) => w.structure.kind === 'sets' || (w.structure.kind === 'max' && w.structure.what === 'load');

/** The minimal-equipment version of a workout and what changed, or undefined when a movement has no home version. */
export function toMinimal(w: Workout, opts: MinimalOptions = {}): MinimalVersion | undefined {
  const heavy = isHeavy(w);
  const changes: string[] = [];
  const movements: MovementPrescription[] = [];
  for (const m of w.movements) {
    const v = minimalMovement(m, heavy, opts);
    if (!v) return undefined;
    // Same movement on a heavy day: still a slow set with the person's own load.
    const out = heavy && v === m && m.load ? loaded(m, true) : v;
    const from = nameOf(m.movement), to = nameOf(out.movement);
    // A new name for the same thing ("Single-arm Dumbbell Snatch" → "Dumbbell Snatch") is not a change.
    const same = m.movement.family === out.movement.family && implementOf(m) === implementOf(out);
    if (from !== to && !same) {
      const k = m.reps && out.reps && out.reps !== m.reps ? ` (×${+(out.reps / m.reps).toFixed(1)} reps)` : '';
      const d = m.distanceM && out.distanceM && out.distanceM !== m.distanceM ? ` (${out.distanceM} m for ${m.distanceM} m)` : m.calories && out.distanceM ? ` (${out.distanceM} m for ${m.calories} cal)` : '';
      const line = `${from} → ${to}${k}${d}`;
      if (!changes.includes(line)) changes.push(line);
    }
    movements.push(out);
  }
  const structure = heavy ? minimalStructure(w.structure) : w.structure;
  // A name that says what was swapped away ("Row 2 km TT" now a run) would mislead: name it after what it is.
  const gone = w.movements.filter((m, i) => m.movement.family !== movements[i]!.movement.family).map((m) => FAMILY_BY_ID[m.movement.family]?.name ?? m.movement.family);
  const misleading = !!w.name && gone.some((g) => new RegExp(`\\b${g.split(/[\s-]/)[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(w.name!));
  const one = movements.length === 1 ? movements[0]! : undefined;
  const dist = (d: number) => (d >= 1000 && d % 100 === 0 ? `${d / 1000} km` : `${d} m`);
  const name = !w.name ? undefined
    : !misleading ? `${w.name} (minimal equipment)`
    : one && (one.distanceM || one.seconds) ? `${nameOf(one.movement)} ${one.distanceM ? dist(one.distanceM) : `${Math.round(one.seconds! / 60)} min`}${/\bTT$/.test(w.name) ? ' TT' : ''}`
    : undefined;
  if (heavy) for (const [i, m] of movements.entries()) if (m.sets) movements[i] = { ...m, sets: m.sets.map((r) => Math.max(5, r)) };
  if (heavy) changes.push(`Heavy day as slow sets (${SLOW_TEXT}) with the heaviest dumbbells that allow good form`);
  else if (movements.some((m) => m.load === MIN_RX)) changes.push(`Dumbbells: ${MIN_RX.male}/${MIN_RX.female} lb per hand, or the heaviest pair you have`);
  return {
    workout: { ...w, structure, movements, scoreType: heavy ? 'load' : w.scoreType, name, originalText: undefined, benchmark: undefined },
    changes,
  };
}
