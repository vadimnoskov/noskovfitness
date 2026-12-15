/**
 * Indoor versions of home-track workouts, for people who can't run outside (coach, 2026-12-15). Each run becomes a
 * short mix of "hard breathing" moves that takes about as long at an easy pace (6:00 per km): jumping jacks, toe-taps,
 * mountain climbers, and in longer pieces 5 m shuttles and light dumbbell swings. Never minutes of one movement: no
 * movement goes much past a minute before the next one starts. The mix is written in reps, so a for-time workout
 * stays for time. A workout that is only a long run becomes rounds for time of the mix (or an AMRAP when the run was
 * timed). Reps are rounded to fives.
 */
import type { Workout, MovementPrescription, Load, ScoreType } from '../model/types';
import type { MovementRef } from '../movements/resolver';
import { nameOf } from '../movements/resolver';
import type { MinimalVersion } from './minimal';

/** Seconds per metre at the easy pace the swap is sized to (6:00 per km). */
export const INDOOR_PACE = 0.36;
const SWING_LOAD: Load = { male: 20, female: 10, unit: 'lb', upTo: true };

type Kind = 'jack' | 'tap' | 'climber' | 'shuttle' | 'swing';
/** Reps (or metres for shuttles) a person keeps up for a minute without stopping, at the same easy effort. */
const PER_MIN: Record<Kind, number> = { jack: 40, tap: 50, climber: 40, shuttle: 90, swing: 20 };
const REF: Record<Kind, MovementRef> = {
  jack: { family: 'jumping-jack' }, tap: { family: 'toe-tap' }, climber: { family: 'mountain-climber' },
  shuttle: { family: 'run', variant: 'shuttle' }, swing: { family: 'kb-swing', implement: 'dumbbell' },
};
const five = (x: number) => Math.max(5, Math.round(x / 5) * 5);

function piece(kind: Kind, seconds: number): MovementPrescription {
  const amount = (PER_MIN[kind] * seconds) / 60;
  if (kind === 'shuttle') return { movement: REF.shuttle, distanceM: Math.max(20, Math.round(amount / 10) * 10) };
  return { movement: REF[kind], reps: five(amount), ...(kind === 'swing' ? { load: SWING_LOAD } : {}) };
}

/** One round of the long-run mix, about 3 minutes. */
const LONG_ROUND: [Kind, number][] = [['jack', 40], ['tap', 40], ['climber', 40], ['shuttle', 35], ['swing', 30]];
const MIX: Kind[] = LONG_ROUND.map(([k]) => k);

/**
 * The moves for a run of `seconds` inside a workout. Short runs: two or three moves. Longer: the five-move mix, once
 * per 5 minutes of running, each pass starting with a different move, so no move lasts much over a minute.
 */
export function indoorFor(seconds: number): MovementPrescription[] {
  if (seconds <= 90) return [piece('jack', seconds / 2), piece('climber', seconds / 2)];
  if (seconds <= 200) return (['jack', 'tap', 'climber'] as Kind[]).map((k) => piece(k, seconds / 3));
  const n = Math.ceil(seconds / 300);
  return Array.from({ length: n }, (_, i) => [...MIX.slice(i % 5), ...MIX.slice(0, i % 5)].map((k) => piece(k, seconds / n / MIX.length))).flat();
}


const isRun = (m: MovementPrescription) => m.movement.family === 'run' && !m.movement.variant && (!m.movement.implement || m.movement.implement === 'none');
const runSeconds = (m: MovementPrescription) => (m.seconds ? m.seconds : m.distanceM ? m.distanceM * INDOOR_PACE : 0);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const dist = (d: number) => (d >= 1000 && d % 100 === 0 ? `${d / 1000} km` : `${d} m`);

/** The indoor (no running) version of a home-track workout, or undefined when it has no run. */
export function toIndoor(w: Workout): MinimalVersion | undefined {
  const runs = w.movements.filter((m) => isRun(m) && runSeconds(m) > 0);
  if (!runs.length) return undefined;
  const base = w.name?.replace(/ \(minimal equipment\)$/, '');
  const name = base ? `${base} (indoor)` : undefined;
  const intro = 'No running: each run is a mix of moves that takes about as long at an easy pace. Keep moving from one to the next; shuttles are 5 m down and back.';
  // Only a long run (or a timed run): rounds of the long mix.
  const only = w.movements.length === 1 ? w.movements[0]! : undefined;
  const sec = only ? runSeconds(only) : 0;
  if (only && isRun(only) && sec >= 240 && (w.structure.kind === 'for-time' || w.structure.kind === 'max')) {
    const movements = LONG_ROUND.map(([k, s]) => piece(k, s));
    const timed = !!only.seconds || (w.structure.kind === 'max' && w.structure.what === 'distance');
    const minutes = Math.round((only.seconds ?? sec) / 60);
    const rounds = Math.max(2, Math.round(sec / LONG_ROUND.reduce((a, [, s]) => a + s, 0)));
    const label = only.distanceM ? `Run ${dist(only.distanceM)}` : `Run ${minutes} min`;
    return {
      workout: { ...w, name, movements, structure: timed ? { kind: 'amrap', minutes } : { kind: 'for-time', rounds }, scoreType: (timed ? 'rounds-reps' : 'time') as ScoreType, originalText: undefined, benchmark: undefined },
      changes: [intro, `${label} → ${timed ? `${minutes} min, as many rounds as you can` : `${rounds} rounds for time`} of the indoor mix (about ${clock(sec)} at an easy pace)`],
    };
  }
  const changes = [intro];
  const movements = w.movements.flatMap((m) => {
    if (!isRun(m) || !runSeconds(m)) return [m];
    const out = indoorFor(runSeconds(m));
    const what = m.distanceM ? `Run ${dist(m.distanceM)}` : `Run ${clock(m.seconds!)}`;
    const line = `${what} → ${out.map((x) => (x.reps ? `${x.reps} ${nameOf(x.movement)}` : `${nameOf(x.movement)} ${x.distanceM} m`)).join(', ')} (about ${clock(runSeconds(m))})`;
    if (!changes.includes(line)) changes.push(line);
    return out;
  });
  return { workout: { ...w, name, movements, originalText: undefined, benchmark: undefined }, changes };
}
