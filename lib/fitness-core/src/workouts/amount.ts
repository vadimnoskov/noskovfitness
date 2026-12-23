/**
 * How much work a workout is, counted the way the Level 2 Training Guide's Programming Analysis Worksheet does
 * (decision 0052): the reps of the whole workout, every round of an AMRAP included, and the metres of running, rowing
 * and other machines next to them. Its scale is the same for both: 50 / 200 reps and 800 / 3,200 m, so 16 m = 1 rep.
 */
import type { MovementPrescription, Workout } from '../model/types';
import { FAMILY_BY_ID } from '../movements/catalog';
import { estimateMinutes } from './estimate';

export const AMOUNT = {
  /** 800 m of running counts like 50 reps, 3,200 m like 200. */
  metersPerRep: 16,
  /** One lunge or crawl step. */
  metersPerStep: 0.8,
  /** What a calorie on a machine, a second of running or rowing, and a metre on a bike are in metres run or rowed. */
  metersPerCalorie: 14, metersPerSecond: 3.5, bikeRatio: 1 / 3,
  /** A timed station of reps ("1 minute of push-ups"), and a Tabata (8 × 20 seconds). */
  secondsPerRep: 2.5, repsPerTabata: 96,
  /** Building up to a max lift, and a movement whose reps the text does not give. */
  maxLiftReps: 7, unknownReps: 10,
  /** Rounds of an AMRAP are the time of one round, a little slower for the length of the piece. */
  amrapFade: 1.1,
};

export interface WorkAmount {
  reps: number;
  /** Metres run, rowed, carried or cycled (machine calories and seconds converted). */
  meters: number;
  /** Both together on the guide's scale, in reps. */
  total: number;
  /** Rounds an AMRAP is expected to take (or was logged with). */
  rounds?: number;
}

const add = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const amountRead = (m: MovementPrescription) => !!(m.reps || m.distanceM || m.calories || m.seconds);
const isBike = (family: string) => /bike/.test(family);

/** Rounds a fit athlete gets in an AMRAP, from the time estimate of one round. */
export function expectedRounds(w: Workout, minutes: number): number {
  const once = estimateMinutes({ ...w, structure: { kind: 'for-time', rounds: 1 } }) ?? 1;
  return Math.max(1, minutes / Math.max(0.2, once * AMOUNT.amrapFade));
}

export function workAmount(w: Workout, amrapRounds?: number): WorkAmount {
  const s = w.structure, n = Math.max(1, w.movements.length);
  const scheme = 'scheme' in s && s.scheme?.length ? s.scheme : undefined;
  // Movements without an amount take theirs from the scheme (21-15-9); the others then repeat once per step of it.
  const expand = !!scheme && w.movements.some((m) => !amountRead(m));
  const rounds = s.kind === 'amrap' ? amrapRounds || expectedRounds(w, s.minutes) : undefined;
  const times = rounds ?? (s.kind === 'for-time' || s.kind === 'intervals' ? s.rounds ?? 1 : s.kind === 'emom' ? Math.max(1, Math.floor(s.minutes / n)) : 1);
  let reps = 0, meters = 0;
  for (const m of w.movements) {
    const f = FAMILY_BY_ID[m.movement.family], mono = f?.modality === 'M', per = times * (expand && s.kind !== 'sets' ? scheme!.length : 1);
    if (m.sets) reps += add(m.sets);
    else if (m.distanceM) {
      if (mono) meters += m.distanceM * per * (isBike(m.movement.family) ? AMOUNT.bikeRatio : 1);
      else if (f?.pattern === 'locomotion' || m.movement.family === 'carry') meters += m.distanceM * per;
      else reps += (m.distanceM / AMOUNT.metersPerStep) * per;
    } else if (m.calories) meters += m.calories * AMOUNT.metersPerCalorie * per;
    else if (s.kind === 'tabata') reps += AMOUNT.repsPerTabata * Math.max(1, (s.rounds ?? 1) / n);
    else if (m.seconds && !m.reps) { if (mono) meters += m.seconds * AMOUNT.metersPerSecond * per; else reps += (m.seconds / AMOUNT.secondsPerRep) * per; }
    else if (m.reps) reps += m.reps * per;
    else if (scheme) reps += add(scheme) * times;
    else if (s.kind === 'max' && s.what === 'load') reps += AMOUNT.maxLiftReps;
    else if (s.kind === 'max' && s.minutes) { if (mono) meters += s.minutes * 60 * AMOUNT.metersPerSecond; else reps += (s.minutes * 60) / AMOUNT.secondsPerRep; }
    else reps += AMOUNT.unknownReps * times;
  }
  const total = reps + meters / AMOUNT.metersPerRep;
  return { reps: Math.round(reps), meters: Math.round(meters), total: Math.round(total), ...(rounds ? { rounds: Math.round(rounds * 10) / 10 } : {}) };
}
