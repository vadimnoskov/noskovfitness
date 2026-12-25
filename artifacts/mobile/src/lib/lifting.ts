/**
 * Heavy days on the phone (decision 0062): what the rest clock, the log and the comparison share. Pure code, tested in
 * lib/fitness-core/test/lifting.test.ts. The plan (which sets to do) comes from the server in `log.lift`.
 */
import type { AppLiftPlan, LiftSet } from '@workspace/api-zod';

export const clockText = (sec: number) => {
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
};
const top = (loads: number[]) => (loads.length ? Math.max(...loads) : undefined);

/** The heavy sets made, in order (no warm-ups, no misses). */
export const madeHeavy = (sets: LiftSet[]) => sets.filter((s) => !s.warmUp && !s.missed);

/** The heavy set to do now, as an index into the plan. A missed set is tried again, except on the clock, which moves on. */
export const planIndex = (plan: AppLiftPlan, sets: LiftSet[]) => (plan.kind === 'clock' ? sets.filter((s) => !s.warmUp).length : madeHeavy(sets).length);

/** The score a list of sets gives: a max = the heaviest made for at least the reps it asks; sets = one weight per heavy set. */
export function loadsOf(plan: AppLiftPlan, sets: LiftSet[]): number[] {
  if (plan.kind !== 'max') return madeHeavy(sets).map((s) => s.load);
  const best = top(madeHeavy(sets).filter((s) => s.reps >= (plan.maxReps ?? 1)).map((s) => s.load));
  return best === undefined ? [] : [best];
}

/** "45 × 10", "275 × 1". */
export const setText = (s: LiftSet) => `${s.load} × ${s.reps}`;

/** Sets as someone types them: "45x10, 95x5, 255, 275 missed". One rep is left out when that is what a bare weight means. */
export const setsToText = (sets: LiftSet[], bareReps: number, missed = 'missed') =>
  sets.map((s) => `${s.load}${s.reps === bareReps ? '' : `x${s.reps}`}${s.missed ? ` ${missed}` : ''}`).join(', ');

const MISS = /^(missed|miss|fail|failed|мимо|промах|не|взял|взяла)$/i;
const UNIT = /^(lb|lbs|kg|кг|фунтов|reps?|раз|раза)\.?$/i;

/**
 * Read typed sets. Commas, new lines or spaces between them; a bare weight means `bareReps` reps. `bad` holds what
 * couldn't be read, so the person can fix it.
 */
export function readSets(text: string, bareReps: number): { sets: LiftSet[]; bad: string[] } {
  const sets: LiftSet[] = [], bad: string[] = [];
  const clean = text.replace(/(\d)\s*[x×х*]\s*(?=\d)/gi, '$1x').replace(/(^|[\s,;])(\d{2,3}),(5)(?=[\sx,;]|$)/g, '$1$2.$3');
  for (const word of clean.split(/[\s,;]+/).filter(Boolean)) {
    const m = word.match(/^(\d{1,4}(?:\.\d+)?)(?:lbs?|kg|кг)?(?:x(\d{1,3}))?$/i);
    const last = sets[sets.length - 1];
    if (m) sets.push({ load: Number(m[1]), reps: m[2] ? Number(m[2]) : bareReps });
    else if (MISS.test(word) && last) last.missed = true;
    else if (!(UNIT.test(word) && last)) bad.push(word);
  }
  return { sets, bad };
}

/** Typed sets with the rests that were recorded: the same number of sets keeps them all, otherwise those that didn't change. */
export function withRests(typed: LiftSet[], recorded: LiftSet[]): LiftSet[] {
  const same = typed.length === recorded.length;
  return typed.map((s, i) => {
    const r = recorded[i];
    if (!r || (!same && (r.load !== s.load || r.reps !== s.reps))) return s;
    return { ...s, ...(r.restSec !== undefined ? { restSec: r.restSec } : {}), ...(r.lift ? { lift: r.lift } : {}) };
  });
}

/**
 * The sets to save for a day of prescribed sets: the warm-ups, then the heavy sets with the weights in the log's boxes
 * (one per heavy set). Recorded misses and rests stay. Nothing when no warm-up was written and nothing was recorded.
 */
export function mergeSets(plan: AppLiftPlan, warm: LiftSet[], recorded: LiftSet[], boxes: (number | undefined)[]): LiftSet[] {
  if (!warm.length && !recorded.length) return [];
  let k = 0;
  const heavy: LiftSet[] = [];
  for (const s of recorded.filter((x) => !x.warmUp)) {
    if (s.missed) { heavy.push(s); continue; }
    const load = boxes[k++];
    if (load !== undefined) heavy.push({ ...s, load });
  }
  for (; k < boxes.length; k++) {
    const p = plan.sets[k];
    if (boxes[k] !== undefined) heavy.push({ load: boxes[k]!, reps: p?.reps ?? 1, ...(p?.lift ? { lift: p.lift } : {}) });
  }
  const all = [...warm.map((s) => ({ ...s, warmUp: true })), ...heavy];
  return all.map((s, i) => ({ s, i })).sort((a, b) => (a.s.lift ?? 0) - (b.s.lift ?? 0) || a.i - b.i).map((x) => x.s);
}

/** What one heavy day looked like, for the comparison. */
export function liftFacts(sets: LiftSet[]) {
  const made = sets.filter((s) => !s.missed);
  const best = top(made.map((s) => s.load)) ?? 0;
  const at = sets.findIndex((s) => !s.missed && s.load === best);
  // The rests before the three sets that end with the heaviest one.
  const near = sets.slice(Math.max(0, at - 2), at + 1).map((s) => s.restSec).filter((x): x is number => x !== undefined);
  const before = made.slice(0, made.findIndex((s) => s.load === best)).pop();
  return {
    top: best, count: sets.length, misses: sets.filter((s) => s.missed).length,
    totalSec: sets.some((s) => s.restSec !== undefined) ? sets.reduce((a, s) => a + (s.restSec ?? 0), 0) : null,
    nearRestSec: near.length ? Math.round(near.reduce((a, x) => a + x, 0) / near.length) : null,
    lastJump: before ? Math.round((best - before.load) * 10) / 10 : null,
  };
}
