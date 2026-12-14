/**
 * Pods: small accountability groups with a week grid (who trained) and a chat with cheers and comments.
 * Phase 1 has one pod, the family's: it is made on first use from the family program's members and keeps their list
 * in step. Pods for members are placed by the coach later (console).
 */
import { scoreText, workoutTitle, type Result, type Workout } from '@workspace/fitness-core';
import { sql } from '@workspace/fitness-db';
import type { AppPod, AppPodComment, AppPodPost } from '@workspace/api-zod';
import { GROUP_ID, programOfAthlete } from './data';
import { InputError } from './logging';
import type { User } from './accounts';

const FAMILY_POD = 'Noskov family';
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The family pod: made once, with every member of the family program in it. */
async function familyPod(): Promise<string> {
  let [p] = await sql`SELECT id FROM pods WHERE kind = 'family' LIMIT 1`;
  if (!p) [p] = await sql`INSERT INTO pods (name, kind, group_id) VALUES (${FAMILY_POD}, 'family', ${GROUP_ID}) RETURNING id`;
  await sql`INSERT INTO pod_members (pod_id, athlete_id) SELECT ${p!.id}, athlete_id FROM group_members WHERE group_id = ${GROUP_ID}
    ON CONFLICT DO NOTHING`;
  return p!.id as string;
}

/** The pod a person is in: their own placement, or the family pod for the family program. */
export async function podOf(athleteId: string): Promise<string | null> {
  const [m] = await sql`SELECT pod_id FROM pod_members WHERE athlete_id = ${athleteId} ORDER BY joined_at LIMIT 1`;
  if (m) return m.pod_id as string;
  if ((await programOfAthlete(athleteId)) !== GROUP_ID) return null;
  const id = await familyPod();
  const [again] = await sql`SELECT 1 FROM pod_members WHERE pod_id = ${id} AND athlete_id = ${athleteId}`;
  return again ? id : null;
}

async function requirePod(user: User): Promise<string> {
  const id = await podOf(user.id);
  if (!id) throw new InputError("You're not in a pod yet. Olga or Vadim will place you.", 404);
  return id;
}

const commentOf = (r: Record<string, any>, me: string): AppPodComment => ({
  id: r.id, author: { id: r.athlete_id, name: r.name }, body: r.body, createdAt: new Date(r.created_at).toISOString(), mine: r.athlete_id === me,
});

async function postsOf(podId: string, me: string, where = sql`TRUE`, limit = 50): Promise<AppPodPost[]> {
  const rows = await sql`
    SELECT p.id, p.athlete_id, a.name, p.body, p.created_at, p.result_id,
           r.score, r.completed, r.performed, w.id AS workout_id, w.name AS workout_name, w.structure, w.movements, w.score_type,
           (SELECT count(*)::int FROM pod_cheers c WHERE c.post_id = p.id) AS cheers,
           EXISTS (SELECT 1 FROM pod_cheers c WHERE c.post_id = p.id AND c.athlete_id = ${me}) AS cheered
    FROM pod_posts p JOIN athletes a ON a.id = p.athlete_id
    LEFT JOIN results r ON r.id = p.result_id LEFT JOIN workouts w ON w.id = r.workout_id
    WHERE p.pod_id = ${podId} AND ${where}
    ORDER BY p.created_at DESC LIMIT ${limit}`;
  const ids = rows.map((r) => r.id as string);
  const comments = ids.length ? await sql`SELECT c.id, c.post_id, c.athlete_id, a.name, c.body, c.created_at FROM pod_comments c
    JOIN athletes a ON a.id = c.athlete_id WHERE c.post_id = ANY(${ids}::uuid[]) ORDER BY c.created_at` : [];
  return rows.map((r) => {
    const w = r.workout_id ? { id: r.workout_id, name: r.workout_name ?? undefined, structure: r.structure, movements: r.movements, scoreType: r.score_type } as Workout : null;
    return {
      id: r.id, author: { id: r.athlete_id, name: r.name }, body: r.body ?? '', createdAt: new Date(r.created_at).toISOString(),
      result: w ? { workoutId: w.id, title: workoutTitle(w), score: scoreText({ score: r.score as Result['score'], completed: !!r.completed }, (r.performed as Workout | null) ?? w) } : null,
      cheers: r.cheers, cheered: !!r.cheered, mine: r.athlete_id === me,
      comments: comments.filter((c) => c.post_id === r.id).map((c) => commentOf(c, me)),
    };
  });
}

/** The pod screen: members, Monday to Sunday of this week (trained, rest days), the latest posts. */
export async function view(user: User, today: string): Promise<AppPod> {
  const podId = await podOf(user.id);
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(monday); x.setUTCDate(monday.getUTCDate() + i); return iso(x); });
  if (!podId) return { pod: null, week: [], weekStart: days[0]!, posts: [] };
  const [pod] = await sql`SELECT id, name, kind FROM pods WHERE id = ${podId}`;
  const members = await sql`SELECT a.id, a.name FROM pod_members m JOIN athletes a ON a.id = m.athlete_id WHERE m.pod_id = ${podId}
    ORDER BY (a.id = ${user.id}) DESC, a.is_coach DESC, a.birth_year NULLS FIRST, a.name`;
  const ids = members.map((m) => m.id as string);
  const trained = await sql`SELECT DISTINCT athlete_id, date::text AS date FROM results WHERE athlete_id = ANY(${ids}) AND date BETWEEN ${days[0]!} AND ${days[6]!}`;
  // Rest days: nothing planned in the member's own program that day.
  const groupOf = new Map((await sql`SELECT DISTINCT ON (athlete_id) athlete_id, group_id FROM group_members WHERE athlete_id = ANY(${ids})
    ORDER BY athlete_id, (group_id = ${GROUP_ID}) DESC, group_id`).map((r) => [r.athlete_id as string, r.group_id as string]));
  const planned = await sql`SELECT group_id, date::text AS date FROM program_days WHERE date BETWEEN ${days[0]!} AND ${days[6]!}
    AND status IN ('proposed','approved','done') AND group_id = ANY(${[...new Set(groupOf.values())]})`;
  const has = new Set(trained.map((r) => `${r.athlete_id}|${String(r.date).slice(0, 10)}`));
  const plan = new Set(planned.map((r) => `${r.group_id}|${String(r.date).slice(0, 10)}`));
  const week = members.map((m) => ({
    athleteId: m.id as string, name: m.name as string,
    trained: days.map((x) => has.has(`${m.id}|${x}`)),
    rest: days.map((x) => !plan.has(`${groupOf.get(m.id as string) ?? GROUP_ID}|${x}`)),
  }));
  return {
    pod: { id: pod!.id, name: pod!.name, kind: pod!.kind, members: members.map((m) => ({ id: m.id as string, name: m.name as string })) },
    week, weekStart: days[0]!, posts: await postsOf(podId, user.id),
  };
}

const clean = (s: string) => s.replace(/\r\n/g, '\n').trim().slice(0, 1000);

export async function post(user: User, body: string, resultId?: string): Promise<AppPodPost> {
  const podId = await requirePod(user);
  const text = clean(body);
  if (!text && !resultId) throw new InputError('Write something first.');
  if (resultId) {
    const [r] = await sql`SELECT 1 FROM results WHERE id = ${resultId} AND athlete_id = ${user.id}`;
    if (!r) throw new InputError('You can only share your own results.', 403);
    const [already] = await sql`SELECT id FROM pod_posts WHERE result_id = ${resultId} AND pod_id = ${podId}`;
    if (already) return (await postsOf(podId, user.id, sql`p.id = ${already.id}`, 1))[0]!;
  }
  const [p] = await sql`INSERT INTO pod_posts (pod_id, athlete_id, body, result_id) VALUES (${podId}, ${user.id}, ${text}, ${resultId ?? null}) RETURNING id`;
  return (await postsOf(podId, user.id, sql`p.id = ${p!.id}`, 1))[0]!;
}

async function postInMyPod(user: User, postId: string) {
  const podId = await requirePod(user);
  const [p] = await sql`SELECT id, athlete_id FROM pod_posts WHERE id = ${postId} AND pod_id = ${podId}`;
  if (!p) throw new InputError('Post not found.', 404);
  return p;
}

export async function cheer(user: User, postId: string) {
  await postInMyPod(user, postId);
  const del = await sql`DELETE FROM pod_cheers WHERE post_id = ${postId} AND athlete_id = ${user.id} RETURNING 1`;
  if (!del.length) await sql`INSERT INTO pod_cheers (post_id, athlete_id) VALUES (${postId}, ${user.id}) ON CONFLICT DO NOTHING`;
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM pod_cheers WHERE post_id = ${postId}` as unknown as [{ n: number }];
  return { cheered: !del.length, cheers: n };
}

export async function comment(user: User, postId: string, body: string): Promise<AppPodComment> {
  await postInMyPod(user, postId);
  const text = clean(body);
  if (!text) throw new InputError('Write something first.');
  const [c] = await sql`INSERT INTO pod_comments (post_id, athlete_id, body) VALUES (${postId}, ${user.id}, ${text}) RETURNING id, post_id, athlete_id, body, created_at`;
  return commentOf({ ...c, name: user.name }, user.id);
}

/** Delete your own post or comment; the head coach can delete any in their pod. */
export async function remove(user: User, ids: { postId?: string; commentId?: string }) {
  const podId = await requirePod(user);
  if (ids.commentId) {
    const [c] = await sql`SELECT c.athlete_id FROM pod_comments c JOIN pod_posts p ON p.id = c.post_id WHERE c.id = ${ids.commentId} AND p.pod_id = ${podId}`;
    if (!c) throw new InputError('Comment not found.', 404);
    if (c.athlete_id !== user.id && !user.isCoach) throw new InputError('You can only delete your own comments.', 403);
    await sql`DELETE FROM pod_comments WHERE id = ${ids.commentId}`;
  } else if (ids.postId) {
    const p = await postInMyPod(user, ids.postId);
    if (p.athlete_id !== user.id && !user.isCoach) throw new InputError('You can only delete your own posts.', 403);
    await sql`DELETE FROM pod_posts WHERE id = ${ids.postId}`;
  } else throw new InputError('Nothing to delete.');
  return { ok: true };
}
