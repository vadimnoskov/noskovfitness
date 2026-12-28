/**
 * Archive and delete people from the console (decision 0070). Head coaches only; never a coach or the family.
 *
 * Archiving takes someone out of their program, pod and challenges and remembers where they were, so every list, board
 * and count (which all read those tables) loses them at once. Their results stay. In the app they see "Your membership
 * has ended" with Subscribe; paying again, or a coach, puts them back. Archiving never touches Stripe: someone whose
 * subscription is still running can't be archived.
 */
import { sql } from '@workspace/fitness-db';
import { InputError } from './logging';
import { GROUP_ID } from './data';
import { deleteAccount } from './delete-account';
import { logger } from '../lib/logger';
import type { User } from './accounts';

type From = { groups: string[]; pods: string[]; challenges: { id: string; joinedAt: string }[] };

/** The person, if this coach may archive or delete them. */
async function removable(user: User, f: Record<string, unknown>) {
  if (!user.isCoach) throw new InputError('Only a head coach can do this.', 403);
  const id = typeof f.athleteId === 'string' ? f.athleteId : '';
  const [a] = await sql`SELECT id, name, is_coach, archived_at, archived_from,
      EXISTS (SELECT 1 FROM group_members m WHERE m.athlete_id = athletes.id AND m.group_id = ${GROUP_ID}) AS family,
      EXISTS (SELECT 1 FROM groups g WHERE g.coach_id = athletes.id) AS coaches
    FROM athletes WHERE id = ${id}`;
  if (!a) throw new InputError('Unknown person.', 404);
  if (a.is_coach || a.coaches) throw new InputError("Coaches can't be archived or deleted here.");
  if (a.family) throw new InputError("People in the family program can't be archived or deleted here.");
  return a;
}

export async function archiveAthlete(user: User, f: Record<string, unknown>) {
  const a = await removable(user, f), id = a.id as string, first = (a.name as string).split(' ')[0]!;
  if (a.archived_at) throw new InputError(`${first} is already archived.`);
  await sql.begin(async (tx) => {
    // Locked against a payment coming in at the same moment.
    await tx`SELECT 1 FROM athletes WHERE id = ${id} FOR UPDATE`;
    const [m] = await tx`SELECT status FROM memberships WHERE athlete_id = ${id}`;
    if (['active', 'trialing', 'paused'].includes(m?.status as string)) throw new InputError(`${first} still has a subscription, so Stripe would keep charging. Cancel it in Stripe first; when it has ended, archive ${first}.`);
    const groups = await tx`DELETE FROM group_members WHERE athlete_id = ${id} RETURNING group_id`;
    const pods = await tx`DELETE FROM pod_members WHERE athlete_id = ${id} RETURNING pod_id`;
    const challenges = await tx`DELETE FROM challenge_members WHERE athlete_id = ${id} RETURNING challenge_id, joined_at`;
    await tx`DELETE FROM pod_requests WHERE athlete_id = ${id}`;
    const from: From = { groups: groups.map((r) => r.group_id as string), pods: pods.map((r) => r.pod_id as string), challenges: challenges.map((r) => ({ id: r.challenge_id as string, joinedAt: new Date(r.joined_at as string).toISOString() })) };
    await tx`UPDATE athletes SET archived_at = now(), archived_from = ${tx.json(from as never)} WHERE id = ${id}`;
  });
  logger.info({ athleteId: id }, 'person archived');
  return { ok: true };
}

/** Puts someone back in the program, pod and challenges they were in (those that still exist). Does nothing for someone who isn't archived. */
export async function restore(id: string): Promise<boolean> {
  return sql.begin(async (tx) => {
    const [a] = await tx`SELECT archived_from FROM athletes WHERE id = ${id} AND archived_at IS NOT NULL FOR UPDATE`;
    if (!a) return false;
    const from = (a.archived_from ?? { groups: [], pods: [], challenges: [] }) as From;
    for (const g of from.groups) await tx`INSERT INTO group_members (group_id, athlete_id) SELECT id, ${id} FROM groups WHERE id = ${g} ON CONFLICT DO NOTHING`;
    for (const p of from.pods) await tx`INSERT INTO pod_members (pod_id, athlete_id) SELECT id, ${id} FROM pods WHERE id = ${p} ON CONFLICT DO NOTHING`;
    // Their program is gone: Minimal Equipment, like a new member.
    if (!(await tx`SELECT 1 FROM group_members WHERE athlete_id = ${id}`).length) await tx`INSERT INTO group_members (group_id, athlete_id) SELECT id, ${id} FROM groups WHERE track = 'minimal' ORDER BY id LIMIT 1`;
    for (const c of from.challenges) await tx`INSERT INTO challenge_members (challenge_id, athlete_id, joined_at) SELECT id, ${id}, ${c.joinedAt} FROM challenges WHERE id = ${c.id} ON CONFLICT DO NOTHING`;
    await tx`UPDATE athletes SET archived_at = NULL, archived_from = NULL WHERE id = ${id}`;
    logger.info({ athleteId: id }, 'person back from the archive');
    return true;
  }) as Promise<boolean>;
}

export async function restoreAthlete(user: User, f: Record<string, unknown>) {
  const a = await removable(user, f);
  if (!(await restore(a.id as string))) throw new InputError('This person is not archived.');
  return { ok: true };
}

/** An archived person opens a challenge link: a challenge they were not in yet brings them back (the caller enrolls them). */
export async function rejoinWith(id: string, challengeId: string): Promise<boolean> {
  const [a] = await sql`SELECT archived_from FROM athletes WHERE id = ${id}`;
  if (((a?.archived_from as From | null)?.challenges ?? []).some((c) => c.id === challengeId)) return false;
  await restore(id);
  return true;
}

export async function deleteAthlete(user: User, f: Record<string, unknown>) {
  const a = await removable(user, f);
  if (a.id === user.id) throw new InputError("You can't delete yourself.");
  if (String(f.confirm ?? '').trim().toUpperCase() !== 'DELETE') throw new InputError('Type DELETE to confirm.');
  await deleteAccount(a.id as string, "Stripe couldn't cancel the subscription just now, so nothing was deleted. Try again in a minute.");
  logger.info({ athleteId: a.id }, 'person deleted by a coach');
  return { ok: true };
}

/** The Archived list in Members, latest first. */
export async function archivedPeople() {
  const rows = await sql`SELECT a.id, a.name, a.email, a.phone, a.archived_at, m.status, max(r.date)::text AS last, count(r.id)::int AS results
    FROM athletes a LEFT JOIN results r ON r.athlete_id = a.id LEFT JOIN memberships m ON m.athlete_id = a.id
    WHERE a.archived_at IS NOT NULL GROUP BY a.id, m.status ORDER BY a.archived_at DESC`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, email: (r.email as string | null) ?? null, phone: (r.phone as string | null) ?? null,
    archivedAt: new Date(r.archived_at as string).toISOString(), lastTrained: (r.last as string | null) ?? null, results: r.results as number, paymentDue: ['past_due', 'unpaid'].includes(r.status as string) }));
}
