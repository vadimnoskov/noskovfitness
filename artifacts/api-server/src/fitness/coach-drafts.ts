/**
 * AI drafts for Ask Coach (decision 0035; decision log 2026-12-12 "human review first"). When a member asks, Claude
 * writes a draft answer in the background; only coaches see it, in the console, where they edit it and send it as
 * their own answer, write it again, or throw it away. Members never see a draft.
 *
 * - Model: Claude Opus 5.5 at medium effort. Answers go to real people under Olga's or Vadim's name, so quality matters
 *   more than cost; at a few questions a day it is cents. Server-side fallbacks ("default") retry a declined request
 *   on another model.
 * - One draft per member thread (coach_drafts), always for their latest question. A new question replaces it; a coach
 *   answer removes it.
 * - Optional: with no ANTHROPIC_API_KEY, or if a call fails, the console simply has no draft. Never blocks asking.
 * - Privacy: the prompt carries age, sex, program, first-run answers, recent results and the conversation; never names
 *   or emails. The coach adds the greeting.
 */
import Anthropic from '@anthropic-ai/sdk';
import { sql } from '@workspace/fitness-db';
import { logger } from '../lib/logger';
import { getClient } from './ai-notes';
import * as intake from './intake';
import * as pause from './pause';
import * as app from './app-view';

export const DRAFT_MODEL = 'claude-opus-5-5';

export interface Draft { body: string; noteForCoach: string | null; forMessageId: string; createdAt: string; model: string }

const SYSTEM = `You draft answers for the coaches of Noskov Fitness (Olga and Vadim Noskov) to questions members send from the app's "Ask Coach" tab. A coach reads every draft, edits it and sends it under their own name, so write it as the coach would, ready to send.

Who the members are: mostly women over 40 training at home with light dumbbells (often 5, 10 and 15 lb pairs), a jump rope and running, on the Minimal Equipment program; some are family members or clients on the full program. Olga has coached women for about 20 years.

How Noskov Fitness coaches:
- CrossFit as Greg Glassman taught it: constantly varied functional movement at relative intensity; mechanics, then consistency, then intensity. Do not bring in other training methods (periodisation blocks, RPE/RIR, heart-rate zones, bodybuilding splits, "toning").
- Scale by load, reps or range of motion so the person keeps the intended stimulus; round to sensible numbers (fives, halves; drop a round rather than trim 10 reps to 9).
- Slow, controlled tempo for heavy days with light dumbbells, explained in plain words, never tempo notation.
- If a run is a problem, the app has an indoor version ("Can't run outside? Do this instead").
- Consistency beats intensity for someone getting back into training. Encourage showing up.
- Food: eat mostly real food, enough protein, not too much; no diets, supplements or calorie numbers.

How to write:
- Answer the question first, in one or two sentences, then a few specific, practical points if they help. Short: usually under 120 words. Plain words, warm and direct, "you". No headings, no emoji, no sign-off, no greeting (the coach adds those).
- Use the facts you are given (their program, today's workout, their recent results, their first-run answers). Never invent results, numbers or details about them.
- Cues say what to do ("push your knees out"), not what to avoid.

Leave it to the coach (put it in noteForCoach, and keep the draft to a kind holding answer) when the question is about pain, an injury, a medical condition, medication, pregnancy, an eating disorder, money or billing, or anything personal you can't answer from the facts. Never diagnose. For pain, the draft says to stop the movement that hurts and that the coach will follow up.

noteForCoach: one short line for the coach only (what to check, what you weren't sure about), or an empty string if there is nothing.`;

const SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string', description: 'The draft answer, ready for the coach to edit and send.' },
    noteForCoach: { type: 'string', description: 'One short line for the coach only, or an empty string.' },
  },
  required: ['answer', 'noteForCoach'],
  additionalProperties: false,
} as const;

const todayNY = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/** Everything the draft is written from, as the user message. Exported for tests. */
export async function promptFor(athleteId: string): Promise<string | null> {
  const [a] = await sql`SELECT a.birth_year, a.sex, a.units, a.is_coach, g.name AS program, g.track
    FROM athletes a LEFT JOIN group_members m ON m.athlete_id = a.id LEFT JOIN groups g ON g.id = m.group_id
    WHERE a.id = ${athleteId} LIMIT 1`;
  if (!a) return null;
  const msgs = await sql`SELECT id, from_coach, body FROM coach_messages WHERE athlete_id = ${athleteId} AND status = 'sent'
    ORDER BY created_at DESC, id DESC LIMIT 12`;
  if (!msgs.length || msgs[0]!.from_coach) return null; // nothing waiting for an answer
  const date = todayNY();
  const age = a.birth_year ? Number(date.slice(0, 4)) - Number(a.birth_year) : undefined;
  const answers = intake.describe(await intake.questions(), await intake.answersOf(athleteId));
  const paused = await pause.currentPause(athleteId, date);
  const today = await app.today(date, athleteId).catch(() => null);
  const recent = await app.history(athleteId, { limit: 8 }).catch(() => null);
  const convo = [...msgs].reverse().map((m) => `${m.from_coach ? 'Coach' : 'Member'}: ${String(m.body).slice(0, 1500)}`).join('\n\n');
  return [
    `Member: ${age ? `${age}-year-old ` : ''}${a.sex}, uses ${a.units}. Program: ${a.program ?? 'none yet'}${a.track === 'minimal' ? ' (home, minimal equipment)' : ''}.`,
    answers ? `Their first-run answers: equipment ${answers.equipment.join(', ') || 'not given'}; ${answers.days ? `${answers.days} days a week` : 'days not given'}; goals ${answers.goals.join(', ') || 'not given'}; careful with ${answers.careful.join(', ') || 'nothing'}${answers.note ? `; their note: "${answers.note.slice(0, 300)}"` : ''}.` : 'They have not answered the first-run questions.',
    paused ? `Their membership is paused until ${paused.ends}.` : '',
    today?.workouts.length
      ? `Today's workout (${date}):\n${today.workouts.map((w) => `${w.title}\n${w.lines.join('\n')}`).join('\n\n')}`
      : `No workout planned today (${date}).`,
    recent?.results.length
      ? `Their recent results (newest first):\n${recent.results.map((r) => `- ${r.date} ${r.title}: ${r.score} (${r.rx ? 'Rx' : 'scaled'})${r.notes ? ` - their note: "${r.notes.slice(0, 150)}"` : ''}`).join('\n')}`
      : 'No results logged yet.',
    `The conversation so far (oldest first; answer the member's last message):\n\n${convo}`,
  ].filter(Boolean).join('\n\n');
}

/** Ask Claude for a draft. Returns undefined on any failure (the console then has no draft). */
async function write(prompt: string): Promise<{ answer: string; noteForCoach: string } | undefined> {
  const c = getClient();
  if (!c) return undefined;
  try {
    const res = await c.beta.messages.create({
      model: DRAFT_MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: prompt }],
    }, { timeout: 90_000, maxRetries: 1 });
    if (res.stop_reason !== 'end_turn') { logger.warn({ stop: res.stop_reason }, 'coach draft not finished'); return undefined; }
    const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text;
    if (!text) return undefined;
    const parsed = JSON.parse(text) as { answer?: unknown; noteForCoach?: unknown };
    if (typeof parsed.answer !== 'string' || !parsed.answer.trim()) return undefined;
    return { answer: parsed.answer.trim(), noteForCoach: typeof parsed.noteForCoach === 'string' ? parsed.noteForCoach.trim() : '' };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) logger.error('ANTHROPIC_API_KEY was rejected; no Ask Coach drafts');
    else if (err instanceof Anthropic.RateLimitError) logger.warn('Anthropic rate limit; coach draft skipped');
    else if (err instanceof Anthropic.APIError) logger.warn({ status: err.status }, 'Anthropic API error; coach draft skipped');
    else logger.warn({ err: (err as Error).message }, 'coach draft failed');
    return undefined;
  }
}

const running = new Set<string>();

/** Writes (or rewrites) the draft for this member's latest question. Safe to call without awaiting. */
export async function draftFor(athleteId: string): Promise<boolean> {
  if (!getClient() || running.has(athleteId)) return false;
  running.add(athleteId);
  try {
    const prompt = await promptFor(athleteId);
    if (!prompt) return false;
    const [last] = await sql`SELECT id FROM coach_messages WHERE athlete_id = ${athleteId} AND status = 'sent' ORDER BY created_at DESC, id DESC LIMIT 1`;
    const out = await write(prompt);
    if (!out || !last) return false;
    // The member may have written again, or a coach answered, while Claude was writing.
    const [still] = await sql`SELECT id, from_coach FROM coach_messages WHERE athlete_id = ${athleteId} AND status = 'sent' ORDER BY created_at DESC, id DESC LIMIT 1`;
    if (!still || still.id !== last.id || still.from_coach) return false;
    await sql`INSERT INTO coach_drafts (athlete_id, for_message_id, body, note_for_coach, model)
      VALUES (${athleteId}, ${last.id}, ${out.answer}, ${out.noteForCoach || null}, ${DRAFT_MODEL})
      ON CONFLICT (athlete_id) DO UPDATE SET for_message_id = EXCLUDED.for_message_id, body = EXCLUDED.body,
        note_for_coach = EXCLUDED.note_for_coach, model = EXCLUDED.model, created_at = now()`;
    return true;
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'coach draft failed');
    return false;
  } finally {
    running.delete(athleteId);
  }
}

/** The draft for the member's latest question, if there is one and it is still current. */
export async function current(athleteId: string): Promise<Draft | null> {
  const [d] = await sql`SELECT d.body, d.note_for_coach, d.for_message_id, d.created_at, d.model FROM coach_drafts d
    WHERE d.athlete_id = ${athleteId}
      AND d.for_message_id = (SELECT id FROM coach_messages WHERE athlete_id = ${athleteId} AND status = 'sent' ORDER BY created_at DESC, id DESC LIMIT 1)`;
  return d ? { body: d.body as string, noteForCoach: (d.note_for_coach as string | null) ?? null, forMessageId: d.for_message_id as string, createdAt: new Date(d.created_at as string).toISOString(), model: d.model as string } : null;
}

export async function discard(athleteId: string) {
  await sql`DELETE FROM coach_drafts WHERE athlete_id = ${athleteId}`;
}

/** Athletes with a current draft, for the inbox. */
export async function draftedIds(): Promise<Set<string>> {
  const rows = await sql`SELECT d.athlete_id FROM coach_drafts d
    WHERE d.for_message_id = (SELECT id FROM coach_messages m WHERE m.athlete_id = d.athlete_id AND m.status = 'sent' ORDER BY created_at DESC, id DESC LIMIT 1)`;
  return new Set(rows.map((r) => r.athlete_id as string));
}

export const draftsEnabled = () => !!getClient();
