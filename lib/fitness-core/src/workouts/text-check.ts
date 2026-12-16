/**
 * Text check (library review, decision 0040): does the planner's reading of a workout keep what its written text says?
 * Every number in the prescription lines of the text (reps, loads for men and women, distances, heights, times,
 * rounds) should appear somewhere in the reading. Prose lines (notes, "post time to comments", tips) are left out.
 * Distances and loads may come back converted (1,600 meters → 1.6 km, 1 mile → 1.61 km, 1.5 pood → 53 lb, 1 pood → 16 kg),
 * and wall-ball targets in feet come back in inches, so those are accepted too. A lone 1 is ignored ("1 rep", "1 ascent").
 */
import type { Workout, Structure } from '../model/types';
import { workoutLines } from './format';

export interface TextCheck { ok: boolean; missing: number[] }

const PROSE = /^(notes?\b|post\b|compare\b|calculate\b|time entire|if you|can you|for each\b|this is\b|rest as needed|scal|tip|\d+\))/i;

/** The numbers in the prescription lines of a written workout. */
export function textNumbers(text: string): number[] {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !PROSE.test(l) && l.length <= 90);
  const body = lines.join('\n').toLowerCase().replace(/(\d),(\d{3})/g, '$1$2').replace(/\b(19|20)\d\d (open|regional|games)\b.*$/gm, '');
  return (body.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
}

function structureNumbers(s: Structure): number[] {
  const out: number[] = [];
  for (const v of Object.values(s)) {
    if (typeof v === 'number') out.push(v);
    else if (Array.isArray(v)) for (const x of v) if (typeof x === 'number') out.push(x);
  }
  return out;
}

export function textCheck(text: string | null | undefined, w: Pick<Workout, 'structure' | 'movements' | 'scoreType' | 'name'>): TextCheck {
  if (!text?.trim()) return { ok: true, missing: [] };
  const reading = [...workoutLines(w as Workout, { sex: 'male' }), ...workoutLines(w as Workout, { sex: 'female' })].join('\n').toLowerCase().replace(/(\d),(\d{3})/g, '$1$2');
  const have = new Set((reading.match(/\d+(?:\.\d+)?/g) ?? []).map(Number));
  for (const n of structureNumbers(w.structure)) have.add(n);
  for (const m of w.movements) {
    for (const v of [m.reps, m.distanceM, m.calories, m.seconds, m.load?.male, m.load?.female, m.heightIn?.male, m.heightIn?.female]) if (typeof v === 'number') have.add(v);
    if (m.seconds) { have.add(m.seconds / 60); }
    if (m.sets) for (const s of m.sets) have.add(s);
  }
  if ('minutes' in w.structure && typeof w.structure.minutes === 'number') have.add(w.structure.minutes);
  const near = (n: number) => have.has(n) || have.has(n / 1000) || have.has(n * 12) || have.has(Math.round(n * 1609.34)) || have.has(Math.round(n * 1.60934 * 100) / 100)
    || [...have].some((h) => Math.abs(h - n * 1609.34) < 2 || Math.abs(h - n * 0.9144) < 1 || Math.abs(h - n * 35.27) < 2.5 || Math.abs(h - n * 16) < 1 || Math.abs(h * 60 - n) < 1);
  const missing = [...new Set(textNumbers(text).filter((n) => n > 1 && !near(n)))];
  return { ok: missing.length === 0, missing };
}
