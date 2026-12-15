/**
 * First-run questions (decision 0014): equipment (several), days a week, goals (up to 3), anything to be careful with.
 * The coach edits the wording and options in the console (stored in app_meta 'intake_questions'). Two options have a
 * fixed meaning: equipment 'outside' (a place to run or walk fast outside) and careful 'running' (no running or
 * jumping). Without the first, or with the second, Today opens the indoor version of runs (decision 0030).
 */
import { randomBytes } from 'node:crypto';
import { sql } from '@workspace/fitness-db';
import type { User } from './accounts';
import { InputError } from './logging';

export type Option = { id: string; label: string };
export type Question = { title: string; help: string; options: Option[] };
export type Questions = { equipment: Question; days: Question; goals: Question & { max: number }; careful: Question };
export type Answers = { equipment: string[]; days: number | null; goals: string[]; careful: string[]; note: string; answeredAt: string; skipped?: boolean };

/** Options whose meaning the app depends on: their label can change, they can't be removed. */
export const FIXED = { equipment: ['outside', 'none'], careful: ['running', 'none'], days: [], goals: [] } as Record<keyof Questions, string[]>;

export const DEFAULT_QUESTIONS: Questions = {
  equipment: {
    title: 'What do you have to train with?', help: 'Pick everything you have. Nothing at all is fine too.',
    options: [
      { id: 'db-light', label: 'Light dumbbells (5 to 15 lb)' }, { id: 'db-heavy', label: 'Heavier dumbbells (20 lb or more)' },
      { id: 'kb', label: 'A kettlebell' }, { id: 'band', label: 'Resistance bands' }, { id: 'rope', label: 'A jump rope' },
      { id: 'step', label: 'A sturdy step, box or bench' }, { id: 'pullup', label: 'A pull-up bar' },
      { id: 'outside', label: 'A safe place to run or walk fast outside' }, { id: 'gym', label: 'A gym' }, { id: 'none', label: 'Nothing yet' },
    ],
  },
  days: {
    title: 'How many days a week can you train?', help: 'Be honest: 3 good days beat 5 planned ones.',
    options: [2, 3, 4, 5, 6].map((n) => ({ id: String(n), label: `${n} days` })),
  },
  goals: {
    title: 'What matters most to you right now?', help: 'Pick up to 3.', max: 3,
    options: [
      { id: 'strong', label: 'Get stronger' }, { id: 'fat', label: 'Lose body fat' }, { id: 'energy', label: 'More energy' },
      { id: 'bones', label: 'Strong bones and good balance' }, { id: 'pain', label: 'Move without aches' },
      { id: 'heart', label: 'Fitter heart and lungs' }, { id: 'habit', label: 'Make exercise a habit' },
    ],
  },
  careful: {
    title: 'Anything we should be careful with?', help: 'We use this to pick easier versions. Tell us more in the note.',
    options: [
      { id: 'knees', label: 'Knees' }, { id: 'back', label: 'Lower back' }, { id: 'shoulders', label: 'Shoulders' },
      { id: 'wrists', label: 'Wrists' }, { id: 'hips', label: 'Hips' }, { id: 'pelvic', label: 'Pelvic floor' },
      { id: 'running', label: 'No running or jumping' }, { id: 'none', label: 'Nothing, all good' },
    ],
  },
};

const KEYS = ['equipment', 'days', 'goals', 'careful'] as const;

export async function questions(): Promise<Questions> {
  const [r] = await sql`SELECT value FROM app_meta WHERE key = 'intake_questions'`;
  if (!r) return DEFAULT_QUESTIONS;
  try {
    const saved = JSON.parse(r.value as string) as Partial<Questions>;
    return Object.fromEntries(KEYS.map((k) => [k, { ...DEFAULT_QUESTIONS[k], ...(saved[k] ?? {}) }])) as Questions;
  } catch { return DEFAULT_QUESTIONS; }
}

/** The coach's edit of the wording and options. Fixed options stay; new options get an id. */
export async function saveQuestions(user: User, next: Questions): Promise<Questions> {
  if (!user.isCoach) throw new InputError('Only the head coach can change the questions.', 403);
  const clean = {} as Questions;
  for (const k of KEYS) {
    const q = next[k];
    if (!q?.title?.trim()) throw new InputError('Every question needs a title.');
    const seen = new Set<string>();
    const options = (q.options ?? []).map((o) => ({ id: (o.id || '').trim() || `o-${randomBytes(3).toString('hex')}`, label: (o.label ?? '').trim().slice(0, 80) }))
      .filter((o) => o.label && !seen.has(o.id) && (seen.add(o.id), true));
    for (const id of FIXED[k]) if (!options.some((o) => o.id === id)) options.push(DEFAULT_QUESTIONS[k].options.find((o) => o.id === id)!);
    if (k === 'days' && options.some((o) => !/^[1-7]$/.test(o.id))) throw new InputError('Days options must be 1 to 7.');
    if (options.length < 2) throw new InputError('Every question needs at least 2 options.');
    (clean as any)[k] = { title: q.title.trim().slice(0, 120), help: (q.help ?? '').trim().slice(0, 200), options, ...(k === 'goals' ? { max: Math.min(5, Math.max(1, Number((q as Questions['goals']).max) || 3)) } : {}) };
  }
  await sql`INSERT INTO app_meta (key, value) VALUES ('intake_questions', ${JSON.stringify(clean)}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return clean;
}

export async function answersOf(athleteId: string): Promise<Answers | null> {
  const [r] = await sql`SELECT intake FROM athletes WHERE id = ${athleteId}`;
  return (r?.intake as Answers | null) ?? null;
}

/** No place to run outside, or "no running or jumping": Today opens the indoor version of runs. */
export const noRunning = (a: Answers | null) => !!a && !a.skipped && (a.careful.includes('running') || !a.equipment.includes('outside'));

/** A coach (or the person) sees the answers in words. */
export function describe(q: Questions, a: Answers | null) {
  if (!a || a.skipped) return null;
  const labels = (k: keyof Questions, ids: string[]) => ids.map((id) => q[k].options.find((o) => o.id === id)?.label ?? id);
  return {
    equipment: labels('equipment', a.equipment), days: a.days, goals: labels('goals', a.goals), careful: labels('careful', a.careful),
    note: a.note, noRunning: noRunning(a), answeredAt: a.answeredAt,
  };
}

/** Saves the person's answers (or "skip for now"); `athleteId` lets a coach fix them for someone. */
export async function saveAnswers(user: User, input: { athleteId?: string; skip?: boolean; equipment?: string[]; days?: number | null; goals?: string[]; careful?: string[]; note?: string }, mayCoach: (id: string) => Promise<boolean>) {
  const id = input.athleteId ?? user.id;
  if (id !== user.id && !(user.isCoach || (await mayCoach(id)))) throw new InputError('You can only change your own answers.', 403);
  const q = await questions();
  let a: Answers;
  if (input.skip) a = { equipment: [], days: null, goals: [], careful: [], note: '', answeredAt: new Date().toISOString(), skipped: true };
  else {
    const pick = (k: keyof Questions, ids: string[] = []) => [...new Set(ids)].filter((x) => q[k].options.some((o) => o.id === x));
    const equipment = pick('equipment', input.equipment), careful = pick('careful', input.careful), goals = pick('goals', input.goals);
    if (goals.length > q.goals.max) throw new InputError(`Pick up to ${q.goals.max} goals.`);
    const days = input.days ?? null;
    if (days !== null && !q.days.options.some((o) => o.id === String(days))) throw new InputError('Choose how many days.');
    a = { equipment: equipment.includes('none') ? ['none'] : equipment, days, goals, careful: careful.includes('none') ? ['none'] : careful,
      note: (input.note ?? '').trim().slice(0, 1000), answeredAt: new Date().toISOString() };
  }
  await sql`UPDATE athletes SET intake = ${sql.json(a as never)} WHERE id = ${id}`;
  return { answers: a, summary: describe(q, a) };
}
