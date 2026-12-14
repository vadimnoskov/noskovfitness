/**
 * Pods: small accountability groups with a week grid (who trained) and a chat with cheers and comments.
 * The family pod is made on first use from the family program's members; anyone in the family program who is in no
 * pod goes there. Other pods are made and filled by the coach in the console (decision 0027: coach-placed, one pod
 * per person, no rotation).
 */
import { scoreText, workoutTitle, type Result, type Workout } from '@workspace/fitness-core';
import { sql } from '@workspace/fitness-db';
import type { AppPod, AppPodComment, AppPodPost, CoachPods } from '@workspace/api-zod';
import { GROUP_ID, programOfAthlete } from './data';
import { InputError } from './logging';
import type { User } from './accounts';

const FAMILY_POD = 'Noskov family';
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The family pod: made once, with every member of the family program in it. */
async function familyPod(): Promise<string> {
  let [p] = await sql`SELECT id FROM pods WHERE kind = 'family' LIMIT 1`;
  if (!p) [p] = await sql`INSERT INTO pods (name, kind, group_id) VALUES (${FAMILY_POD}, 'family', ${GROUP_ID}) RETURNING id`;
  // Only people in no pod: someone the coach placed in another pod stays there.
  await sql`INSERT INTO pod_members (pod_id, athlete_id) SELECT ${p!.id}, gm.athlete_id FROM group_members gm WHERE gm.group_id = ${GROUP_ID}
    AND NOT EXISTS (SELECT 1 FROM pod_members x WHERE x.athlete_id = gm.athlete_id) ON CONFLICT DO NOTHING`;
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

export async function postsOf(podId: string, me: string, where = sql`TRUE`, limit = 50): Promise<AppPodPost[]> {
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

// ---------- console (coach) ----------

/** A pod looks quiet when nobody wrote, commented or cheered in this many days, or fewer than half trained in them. */
export const QUIET_POD_DAYS = 7;

/** Every pod with the people the coach can see, its activity, and the people in no pod (decision 0027). */
export async function coachPods(user: User, today: string, visible: Set<string>): Promise<CoachPods> {
  if (await sql`SELECT 1 FROM group_members WHERE group_id = ${GROUP_ID} LIMIT 1`.then((r) => r.length)) await familyPod();
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - QUIET_POD_DAYS * 86400000).toISOString().slice(0, 10);
  const [pods, members, last, activity, programs] = await Promise.all([
    sql`SELECT id, name, kind FROM pods ORDER BY (kind = 'family') DESC, name`,
    sql`SELECT pm.pod_id, a.id, a.name FROM pod_members pm JOIN athletes a ON a.id = pm.athlete_id ORDER BY a.name`,
    sql`SELECT athlete_id, max(date)::text AS d FROM results WHERE date <= ${today} GROUP BY athlete_id`,
    sql`SELECT pod_id, max(at) AS last, count(*) FILTER (WHERE kind = 'post' AND at >= ${since}::date)::int AS posts FROM (
          SELECT p.pod_id, p.created_at AS at, 'post' AS kind FROM pod_posts p
          UNION ALL SELECT p.pod_id, c.created_at, 'comment' FROM pod_comments c JOIN pod_posts p ON p.id = c.post_id
          UNION ALL SELECT p.pod_id, ch.created_at, 'cheer' FROM pod_cheers ch JOIN pod_posts p ON p.id = ch.post_id) x GROUP BY pod_id`,
    sql`SELECT DISTINCT ON (gm.athlete_id) gm.athlete_id, g.name FROM group_members gm JOIN groups g ON g.id = gm.group_id
          ORDER BY gm.athlete_id, (gm.group_id = ${GROUP_ID}) DESC, gm.group_id`,
  ]);
  const lastOf = new Map(last.map((r) => [r.athlete_id as string, r.d as string]));
  const programOf = new Map(programs.map((r) => [r.athlete_id as string, r.name as string]));
  const act = new Map(activity.map((r) => [r.pod_id as string, r]));
  const days = (d?: string) => (d ? Math.round((Date.parse(today) - Date.parse(d)) / 86400000) : null);
  const placed = new Set(members.map((m) => m.id as string));
  const out = pods.map((p) => {
    const mine = members.filter((m) => m.pod_id === p.id && visible.has(m.id as string)).map((m) => ({
      id: m.id as string, name: m.name as string, programName: programOf.get(m.id as string) ?? '', daysSince: days(lastOf.get(m.id as string)),
    }));
    const trainedWeek = mine.filter((m) => m.daysSince !== null && m.daysSince < QUIET_POD_DAYS).length;
    const a = act.get(p.id as string);
    const lastActivity = a?.last ? new Date(a.last).toISOString() : null;
    const silent = !lastActivity || Date.parse(lastActivity) < Date.parse(`${since}T00:00:00Z`);
    const quiet = !mine.length ? null
      : silent ? (lastActivity ? `No posts, comments or cheers in ${QUIET_POD_DAYS} days` : 'Nobody has posted yet')
      : trainedWeek * 2 < mine.length ? `Only ${trainedWeek} of ${mine.length} trained in the last ${QUIET_POD_DAYS} days` : null;
    return { id: p.id as string, name: p.name as string, kind: p.kind as 'family' | 'members', members: mine, trainedWeek, lastActivity, posts7d: a?.posts ?? 0, quiet };
  }).filter((p) => user.isCoach || p.members.length || p.kind === 'members');
  const unplaced = [...visible].filter((id) => !placed.has(id) && programOf.has(id))
    .map((id) => ({ id, name: '', programName: programOf.get(id)! }));
  if (unplaced.length) {
    const names = new Map((await sql`SELECT id, name FROM athletes WHERE id = ANY(${unplaced.map((u) => u.id)})`).map((r) => [r.id as string, r.name as string]));
    for (const u of unplaced) u.name = names.get(u.id) ?? u.id;
  }
  return { pods: out, unplaced: unplaced.sort((a, b) => a.name.localeCompare(b.name)) };
}

export async function coachPodPosts(user: User, podId: string) {
  const [p] = await sql`SELECT 1 FROM pods WHERE id = ${podId}`;
  if (!p) throw new InputError('Pod not found.', 404);
  return { posts: await postsOf(podId, user.id) };
}

export interface PodAction { action: string; podId?: string; name?: string; athleteId?: string; body?: string; postId?: string; commentId?: string }

/** The coach's changes to pods. One pod per person: placing someone moves them out of the pod they were in. */
export async function coachPodAction(user: User, a: PodAction, mayCoach: (athleteId: string) => Promise<boolean>): Promise<{ ok: true; id?: string }> {
  const name = (a.name ?? '').trim().slice(0, 60);
  const pod = async () => {
    const [p] = a.podId ? await sql`SELECT id, kind FROM pods WHERE id = ${a.podId}` : [];
    if (!p) throw new InputError('Pod not found.', 404);
    return p as { id: string; kind: string };
  };
  // Renaming, deleting and removing posts are for the head coach; other coaches create pods and place their own people.
  if (['rename', 'delete', 'deletePost', 'deleteComment'].includes(a.action) && !user.isCoach) throw new InputError('Only the head coach can do that.', 403);
  switch (a.action) {
    case 'create': {
      if (!name) throw new InputError('Give the pod a name.');
      if ((await sql`SELECT 1 FROM pods WHERE lower(name) = lower(${name})`).length) throw new InputError(`There's already a pod called ${name}.`);
      const [p] = await sql`INSERT INTO pods (name, kind) VALUES (${name}, 'members') RETURNING id`;
      return { ok: true, id: p!.id as string };
    }
    case 'rename': {
      const p = await pod();
      if (!name) throw new InputError('Give the pod a name.');
      if ((await sql`SELECT 1 FROM pods WHERE lower(name) = lower(${name}) AND id <> ${p.id}`).length) throw new InputError(`There's already a pod called ${name}.`);
      await sql`UPDATE pods SET name = ${name} WHERE id = ${p.id}`;
      return { ok: true, id: p.id };
    }
    case 'delete': {
      const p = await pod();
      if (p.kind === 'family') throw new InputError("The family pod can't be deleted.");
      // Its members end up in no pod (the family program's go back to the family pod); the chat goes with it.
      await sql`DELETE FROM pods WHERE id = ${p.id}`;
      return { ok: true };
    }
    case 'place': case 'takeOut': {
      if (!a.athleteId || !(await mayCoach(a.athleteId))) throw new InputError('You can only place people you coach.', 403);
      if (a.action === 'takeOut') { await sql`DELETE FROM pod_members WHERE athlete_id = ${a.athleteId}`; return { ok: true }; }
      const p = await pod();
      await sql.begin(async (tx) => {
        await tx`DELETE FROM pod_members WHERE athlete_id = ${a.athleteId!} AND pod_id <> ${p.id}`;
        await tx`INSERT INTO pod_members (pod_id, athlete_id) VALUES (${p.id}, ${a.athleteId!}) ON CONFLICT DO NOTHING`;
      });
      return { ok: true, id: p.id };
    }
    case 'post': {
      const p = await pod();
      const text = clean(a.body ?? '');
      if (!text) throw new InputError('Write something first.');
      const [r] = await sql`INSERT INTO pod_posts (pod_id, athlete_id, body) VALUES (${p.id}, ${user.id}, ${text}) RETURNING id`;
      return { ok: true, id: r!.id as string };
    }
    case 'deletePost': {
      if (!a.postId) throw new InputError('Nothing to delete.');
      await sql`DELETE FROM pod_posts WHERE id = ${a.postId}`;
      return { ok: true };
    }
    case 'deleteComment': {
      if (!a.commentId) throw new InputError('Nothing to delete.');
      await sql`DELETE FROM pod_comments WHERE id = ${a.commentId}`;
      return { ok: true };
    }
    default: throw new InputError('Unknown pod action.');
  }
}
