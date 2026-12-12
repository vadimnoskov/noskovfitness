import { nameOf } from '../movements/resolver';
import { cleanTitle } from '../import/published';
import { SLOW_TEXT } from './minimal';
import type { MovementPrescription, Structure, Workout, Result } from '../model/types';

export function structureLabel(s: Structure): string {
  switch (s.kind) {
    case 'amrap': return s.minutes ? `AMRAP ${s.minutes} min` : 'AMRAP';
    case 'emom': return s.everySec && s.everySec !== 60 ? `Every ${s.everySec % 60 ? `${s.everySec} s` : `${s.everySec / 60} min`} for ${s.minutes} min` : `EMOM ${s.minutes} min`;
    case 'for-time': return s.scheme ? `${s.scheme.join('-')} for time` : s.rounds && s.rounds > 1 ? `${s.rounds} rounds for time` : 'For time';
    case 'intervals': {
      // "10 efforts" (each for time, rest as needed), "3 rounds, rest 1 min", "8 intervals, rest 2 min" (timed work).
      const rest = s.restSec ? `, rest ${s.restSec >= 60 ? (s.restSec % 60 ? `${Math.floor(s.restSec / 60)}:${String(s.restSec % 60).padStart(2, '0')}` : `${s.restSec / 60} min`) : `${s.restSec} s`}` : '';
      if (!s.workSec && s.scored === 'time') return s.restSec ? `${s.rounds} rounds${rest}` : `${s.rounds} efforts`;
      return `${s.rounds} intervals${rest}`;
    }
    case 'tabata': return 'Tabata';
    case 'sets': return s.scheme.join('-');
    case 'max': return s.what === 'load' ? 'Max load' : s.what === 'reps' ? 'Max reps' : 'Max distance';
    case 'skill-practice': return `Practice ${s.minutes} min`;
  }
}

function loadText(m: MovementPrescription, sex: 'male' | 'female'): string {
  const l = m.load;
  if (!l) return '';
  if (l.percentOf) return ` @ ${l.percentOf.pct}%`;
  const v = sex === 'female' ? l.female ?? l.male : l.male ?? l.female;
  const other = sex === 'female' ? l.male : l.female;
  if (v === undefined) return '';
  return other !== undefined && other !== v && sex === 'male' ? ` ${v}/${other} ${l.unit}` : ` ${v} ${l.unit}`;
}

export function movementLine(m: MovementPrescription, sex: 'male' | 'female' = 'male'): string {
  const name = nameOf(m.movement);
  const qty = m.calories ? `${m.calories} cal ` : m.reps ? `${m.reps} ` : '';
  const dist = m.distanceM ? (m.distanceM >= 1000 ? ` ${+(m.distanceM / 1000).toFixed(2)} km` : m.distanceM === 1609 ? ' 1 mi' : ` ${Math.round(m.distanceM)} m`) : '';
  const time = m.seconds && !m.reps && !m.calories && !m.distanceM ? ` ${m.seconds >= 60 && m.seconds % 60 === 0 ? `${m.seconds / 60} min` : `${m.seconds} s`}` : '';
  const rest = time && m.note?.startsWith('rest ') ? `, ${m.note}` : '';
  return `${qty}${m.params?.unbroken ? 'Unbroken ' : ''}${name}${dist}${time}${loadText(m, sex)}${rest}`.trim();
}

/** Compact one-line title, e.g. "AMRAP 20 min: Pull-up / Push-up / Air Squat". */
/** Display title, with brand names removed (imported names may contain them). */
export function workoutTitle(w: Pick<Workout, 'name' | 'structure' | 'movements' | 'benchmark'>): string {
  const t = rawTitle(w);
  return cleanTitle(t) || t;
}

function rawTitle(w: Pick<Workout, 'name' | 'structure' | 'movements' | 'benchmark'>): string {
  if (w.benchmark || (w.name && !/^(AMRAP|AMReps|FT|\d+x? RFT|\d+ RF|Every|Alt EMOM|EMOM|Chipper|Lifting|Complex|\d+-\d+)/i.test(w.name) && !w.name.includes(':'))) return w.name ?? '';
  // Strength and max tests are already clearly named ("Press : 2 Rep Max", "Back Squat : 5-5-5-5-5").
  if (w.name && / : (\d+ Rep Max|\d+(-\d+)+|Max Set|\d+ Reps for Time)$/i.test(w.name)) return w.name.replace(' : ', ': ');
  const seen = new Set<string>();
  const names = w.movements.map((m) => nameOf(m.movement)).filter((n) => (seen.has(n) ? false : (seen.add(n), true)));
  // Lifts with their own sets: "Strict Press 5×1, Push Press 5×3, Push Jerk 5×5".
  if (w.structure.kind === 'sets' && w.movements.some((m) => m.sets)) {
    const sch = (x: number[]) => (x.every((r) => r === x[0]) ? `${x.length}×${x[0]}` : x.join('-'));
    return w.movements.map((m) => `${nameOf(m.movement)} ${sch(m.sets ?? (w.structure as { scheme: number[] }).scheme)}`).join(', ');
  }
  if (w.structure.kind === 'sets' || w.structure.kind === 'max') return `${names.join(' + ')} ${structureLabel(w.structure)}`;
  return `${structureLabel(w.structure)}: ${names.join(' / ')}`;
}

/**
 * The lifts of a strength workout and each one's sets: one entry per lift with its own scheme ("Shoulder press 1-1-1-1-1,
 * push press 3-3-3-3-3, …"), or one entry for the workout's scheme. Undefined for anything but sets.
 */
export function liftSets(w: Pick<Workout, 'structure' | 'movements'>): { index: number; name: string; scheme: number[] }[] | undefined {
  const s = w.structure;
  if (s.kind !== 'sets') return undefined;
  if (!w.movements.some((m) => m.sets)) return [{ index: 0, name: w.movements.map((m) => nameOf(m.movement)).join(' + '), scheme: s.scheme }];
  return w.movements.flatMap((m, index) => (m.sets ? [{ index, name: nameOf(m.movement), scheme: m.sets }] : []));
}

/** A result's loads split by lift (loads are logged lift after lift), when the workout has lifts with their own sets. */
export function loadsByLift(w: Pick<Workout, 'structure' | 'movements'>, loads: number[]): { name: string; loads: number[] }[] | undefined {
  const lifts = liftSets(w);
  if (!lifts || lifts.length < 2) return undefined;
  let k = 0;
  return lifts.map((l) => { const out = { name: l.name, loads: loads.slice(k, k + l.scheme.length).filter((x) => x > 0) }; k += l.scheme.length; return out; });
}

export function scoreText(r: Pick<Result, 'score' | 'completed'>, w?: Pick<Workout, 'structure' | 'movements'>): string {
  const s = r.score;
  if (s.timeSec !== undefined) { const m = Math.floor(s.timeSec / 60), sec = Math.round(s.timeSec % 60); return `${m}:${String(sec).padStart(2, '0')}${r.completed ? '' : ' (capped)'}`; }
  if (s.rounds !== undefined) return `${s.rounds} rds${s.reps ? ` + ${s.reps}` : ''}`;
  const byLift = w && s.loads?.length ? loadsByLift(w, s.loads) : undefined;
  if (byLift) return byLift.filter((l) => l.loads.length).map((l) => `${l.name} ${Math.max(...l.loads)}`).join(' · ') + ' lb top';
  if (s.loads?.length) return s.loads.length > 1 ? `${Math.max(...s.loads)} lb top (${s.loads.join(', ')})` : `${s.loads[0]} lb`;
  if (s.reps !== undefined) return `${s.reps} reps`;
  if (s.distanceM !== undefined) return s.distanceM >= 1000 ? `${+(s.distanceM / 1000).toFixed(2)} km (${+(s.distanceM / 1609.34).toFixed(2)} mi)` : `${s.distanceM} m`;
  return 'done';
}

// ---------- Workouts as text, the way BTWB and the old main site write them ----------
//
//   21-15-9 reps, for time of:        3 rounds for time of:
//   Thruster, 95/65 lb                Run, 400 m
//   Pull-up                           21 Kettlebell Swing, 53/35 lb
//                                     12 Pull-up

const minText = (n: number) => `${n} minute${n === 1 ? '' : 's'}`;
const secText = (s: number) => (s >= 60 && s % 60 === 0 ? minText(s / 60) : s > 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} seconds`);

function loadBoth(m: MovementPrescription, sex?: 'male' | 'female'): string {
  const l = m.load;
  if (!l) return '';
  if (l.percentOf) return `${l.percentOf.pct}%`;
  if (sex) { const v = sex === 'female' ? l.female ?? l.male : l.male ?? l.female; return v === undefined ? '' : `${v} ${l.unit}`; }
  if (l.male !== undefined && l.female !== undefined && l.male !== l.female) return `${l.male}/${l.female} ${l.unit}`;
  const v = l.male ?? l.female;
  return v === undefined ? '' : `${v} ${l.unit}`;
}

/**
 * One movement line: reps first, then the name, then distance, time and load after commas ("21 Kettlebell Swing, 53/35 lb",
 * "Run, 400 m"). Without `sex` the load shows both standards (men's/women's); with it, that person's load only.
 */
export function movementText(m: MovementPrescription, sex?: 'male' | 'female'): string {
  const parts = [`${m.reps ? `${m.reps} ` : ''}${m.params?.unbroken ? 'Unbroken ' : ''}${nameOf(m.movement)}`];
  if (m.distanceM) parts.push(m.distanceM === 1609 ? '1 mile' : m.distanceM >= 1000 ? `${+(m.distanceM / 1000).toFixed(2)} km` : `${Math.round(m.distanceM)} m`);
  if (m.calories) parts.push(`${m.calories} calories`);
  if (m.seconds && !m.reps && !m.calories && !m.distanceM) parts.push(secText(m.seconds) + (m.note?.startsWith('rest ') ? `, ${m.note}` : ''));
  // A burpee over the dumbbell carries the dumbbell's weight in the data; it isn't lifted, so it isn't written.
  const load = m.movement.family === 'burpee' ? '' : loadBoth(m, sex);
  if (load) parts.push(load);
  const h = m.heightIn;
  if (h && (h.male || h.female)) parts.push(sex ? `${(sex === 'female' ? h.female ?? h.male : h.male ?? h.female)} in` : h.male && h.female && h.male !== h.female ? `${h.male}/${h.female} in` : `${h.male ?? h.female} in`);
  return parts.join(', ');
}

/** What a movement is apart from its reps (two entries are "the same movement" in a round when these match). */
const sameButReps = (m: MovementPrescription) => JSON.stringify({ ...m, reps: undefined });

/**
 * Imported workouts often list every round ("21 snatches, 21 burpees, 15 snatches, 15 burpees, …" for 21-15-9). Fold such
 * a list back into its rounds or its rep scheme. Returns undefined when it isn't a clean repetition.
 */
export function foldRounds(w: Pick<Workout, 'structure' | 'movements'>): { structure: Structure; movements: MovementPrescription[] } | undefined {
  const s = w.structure, ms = w.movements, n = ms.length;
  if (s.kind !== 'for-time' || s.scheme || (s.rounds && s.rounds > 1) || n < 2) return undefined;
  const keys = ms.map(sameButReps);
  const full = ms.map((m) => JSON.stringify(m));
  let scheme: { p: number; reps: number[] } | undefined;
  for (let p = 1; p <= n / 2; p++) {
    if (n % p) continue;
    const blocks = n / p;
    if (full.every((k, i) => k === full[i % p])) return { structure: { ...s, rounds: blocks }, movements: ms.slice(0, p) };
    if (scheme || !keys.every((k, i) => k === keys[i % p])) continue;
    // A rep scheme: one rep count per block, every movement in the block doing it, no two blocks in a row the same
    // (21-21-15-15-9-9 over two movements is 21-15-9 over four).
    const reps = Array.from({ length: blocks }, (_, b) => ms[b * p]!.reps);
    const uniform = reps.every((r, b) => r && ms.slice(b * p, b * p + p).every((m) => m.reps === r));
    if (uniform && reps.every((r, b) => b === 0 || r !== reps[b - 1])) scheme = { p, reps: reps as number[] };
  }
  if (!scheme) return undefined;
  return { structure: { ...s, scheme: scheme.reps }, movements: ms.slice(0, scheme.p).map((m) => ({ ...m, reps: undefined })) };
}

function headerOf(s: Structure): string {
  switch (s.kind) {
    case 'for-time': return s.scheme ? `${s.scheme.join('-')} reps, for time of:` : s.rounds && s.rounds > 1 ? `${s.rounds} rounds for time of:` : 'For time:';
    case 'amrap': return s.minutes ? `Complete as many rounds as possible in ${minText(s.minutes)} of:` : 'As many rounds as possible of:';
    case 'emom': return !s.everySec || s.everySec === 60 ? `Every minute on the minute for ${minText(s.minutes)}:` : `Every ${secText(s.everySec)} for ${minText(s.minutes)}:`;
    case 'intervals': {
      const detail = [s.workSec ? `${secText(s.workSec)} of work` : '', s.restSec ? `resting ${secText(s.restSec)} between rounds` : ''].filter(Boolean).join(', ');
      // "6 rounds, each for time, resting 1:30 between rounds, of:" (each round is an effort of its own).
      if (s.scored === 'time' && !s.workSec && s.restSec) return `${s.rounds} rounds, each for time, resting ${secText(s.restSec)} between rounds, of:`;
      if (detail) return `${s.rounds} rounds (${detail}) of:`;
      return s.scored === 'time' ? `${s.rounds} efforts, each for time, rest as needed between:` : `${s.rounds} rounds of:`;
    }
    case 'tabata': return s.rounds && s.rounds > 1 ? `Tabata, ${s.rounds} times:` : 'Tabata:';
    case 'sets': return `${s.scheme.join('-')}${s.restSec ? `, resting ${secText(s.restSec)} between sets` : ''}`;
    case 'max': return `${structureLabel(s)}${s.minutes ? ` in ${minText(s.minutes)}` : ''}:`;
    case 'skill-practice': return `Practice for ${minText(s.minutes)}:`;
  }
}

/**
 * The workout as lines of text, the way BTWB writes it: a header ("21-15-9 reps, for time of:", "3 rounds for time of:"),
 * one line per movement, and the time cap. Lifting sets read "Back Squat 5-5-5-5-5". Without `sex` loads show both
 * standards; `lineFor` lets a screen write each movement its own way (a person's own loads).
 */
/** The header of a strength day with several lifts. */
export const LIFTS_HEADER = 'Heaviest load for each set, lift after lift:';

export function workoutLines(w: Pick<Workout, 'structure' | 'movements'>, opts: { sex?: 'male' | 'female'; lineFor?: (m: MovementPrescription, i: number) => string } = {}): string[] {
  const folded = foldRounds(w);
  const s = folded?.structure ?? w.structure, ms = folded?.movements ?? w.movements;
  const base = opts.lineFor ?? ((m: MovementPrescription) => movementText(m, opts.sex));
  // A slow set says how to move, after the reps ("Goblet Squat 5-5-5-5-5, slow: …").
  const slow = (m: MovementPrescription) => (m.params?.slow ? `, ${SLOW_TEXT}` : '');
  // Several lifts, each with its own sets: a header first, then one line per lift.
  if (s.kind === 'sets' && ms.filter((m) => m.sets).length > 1) return [LIFTS_HEADER, ...ms.map((m, i) => (m.sets ? `${base(m, i)} ${headerOf({ ...s, scheme: m.sets })}${slow(m)}` : base(m, i)))];
  if (s.kind === 'sets') return ms.length ? ms.map((m, i) => `${base(m, i)} ${headerOf(m.sets ? { ...s, scheme: m.sets } : s)}${slow(m)}`) : [headerOf(s)];
  const out = [headerOf(s), ...ms.map((m, i) => `${base(m, i)}${slow(m)}`)];
  if (s.kind === 'for-time' && s.capMin) out.push(`Time cap: ${minText(s.capMin)}`);
  return out;
}

/**
 * The workout as copyable text: its title, then workoutLines. A workout whose amounts weren't all read (it carries
 * `originalText`, shown "as written") is copied as written, so nothing is lost.
 */
export function workoutText(w: Pick<Workout, 'name' | 'structure' | 'movements' | 'benchmark' | 'originalText'>, opts: { sex?: 'male' | 'female' } = {}): string {
  if (w.originalText?.trim()) return [workoutTitle(w), w.originalText.trim()].join('\n');
  return [workoutTitle(w), ...workoutLines(w, opts)].join('\n');
}
