/**
 * How long a workout takes a fit, experienced athlete at the standard Rx: an estimate for workouts nobody has logged,
 * so the engine can tell a 4-minute sprint from a 30-minute chipper. Fixed-time formats (AMRAP, EMOM, Tabata) are
 * exact; strength sets are not estimated (they are "short" by definition).
 *
 * The per-rep and pace numbers are each movement's own facts (secPerRep, secPerMeter, secPerCalorie), deliberately simple; ESTIMATE_SCALE is calibrated on our own logged results.
 */
import type { Workout, MovementPrescription } from '../model/types';
import { FAMILY_BY_ID, factsOf } from '../movements/catalog';

const TRANSITION_SEC = 4;
/**
 * Calibrated on 1,115 of the coach's logged Rx timed results (median actual / table estimate = 1.21), after the
 * expanded-scheme fix. With it: 75% of estimates within ×1.5 of the actual time, 90% within ×2, 70% in the same time
 * domain. Re-run with `pnpm --filter @workspace/fitness-db run calibrate:estimate` and update these lines, TAGS_VERSION
 * and MANUAL.md 4.4 if they move.
 */
export const ESTIMATE_SCALE = 1.21;

function movementSec(m: MovementPrescription, schemeReps?: number): number {
  const f = m.movement.family, facts = factsOf(f);
  if (m.distanceM) return m.distanceM * (facts?.secPerMeter ?? 0.5);
  if (m.calories) return m.calories * (facts?.secPerCalorie ?? 4);
  if (m.seconds && !m.reps) return m.seconds;
  const reps = m.reps ?? schemeReps ?? (FAMILY_BY_ID[f]?.modality === 'M' ? 0 : 10);
  let per = facts?.secPerRep ?? (FAMILY_BY_ID[f]?.modality === 'G' ? 2.2 : 3.0);
  // Heavier than usual loads slow each rep (rough: +1% per lb above a moderate load for barbell lifts).
  const lb = m.load?.male !== undefined ? (m.load.unit === 'kg' ? m.load.male * 2.20462 : m.load.male) : undefined;
  if (lb && (m.movement.implement ?? FAMILY_BY_ID[f]?.implements[0]) === 'barbell') per *= 1 + Math.max(0, lb - 135) / 100;
  return reps * per + (m.seconds ?? 0);
}

/**
 * Estimated minutes of work, or undefined when it doesn't apply (strength sets, maxes, skill practice).
 * `scale` is for calibration only (pass 1 to get the raw table estimate).
 */
export function estimateMinutes(w: Workout, scale = ESTIMATE_SCALE): number | undefined {
  const s = w.structure;
  if (s.kind === 'amrap' || s.kind === 'emom' || s.kind === 'skill-practice') return s.minutes || undefined;
  if (s.kind === 'tabata') return 4 * (s.rounds ?? 1);
  if (s.kind === 'sets' || s.kind === 'max') return undefined;
  if (!w.movements.length) return undefined;
  const scheme = 'scheme' in s && s.scheme ? s.scheme : undefined;
  let pass = 0;
  // A scheme (21-15-9 Fran) gives the reps of movements that have none. When every movement has its own reps the list
  // is already the full sequence (imports often expand "10-9-8…" into one entry per round), so the scheme is ignored.
  if (scheme && w.movements.some((m) => !m.reps && !m.distanceM && !m.calories && !m.seconds)) {
    for (const n of scheme) for (const m of w.movements) pass += movementSec(m, m.reps ? undefined : n) + TRANSITION_SEC;
  } else {
    for (const m of w.movements) pass += movementSec(m) + TRANSITION_SEC;
  }
  const rounds = s.kind === 'for-time' || s.kind === 'intervals' ? s.rounds ?? 1 : 1;
  let sec = pass * rounds;
  // Fatigue: longer efforts slow down (about +10% per doubling past 5 minutes).
  if (sec > 300) sec *= 1 + 0.1 * Math.log2(sec / 300);
  if (s.kind === 'intervals') sec += (s.restSec ?? 0) * Math.max(0, rounds - 1);
  let min = (sec * scale) / 60;
  if (s.kind === 'for-time' && s.capMin) min = Math.min(min, s.capMin);
  return Math.round(min * 10) / 10;
}
