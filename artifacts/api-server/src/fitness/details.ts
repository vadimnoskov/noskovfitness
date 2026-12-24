/**
 * How much of a workout's extras Today shows (decision 0045): the warm-up, the stimulus ("how it should feel") and the
 * plan (coach notes: last time, targets, warm-up sets). Each is 'full', 'simple' or 'off'.
 *
 * Who decides, first match wins: the member's own choice (app Profile), the coach's choice for that person (console
 * Members), the program's default (console Settings; a challenge is its own program), then the track's default: the
 * family's full program shows everything; Minimal Equipment and challenges show a simple warm-up, a simple stimulus
 * and no plan.
 *
 * The server trims before sending, so the phone only hides what comes back empty.
 */
import { sql } from '@workspace/fitness-db';
import { parseNoteText } from '@workspace/fitness-core';
import type { AppStimulus } from '@workspace/api-zod';
import { InputError } from './logging';
import { programOfAthlete } from './data';
import { daysAheadOf } from './ahead';

export type DetailLevel = 'full' | 'simple' | 'off';
export type DetailLevels = { warmUp: DetailLevel; stimulus: DetailLevel; plan: DetailLevel };
export type DetailPartial = Partial<DetailLevels>;
const KEYS = ['warmUp', 'stimulus', 'plan'] as const;
const LEVELS: DetailLevel[] = ['full', 'simple', 'off'];

const FULL: DetailLevels = { warmUp: 'full', stimulus: 'full', plan: 'full' };
const HOME: DetailLevels = { warmUp: 'simple', stimulus: 'simple', plan: 'off' };
/** The default for a program that has none saved: everything for the full track, the short version at home. */
export const trackDefault = (track: string | null | undefined): DetailLevels => (track && track !== 'full' ? HOME : FULL);

/** Keeps only known keys and levels; an empty result is null. */
export function cleanPartial(x: unknown): DetailPartial | null {
  if (!x || typeof x !== 'object') return null;
  const out: DetailPartial = {};
  for (const k of KEYS) { const v = (x as Record<string, unknown>)[k]; if (LEVELS.includes(v as DetailLevel)) out[k] = v as DetailLevel; }
  return Object.keys(out).length ? out : null;
}
const merge = (...layers: (DetailPartial | null | undefined)[]): DetailLevels => {
  const out = { ...FULL };
  for (const k of KEYS) { const hit = layers.find((l) => l?.[k]); if (hit) out[k] = hit[k]!; }
  return out;
};

async function programDefaults(groupId: string): Promise<DetailLevels> {
  const [g] = await sql`SELECT track, detail_defaults FROM groups WHERE id = ${groupId}`;
  return merge(cleanPartial(g?.detail_defaults), trackDefault(g?.track as string | undefined));
}
async function prefsOf(athleteId: string): Promise<{ coach: DetailPartial | null; member: DetailPartial | null }> {
  const [a] = await sql`SELECT detail_prefs FROM athletes WHERE id = ${athleteId}`;
  const p = (a?.detail_prefs ?? {}) as { coach?: unknown; member?: unknown };
  return { coach: cleanPartial(p.coach), member: cleanPartial(p.member) };
}

/** What Today shows this person. */
export async function detailFor(athleteId: string, group?: string): Promise<DetailLevels> {
  const [program, prefs] = await Promise.all([programDefaults(group ?? (await programOfAthlete(athleteId))), prefsOf(athleteId)]);
  return merge(prefs.member, prefs.coach, program);
}

/** Every layer, for the app's Profile and the console's Members panel. */
export async function detailView(athleteId: string) {
  const group = await programOfAthlete(athleteId);
  const [program, prefs] = await Promise.all([programDefaults(group), prefsOf(athleteId)]);
  return { mine: prefs.member, coach: prefs.coach, program, effective: merge(prefs.member, prefs.coach, program) };
}

/** Saves the member's own choice (who = 'member') or the coach's choice for them ('coach'). A null field clears that section; null clears all. */
export async function setPrefs(athleteId: string, who: 'member' | 'coach', input: Record<string, DetailLevel | null | undefined> | null) {
  const prefs = await prefsOf(athleteId);
  let next: DetailPartial | null = null;
  if (input) {
    const cur: Record<string, DetailLevel> = { ...(prefs[who] ?? {}) };
    for (const k of KEYS) {
      if (!(k in input)) continue;
      const v = input[k];
      if (v === null || v === undefined) delete cur[k];
      else if (LEVELS.includes(v)) cur[k] = v;
      else throw new InputError('Choose Full, Simple or Off.');
    }
    next = cleanPartial(cur);
  }
  const value = { coach: who === 'coach' ? next : prefs.coach, member: who === 'member' ? next : prefs.member };
  await sql`UPDATE athletes SET detail_prefs = ${value.coach || value.member ? sql.json(value as never) : null} WHERE id = ${athleteId}`;
  return detailView(athleteId);
}

/** Console: every program with its defaults (saved, and what applies). */
export async function programList() {
  const rows = await sql`SELECT g.id, g.name, g.track, g.detail_defaults, g.days_ahead, EXISTS (SELECT 1 FROM challenges c WHERE c.group_id = g.id) AS challenge FROM groups g ORDER BY (g.track = 'full') DESC, g.name`;
  return { programs: rows.map((g) => ({ id: g.id as string, name: g.name as string, track: g.track as string, challenge: !!g.challenge, daysAhead: daysAheadOf(g.days_ahead as number | null, g.track as string),
    saved: cleanPartial(g.detail_defaults), defaults: merge(cleanPartial(g.detail_defaults), trackDefault(g.track as string)) })) };
}
export async function setProgramDefaults(groupId: string, input: Record<string, DetailLevel | null | undefined>) {
  const [g] = await sql`SELECT detail_defaults FROM groups WHERE id = ${groupId}`;
  if (!g) throw new InputError('Program not found.', 404);
  const cur: Record<string, DetailLevel> = { ...(cleanPartial(g.detail_defaults) ?? {}) };
  for (const k of KEYS) {
    if (!(k in input)) continue;
    const v = input[k];
    if (v === null || v === undefined) delete cur[k]; else if (LEVELS.includes(v)) cur[k] = v; else throw new InputError('Choose Full, Simple or Off.');
  }
  const next = cleanPartial(cur);
  await sql`UPDATE groups SET detail_defaults = ${next ? sql.json(next as never) : null} WHERE id = ${groupId}`;
  return programList();
}

// ---------- trimming what Today sends ----------

/** Warm-up headings that only the full version keeps (the skill block, the L2 complex, the primer, skill practice). */
const EXTRA = /^(skill|complex|primer|skill practice)$/i;

/**
 * The warm-up text at a level. Simple keeps General and Specific, drops the rest, and shortens the time to about 8 minutes
 * or less. Works on the coach's edited text too (same small format: heading lines, "- " items).
 */
export function warmUpAt(text: string, minutes: number, level: DetailLevel): { text: string; minutes: number } {
  if (level === 'off') return { text: '', minutes: 0 };
  if (level === 'full' || !text.trim()) return { text, minutes };
  // A block without a heading (notes after a skill's items) belongs to the heading above it.
  let skipping = false;
  const blocks = parseNoteText(text).filter((b) => { if (b.heading) skipping = EXTRA.test(b.heading); return !skipping; });
  const out = blocks.flatMap((b) => [...(b.heading ? [b.heading] : []), ...b.paragraphs, ...b.items.map((i) => `- ${i}`)]);
  return { text: out.join('\n'), minutes: Math.min(minutes, 8) };
}

type Stim = AppStimulus | null;
/** The stimulus at a level. Simple is one line: how it should feel and about how long. */
export function stimulusAt(s: Stim, level: DetailLevel, effort: string | null): Stim {
  if (level === 'off' || !s) return null;
  if (level === 'full') return s;
  const lo = s.window ? Math.max(1, Math.round(s.window.min)) : 0, hi = s.window ? Math.max(1, Math.round(s.window.max)) : 0;
  const time = s.window ? (lo === hi ? `about ${hi} minutes` : `about ${lo} to ${hi} minutes`) : '';
  const lead = effort ?? s.intent.split(/(?<=[.:])\s/)[0]!.replace(/[.:]$/, '');
  return { intent: time ? `${lead}, ${time}.` : `${lead}.`, window: null, rounds: null, checkpoints: [], scaleIf: null };
}

/** The plan (coach notes) at a level. Simple keeps the goal for today: the target or aim line, else the first note. */
export function planAt(tips: string[], level: DetailLevel): string[] {
  if (level === 'off') return [];
  if (level === 'full' || tips.length <= 1) return tips;
  const goal = tips.find((t) => /^(target|aim|working sets)\b/i.test(t) || /\baim (for|to)\b/i.test(t));
  return [goal ?? tips[0]!];
}
