/**
 * Ask Coach (decision log 2026-12-12: human review first). Each member has one thread with the coaches: they ask,
 * Olga or Vadim answer from the console. Claude drafts an answer in the background (coach-drafts.ts, decision 0035);
 * only coaches see the draft, and it is sent only as a coach's own edited answer.
 */
import { sql } from '@workspace/fitness-db';
import type { AppCoachMessage, AppCoachThread, CoachInbox } from '@workspace/api-zod';
import { coachesAthlete } from './data';
import * as drafts from './coach-drafts';
import { InputError } from './logging';
import type { User } from './accounts';

const messageOf = (r: Record<string, any>): AppCoachMessage => ({
  id: r.id, fromCoach: !!r.from_coach, author: { id: r.author_id, name: r.author_name }, body: r.body, createdAt: new Date(r.created_at).toISOString(),
});

async function thread(athleteId: string): Promise<AppCoachThread> {
  const [a] = await sql`SELECT id, name FROM athletes WHERE id = ${athleteId}`;
  if (!a) throw new InputError('Person not found.', 404);
  const rows = await sql`SELECT m.id, m.from_coach, m.author_id, au.name AS author_name, m.body, m.created_at
    FROM coach_messages m JOIN athletes au ON au.id = m.author_id
    WHERE m.athlete_id = ${athleteId} AND m.status = 'sent' ORDER BY m.created_at, m.id`;
  const messages = rows.map(messageOf);
  return { athlete: { id: a.id as string, name: a.name as string }, messages, waiting: !!messages.length && !messages.at(-1)!.fromCoach };
}

const clean = (s: string, max: number) => s.replace(/\r\n/g, '\n').trim().slice(0, max);

/** Coach answers the member hasn't opened yet (the Coach tab's badge). */
export async function unreadAnswers(athleteId: string): Promise<number> {
  const [r] = await sql`SELECT count(*)::int AS n FROM coach_messages WHERE athlete_id = ${athleteId} AND from_coach AND status = 'sent' AND read_at IS NULL`;
  return (r?.n as number) ?? 0;
}

/** The member's own thread; opening it marks the coach's answers as read. */
export async function mine(user: User): Promise<AppCoachThread> {
  await sql`UPDATE coach_messages SET read_at = now() WHERE athlete_id = ${user.id} AND from_coach AND read_at IS NULL`;
  return thread(user.id);
}

const MAX_A_DAY = 30;
export async function ask(user: User, body: string): Promise<AppCoachMessage> {
  const text = clean(body, 2000);
  if (!text) throw new InputError('Write your question first.');
  // Each question also asks Claude for a draft, so one account can't run up the bill.
  const [today] = await sql`SELECT count(*)::int AS n FROM coach_messages WHERE athlete_id = ${user.id} AND NOT from_coach AND created_at > now() - interval '1 day'`;
  if ((today!.n as number) >= MAX_A_DAY) throw new InputError('That is a lot of questions for one day. Your coach will answer these first.', 429);
  const [r] = await sql`INSERT INTO coach_messages (athlete_id, author_id, from_coach, body) VALUES (${user.id}, ${user.id}, false, ${text})
    RETURNING id, from_coach, author_id, body, created_at`;
  void drafts.draftFor(user.id);
  return messageOf({ ...r, author_name: user.name });
}

async function mustCoach(user: User, athleteId: string) {
  if (!(await coachesAthlete(user, athleteId))) throw new InputError('You do not coach this person.', 403);
}

/** Console: everyone who has written, those waiting for an answer first, then by latest message. */
export async function inbox(user: User): Promise<CoachInbox> {
  const rows = await sql`SELECT DISTINCT ON (m.athlete_id) m.athlete_id, a.name, m.id, m.from_coach, m.author_id, au.name AS author_name, m.body, m.created_at
    FROM coach_messages m JOIN athletes a ON a.id = m.athlete_id JOIN athletes au ON au.id = m.author_id
    WHERE m.status = 'sent' AND a.archived_at IS NULL ORDER BY m.athlete_id, m.created_at DESC, m.id DESC`;
  const mineOnly = [];
  for (const r of rows) if (await coachesAthlete(user, r.athlete_id as string)) mineOnly.push(r);
  const drafted = await drafts.draftedIds();
  const threads = mineOnly.map((r) => ({ athlete: { id: r.athlete_id as string, name: r.name as string }, last: messageOf(r), waiting: !r.from_coach, drafted: drafted.has(r.athlete_id as string) }))
    .sort((a, b) => Number(b.waiting) - Number(a.waiting) || b.last.createdAt.localeCompare(a.last.createdAt));
  return { threads, waiting: threads.filter((t) => t.waiting).length };
}

export async function threadFor(user: User, athleteId: string): Promise<AppCoachThread> {
  await mustCoach(user, athleteId);
  await sql`UPDATE coach_messages SET read_at = now() WHERE athlete_id = ${athleteId} AND NOT from_coach AND read_at IS NULL`;
  return { ...(await thread(athleteId)), draft: await drafts.current(athleteId), draftsOn: drafts.draftsEnabled() };
}

/** Console: write Claude's draft again (or for the first time), or throw it away. */
export async function draftAction(user: User, athleteId: string, action: 'write' | 'discard'): Promise<AppCoachThread> {
  await mustCoach(user, athleteId);
  if (action === 'discard') await drafts.discard(athleteId);
  else {
    if (!drafts.draftsEnabled()) throw new InputError('AI drafts are off: add ANTHROPIC_API_KEY in Secrets.', 503);
    const t = await thread(athleteId);
    if (!t.waiting) throw new InputError('There is no question waiting for an answer.');
    if (!(await drafts.draftFor(athleteId))) throw new InputError("Claude couldn't write a draft just now. Try again, or answer yourself.", 502);
  }
  return threadFor(user, athleteId);
}

export async function reply(user: User, athleteId: string, body: string): Promise<AppCoachMessage> {
  await mustCoach(user, athleteId);
  const text = clean(body, 4000);
  if (!text) throw new InputError('Write your answer first.');
  const [r] = await sql`INSERT INTO coach_messages (athlete_id, author_id, from_coach, body) VALUES (${athleteId}, ${user.id}, true, ${text})
    RETURNING id, from_coach, author_id, body, created_at`;
  await drafts.discard(athleteId);
  return messageOf({ ...r, author_name: user.name });
}
