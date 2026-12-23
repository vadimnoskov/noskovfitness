/**
 * Tracks (Phase 8). A program, or one athlete, follows a track:
 *  - 'full': the workouts as written, at whatever equipment the location has;
 *  - 'dumbbell': the same methodology with minimal equipment. Barbell and kettlebell movements become their dumbbell
 *    versions where one exists (a barbell thruster → a pair of dumbbells; a kettlebell swing → one dumbbell), at the
 *    common dumbbell Rx of 50/35 lb per hand (coach, 2026-11-29); each person's learned or coach weights and the
 *    location's dumbbells then adjust it as for any workout. Heavy days and max lifts keep no Rx: the load is the
 *    person's own. A workout with a barbell or kettlebell movement that has no dumbbell version is not converted, and
 *    everything else (pull-up bar, box, rower …) still has to exist at the location.
 */
import type { Workout, MovementPrescription } from '../model/types';
import { FAMILY_BY_ID } from '../movements/catalog';
import { canonical } from '../movements/resolver';

export type Track = 'full' | 'dumbbell' | 'minimal';
export const TRACKS: { key: Track; name: string; note: string }[] = [
  { key: 'full', name: 'Full equipment', note: 'Workouts as written, at what the location has.' },
  { key: 'dumbbell', name: 'Dumbbell', note: 'The same methodology with minimal equipment: barbell and kettlebell movements as dumbbell versions, 50/35 lb per hand.' },
  { key: 'minimal', name: 'Minimal equipment (follows the family)', note: 'Each family day as its home version: light dumbbells, running, no high-skill gymnastics; heavy days as slow sets (see minimal.ts).' },
];
export const DB_RX = { male: 50, female: 35, unit: 'lb' as const };

const isLoadedBy = (m: MovementPrescription, imps: string[]) => {
  const imp = m.movement.implement ?? FAMILY_BY_ID[m.movement.family]?.implements[0];
  return !!imp && imps.includes(imp);
};

/** The dumbbell version of a movement, or undefined when it has none. Movements without a barbell or kettlebell stay. */
export function dumbbellMovement(m: MovementPrescription, heavy: boolean): MovementPrescription | undefined {
  if (!isLoadedBy(m, ['barbell', 'kettlebell'])) return m;
  const fam = FAMILY_BY_ID[m.movement.family];
  if (!fam?.implements.includes('dumbbell')) return undefined;
  const { count: _c, ...ref } = m.movement;
  // A swing or goblet squat holds one dumbbell in both hands: not a single-arm movement.
  const count = fam.facts?.dumbbells === 'one-in-both-hands' ? undefined : fam.facts?.dumbbells || m.movement.count === 'single' ? 'single' as const : m.movement.count ?? 'double' as const;
  const { load: _old, ...rest } = m;
  return {
    ...rest,
    movement: canonical({ ...ref, implement: 'dumbbell', ...(count ? { count } : {}) }),
    // 50/35 per hand, or the heaviest pair the location has when that is lighter (coach, 2026-11-29).
    ...(heavy ? {} : { load: { ...DB_RX, upTo: true } }),
  };
}

/** The dumbbell version of a workout, or undefined when a movement can't be done with dumbbells (or nothing changes). */
export function toDumbbell(w: Workout, heavy = w.structure.kind === 'sets' || (w.structure.kind === 'max' && w.structure.what === 'load')): Workout | undefined {
  const movements: MovementPrescription[] = [];
  let changed = false;
  for (const m of w.movements) {
    const d = dumbbellMovement(m, heavy);
    if (!d) return undefined;
    if (d !== m) changed = true;
    movements.push(d);
  }
  if (!changed) return undefined;
  return { ...w, name: w.name ? `${w.name} (dumbbell version)` : undefined, movements };
}

/** Whether a workout already suits the dumbbell track as written (no barbell or kettlebell). */
export const dumbbellReady = (w: Workout) => w.movements.every((m) => !isLoadedBy(m, ['barbell', 'kettlebell']));
