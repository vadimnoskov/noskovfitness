/**
 * The coach's weekly note (decision 0031): a few lines from Olga for the week, on Today under the workout. One note per
 * week for everyone ('*'), and optionally one per program that replaces it for that program's members.
 */
import { sql } from '@workspace/fitness-db';
import type { User } from './accounts';
import { InputError } from './logging';
import { mediaUrl } from './media';
import { allPrograms, programOfAthlete } from './data';

export const mondayOf = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** The note someone sees in the week of `date`, or null. */
export async function noteFor(athleteId: string, date: string, group?: string) {
  const program = group ?? (await programOfAthlete(athleteId));
  const [r] = await sql`SELECT n.body, n.updated_at, a.id, a.name, a.photo FROM weekly_notes n JOIN athletes a ON a.id = n.author_id
    WHERE n.week_start = ${mondayOf(date)} AND n.group_id IN (${program}, '*') ORDER BY (n.group_id = '*') LIMIT 1`;
  return r ? { body: r.body as string, author: { id: r.id as string, name: r.name as string, photo: mediaUrl(r.photo as string | null) }, updatedAt: new Date(r.updated_at).toISOString() } : null;
}

/** The console's view of one week: the note for everyone and each program's own. */
export async function weekNotes(weekStart: string) {
  const week = mondayOf(weekStart);
  const rows = await sql`SELECT n.group_id, n.body, n.updated_at, a.name FROM weekly_notes n JOIN athletes a ON a.id = n.author_id WHERE n.week_start = ${week}`;
  const programs = (await allPrograms()).map((p) => ({ id: p.id, name: p.name }));
  return {
    weekStart: week,
    notes: [{ id: '*', name: 'Everyone' }, ...programs].map((p) => {
      const r = rows.find((x) => x.group_id === p.id);
      return { groupId: p.id, name: p.name, body: (r?.body as string | undefined) ?? '', author: (r?.name as string | undefined) ?? null, updatedAt: r ? new Date(r.updated_at).toISOString() : null };
    }),
  };
}

/** Writes (or with an empty body, removes) a week's note. */
export async function saveNote(user: User, input: { weekStart: string; groupId: string; body: string }, mayCoach: boolean) {
  if (!mayCoach) throw new InputError('For coaches only.', 403);
  if (!/^\d{4}-\d\d-\d\d$/.test(input.weekStart)) throw new InputError('Choose a week.');
  const week = mondayOf(input.weekStart);
  if (input.groupId !== '*' && !(await allPrograms()).some((p) => p.id === input.groupId)) throw new InputError('Program not found.');
  const body = input.body.trim();
  if (body.length > 1500) throw new InputError('Keep the note under 1,500 characters.');
  if (!body) await sql`DELETE FROM weekly_notes WHERE week_start = ${week} AND group_id = ${input.groupId}`;
  else await sql`INSERT INTO weekly_notes (week_start, group_id, body, author_id) VALUES (${week}, ${input.groupId}, ${body}, ${user.id})
    ON CONFLICT (week_start, group_id) DO UPDATE SET body = EXCLUDED.body, author_id = EXCLUDED.author_id, updated_at = now()`;
  return weekNotes(week);
}
