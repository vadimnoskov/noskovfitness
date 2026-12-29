/**
 * Pods: small accountability groups with a week grid (who trained) and a chat with cheers and comments.
 * The family pod is made on first use from the family program's members; anyone in the family program who is in no
 * pod goes there. Other pods are made and filled by the coach in the console (decision 0027: coach-placed, one pod
 * per person, no rotation).
 */
import { unreadAnswers } from './ask-coach';
import { scoreText, workoutTitle, type Result, type Workout } from '@workspace/fitness-core';
import { sql } from '@workspace/fitness-db';
import type { AppPod, AppPodComment, AppPodPost, AppPodUnread, CoachPods, PodNotify } from '@workspace/api-zod';
import { randomUUID } from 'node:crypto';
import { GROUP_ID, programOfAthlete, coachesAthlete } from './data';
import { jpegFrom, mediaUrl, photosEnabled, putJpeg } from './media';
import { InputError, doneElsewhere } from './logging';
import { nearestTo, podPlaces, requestsFor } from './nearby-pods';
import { cleanZip } from '@workspace/fitness-core';
import { placeOf } from './zips';
import type { User } from './accounts';

const FAMILY_POD = 'Noskov family';
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The family pod: made once, with every member of the family program and every coach in it. */
async function familyPod(): Promise<string> {
  let [p] = await sql`SELECT id FROM pods WHERE kind = 'family' LIMIT 1`;
  if (!p) [p] = await sql`INSERT INTO pods (name, kind, group_id) VALUES (${FAMILY_POD}, 'family', ${GROUP_ID}) RETURNING id`;
  // Only people in no pod: someone the coach placed in another pod stays there.
  await sql`INSERT INTO pod_members (pod_id, athlete_id) SELECT ${p!.id}, a.id FROM athletes a
    WHERE (a.is_coach OR EXISTS (SELECT 1 FROM group_members gm WHERE gm.athlete_id = a.id AND gm.group_id = ${GROUP_ID}))
      AND NOT EXISTS (SELECT 1 FROM pod_members x WHERE x.athlete_id = a.id) ON CONFLICT DO NOTHING`;
  return p!.id as string;
}

/** The pod a person is in: their own placement, or the family pod for the family program. */
export async function podOf(athleteId: string): Promise<string | null> {
  const [m] = await sql`SELECT pod_id FROM pod_members WHERE athlete_id = ${athleteId} ORDER BY joined_at LIMIT 1`;
  if (m) return m.pod_id as string;
  const coach = (await sql`SELECT 1 FROM athletes WHERE id = ${athleteId} AND is_coach`).length > 0;
  if (!coach && (await programOfAthlete(athleteId)) !== GROUP_ID) return null;
  const id = await familyPod();
  const [again] = await sql`SELECT 1 FROM pod_members WHERE pod_id = ${id} AND athlete_id = ${athleteId}`;
  return again ? id : null;
}

async function requirePod(user: User): Promise<string> {
  const id = await podOf(user.id);
  if (!id) throw new InputError("You're not in a pod yet. Olga or Vadim will place you.", 404);
  return id;
}

/** Someone else's post or comment is new when it came after the person last opened the Pod. */
const isNewFor = (r: Record<string, any>, me: string, seen: Date | null) => !!seen && r.athlete_id !== me && new Date(r.created_at) > seen;
const commentOf = (r: Record<string, any>, me: string, seen: Date | null = null): AppPodComment => ({
  id: r.id, author: { id: r.athlete_id, name: r.name, photo: mediaUrl(r.author_photo) }, body: r.body, createdAt: new Date(r.created_at).toISOString(), mine: r.athlete_id === me,
  isNew: isNewFor(r, me, seen),
});

/**
 * The chat, the post with the latest activity (a new post or a new comment) first, like Facebook groups; a cheer
 * doesn't move a post up. `seen` marks what's new for the person.
 */
export async function postsOf(podId: string, me: string, where = sql`TRUE`, limit = 50, seen: Date | null = null): Promise<AppPodPost[]> {
  const rows = await sql`
    SELECT p.id, p.athlete_id, a.name, a.photo AS author_photo, p.body, p.created_at, p.result_id, p.kind, p.pinned, p.photo,
           r.score, r.completed, r.performed, w.id AS workout_id, w.name AS workout_name, w.structure, w.movements, w.score_type,
           (SELECT count(*)::int FROM pod_cheers c WHERE c.post_id = p.id) AS cheers,
           EXISTS (SELECT 1 FROM pod_cheers c WHERE c.post_id = p.id AND c.athlete_id = ${me}) AS cheered,
           ARRAY(SELECT split_part(ca.name, ' ', 1) FROM pod_cheers c JOIN athletes ca ON ca.id = c.athlete_id WHERE c.post_id = p.id ORDER BY c.created_at) AS cheered_by,
           GREATEST(p.created_at, (SELECT max(cm.created_at) FROM pod_comments cm WHERE cm.post_id = p.id)) AS last_activity
    FROM pod_posts p JOIN athletes a ON a.id = p.athlete_id
    LEFT JOIN results r ON r.id = p.result_id LEFT JOIN workouts w ON w.id = r.workout_id
    WHERE p.pod_id = ${podId} AND ${where}
    ORDER BY p.pinned DESC, last_activity DESC LIMIT ${limit}`;
  const ids = rows.map((r) => r.id as string);
  const comments = ids.length ? await sql`SELECT c.id, c.post_id, c.athlete_id, a.name, a.photo AS author_photo, c.body, c.created_at FROM pod_comments c
    JOIN athletes a ON a.id = c.athlete_id WHERE c.post_id = ANY(${ids}::uuid[]) ORDER BY c.created_at` : [];
  return rows.map((r) => {
    const w = r.workout_id ? { id: r.workout_id, name: r.workout_name ?? undefined, structure: r.structure, movements: r.movements, scoreType: r.score_type } as Workout : null;
    return {
      id: r.id, author: { id: r.athlete_id, name: r.name, photo: mediaUrl(r.author_photo) }, body: r.body ?? '', createdAt: new Date(r.created_at).toISOString(),
      result: w ? { workoutId: w.id, title: workoutTitle(w), score: scoreText({ score: r.score as Result['score'], completed: !!r.completed }, (r.performed as Workout | null) ?? w) } : null,
      cheers: r.cheers, cheered: !!r.cheered, cheeredBy: (r.cheered_by ?? []) as string[], mine: r.athlete_id === me,
      comments: comments.filter((c) => c.post_id === r.id).map((c) => commentOf(c, me, seen)),
      isNew: isNewFor(r, me, seen), lastActivity: new Date(r.last_activity).toISOString(),
      kind: r.kind === 'best' ? 'best' : 'post', pinned: !!r.pinned, photo: mediaUrl(r.photo),
    };
  });
}

/** The pod screen: members, Monday to Sunday of this week (trained, rest days), the latest posts. */
export async function view(user: User, today: string): Promise<AppPod> {
  const podId = await podOf(user.id);
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(monday); x.setUTCDate(monday.getUTCDate() + i); return iso(x); });
  const { notify, shareBests } = await settingsOf(user.id);
  const extra = { notify, shareBests, canPin: false, photos: photosEnabled() };
  if (!podId) return { pod: null, week: [], weekStart: days[0]!, posts: [], ...extra };
  // Opening the Pod marks everything seen (the badge clears); this visit still shows what was new.
  const [seenRow] = await sql`SELECT COALESCE(seen_at, joined_at) AS seen FROM pod_members WHERE pod_id = ${podId} AND athlete_id = ${user.id}`;
  await sql`UPDATE pod_members SET seen_at = now() WHERE pod_id = ${podId} AND athlete_id = ${user.id}`;
  const seen = seenRow ? new Date(seenRow.seen) : null;
  const [pod] = await sql`SELECT id, name, kind FROM pods WHERE id = ${podId}`;
  const members = await sql`SELECT a.id, a.name, a.photo FROM pod_members m JOIN athletes a ON a.id = m.athlete_id WHERE m.pod_id = ${podId}
    ORDER BY (a.id = ${user.id}) DESC, a.is_coach DESC, a.birth_year NULLS FIRST, a.name`;
  const ids = members.map((m) => m.id as string);
  const trained = await sql`SELECT DISTINCT athlete_id, date::text AS date FROM results WHERE athlete_id = ANY(${ids}) AND date BETWEEN ${days[0]!} AND ${days[6]!}`;
  // Rest days: nothing planned in the member's own program that day.
  const groupOf = new Map((await sql`SELECT DISTINCT ON (athlete_id) athlete_id, group_id FROM group_members WHERE athlete_id = ANY(${ids})
    ORDER BY athlete_id, (group_id = ${GROUP_ID}) DESC, group_id`).map((r) => [r.athlete_id as string, r.group_id as string]));
  const planned = await sql`SELECT group_id, date::text AS date FROM program_days WHERE date BETWEEN ${days[0]!} AND ${days[6]!}
    AND status IN ('proposed','approved','done') AND group_id = ANY(${[...new Set(groupOf.values())]})`;
  const has = new Set(trained.map((r) => `${r.athlete_id}|${String(r.date).slice(0, 10)}`));
  // A workout someone did on another day leaves its own day (decision 0078).
  const moved = await sql`SELECT m.athlete_id, d.date::text AS date, bool_and(${doneElsewhere(sql`m.athlete_id`)}) AS away
    FROM unnest(${ids}::text[]) AS m(athlete_id) JOIN program_days d ON d.date BETWEEN ${days[0]!} AND ${days[6]!} AND d.status IN ('proposed','approved','done')
    JOIN group_members g ON g.athlete_id = m.athlete_id AND g.group_id = d.group_id GROUP BY 1, 2`;
  const away = new Set(moved.filter((r) => r.away).map((r) => `${r.athlete_id}|${String(r.date).slice(0, 10)}`));
  const plan = new Set(planned.map((r) => `${r.group_id}|${String(r.date).slice(0, 10)}`));
  const week = members.map((m) => ({
    athleteId: m.id as string, name: m.name as string,
    trained: days.map((x) => has.has(`${m.id}|${x}`)),
    rest: days.map((x) => away.has(`${m.id}|${x}`) || !plan.has(`${groupOf.get(m.id as string) ?? GROUP_ID}|${x}`)),
  }));
  return {
    pod: { id: pod!.id, name: pod!.name, kind: pod!.kind, members: members.map((m) => ({ id: m.id as string, name: m.name as string, photo: mediaUrl(m.photo as string | null) })) },
    week, weekStart: days[0]!, posts: await postsOf(podId, user.id, sql`TRUE`, 50, seen), ...extra, canPin: await mayPin(user, ids),
  };
}

/** A coach of anyone else in the pod may pin (Olga's weekly question). */
async function mayPin(user: User, memberIds: string[]): Promise<boolean> {
  if (user.isCoach) return true;
  for (const id of memberIds) if (id !== user.id && (await coachesAthlete(user, id))) return true;
  return false;
}

async function settingsOf(athleteId: string): Promise<{ notify: PodNotify; shareBests: boolean }> {
  const [a] = await sql`SELECT pod_notify, pod_share_bests FROM athletes WHERE id = ${athleteId}`;
  return { notify: (a?.pod_notify ?? 'all') as PodNotify, shareBests: a?.pod_share_bests ?? true };
}

/**
 * The Pod tab's badge: what others did since the person last opened the Pod. 'all' = new posts, comments, and cheers on
 * your posts; 'mine' = comments on your posts or in conversations you commented in, and cheers on your posts.
 */
export async function unread(user: User): Promise<Omit<AppPodUnread, 'coach'>> {
  const { notify, shareBests } = await settingsOf(user.id);
  const podId = await podOf(user.id);
  if (!podId || notify === 'none') return { count: 0, notify, shareBests };
  const me = user.id;
  // "@Olga" anywhere in a post or comment (not inside a word).
  const mention = `(^|[^[:alnum:]_])@${user.name.split(' ')[0]!.replace(/[^\p{L}\p{N}_-]/gu, '')}([^[:alnum:]_]|$)`;
  const [r] = await sql`
    WITH s AS (SELECT COALESCE(seen_at, joined_at) AS t FROM pod_members WHERE pod_id = ${podId} AND athlete_id = ${me})
    SELECT
      (SELECT count(*)::int FROM pod_posts p, s WHERE p.pod_id = ${podId} AND p.athlete_id <> ${me} AND p.created_at > s.t) AS posts,
      (SELECT count(*)::int FROM pod_comments c JOIN pod_posts p ON p.id = c.post_id, s WHERE p.pod_id = ${podId} AND c.athlete_id <> ${me} AND c.created_at > s.t) AS comments,
      (SELECT count(*)::int FROM pod_comments c JOIN pod_posts p ON p.id = c.post_id, s WHERE p.pod_id = ${podId} AND c.athlete_id <> ${me} AND c.created_at > s.t
        AND (p.athlete_id = ${me} OR c.body ~* ${mention} OR EXISTS (SELECT 1 FROM pod_comments x WHERE x.post_id = p.id AND x.athlete_id = ${me}))) AS my_comments,
      (SELECT count(*)::int FROM pod_posts p, s WHERE p.pod_id = ${podId} AND p.athlete_id <> ${me} AND p.created_at > s.t AND p.body ~* ${mention}) AS my_posts,
      (SELECT count(*)::int FROM pod_cheers ch JOIN pod_posts p ON p.id = ch.post_id, s WHERE p.pod_id = ${podId} AND p.athlete_id = ${me} AND ch.athlete_id <> ${me} AND ch.created_at > s.t) AS cheers`;
  const count = notify === 'all' ? r!.posts + r!.comments + r!.cheers : r!.my_posts + r!.my_comments + r!.cheers;
  return { count, notify, shareBests };
}

export async function setSettings(user: User, s: { notify?: PodNotify; shareBests?: boolean }): Promise<AppPodUnread> {
  if (s.notify) await sql`UPDATE athletes SET pod_notify = ${s.notify} WHERE id = ${user.id}`;
  if (s.shareBests !== undefined) await sql`UPDATE athletes SET pod_share_bests = ${s.shareBests} WHERE id = ${user.id}`;
  return { ...(await unread(user)), coach: await unreadAnswers(user.id) };
}

/** Pin a post to the top of the chat (one per pod: pinning another unpins the old one), or unpin it. */
export async function pin(user: User, postId: string, pinned: boolean) {
  const podId = await requirePod(user);
  const [p] = await sql`SELECT id FROM pod_posts WHERE id = ${postId} AND pod_id = ${podId}`;
  if (!p) throw new InputError('Post not found.', 404);
  const members = (await sql`SELECT athlete_id FROM pod_members WHERE pod_id = ${podId}`).map((m) => m.athlete_id as string);
  if (!(await mayPin(user, members))) throw new InputError('Only a coach can pin posts.', 403);
  await sql.begin(async (tx) => {
    if (pinned) await tx`UPDATE pod_posts SET pinned = false WHERE pod_id = ${podId} AND pinned`;
    await tx`UPDATE pod_posts SET pinned = ${pinned} WHERE id = ${postId}`;
  });
  return { ok: true };
}

/**
 * A new best, posted by itself to the person's pod when they beat their old score (if they haven't turned it off in
 * Profile). `vsBest` is how it compares, e.g. "0:38 faster". If the result is already in the pod (they shared it),
 * that post becomes the "new best" one instead of a second post.
 */
export async function postBest(athleteId: string, resultId: string, vsBest: string | undefined) {
  const podId = await podOf(athleteId);
  if (!podId || !(await settingsOf(athleteId)).shareBests) return;
  const note = vsBest && !/^same/.test(vsBest) ? `New best: ${vsBest}!` : 'New best!';
  const [shared] = await sql`SELECT id, body FROM pod_posts WHERE result_id = ${resultId} AND pod_id = ${podId}`;
  if (shared) { await sql`UPDATE pod_posts SET kind = 'best', body = ${shared.body ? shared.body : note} WHERE id = ${shared.id}`; return; }
  await sql`INSERT INTO pod_posts (pod_id, athlete_id, body, result_id, kind) VALUES (${podId}, ${athleteId}, ${note}, ${resultId}, 'best')`;
}

const clean = (s: string) => s.replace(/\r\n/g, '\n').trim().slice(0, 1000);

export async function post(user: User, body: string, resultId?: string, photo?: string): Promise<AppPodPost> {
  const podId = await requirePod(user);
  const text = clean(body);
  if (!text && !resultId && !photo) throw new InputError('Write something first.');
  let photoKey: string | null = null;
  if (photo) {
    if (!photosEnabled()) throw new InputError("Photos aren't set up on the server yet.", 503);
    const bytes = jpegFrom(photo);
    if (!bytes) throw new InputError('That photo could not be read. Try another one (JPEG, up to 3 MB).');
    photoKey = `pods/${randomUUID()}.jpg`;
    await putJpeg(photoKey, bytes);
  }
  if (resultId) {
    const [r] = await sql`SELECT 1 FROM results WHERE id = ${resultId} AND athlete_id = ${user.id}`;
    if (!r) throw new InputError('You can only share your own results.', 403);
    const [already] = await sql`SELECT id FROM pod_posts WHERE result_id = ${resultId} AND pod_id = ${podId}`;
    if (already) return (await postsOf(podId, user.id, sql`p.id = ${already.id}`, 1))[0]!;
  }
  const [p] = await sql`INSERT INTO pod_posts (pod_id, athlete_id, body, result_id, photo) VALUES (${podId}, ${user.id}, ${text}, ${resultId ?? null}, ${photoKey}) RETURNING id`;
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
  return commentOf({ ...c, name: user.name, author_photo: user.photo }, user.id);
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
  if (await sql`SELECT 1 FROM athletes WHERE is_coach OR id IN (SELECT athlete_id FROM group_members WHERE group_id = ${GROUP_ID}) LIMIT 1`.then((r) => r.length)) await familyPod();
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
  const places = await podPlaces();
  const placeOf_ = new Map(places.map((p) => [p.id, p]));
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
    const place = placeOf_.get(p.id as string);
    return { id: p.id as string, name: p.name as string, kind: p.kind as 'family' | 'members', members: mine, trainedWeek, lastActivity, posts7d: a?.posts ?? 0, quiet,
      zip: place?.zip ?? null, area: place?.nearArea ?? '', listed: p.kind === 'members' && (place?.listed ?? true) };
  }).filter((p) => user.isCoach || p.members.length || p.kind === 'members');
  // Everyone in no pod, also people in no program, so the coach can always place them.
  const unplaced = [...visible].filter((id) => !placed.has(id))
    .map((id) => ({ id, name: '', programName: programOf.get(id) ?? 'No program', area: '', nearest: [] as { podId: string; name: string; distance: string }[] }));
  if (unplaced.length) {
    const rows = new Map((await sql`SELECT id, name, zip FROM athletes WHERE id = ANY(${unplaced.map((u) => u.id)})`).map((r) => [r.id as string, r]));
    for (const u of unplaced) {
      const r = rows.get(u.id);
      u.name = (r?.name as string) ?? u.id;
      const zip = (r?.zip as string | null) ?? null, at = placeOf(zip);
      u.area = at ? `${at.city}, ${at.state}` : '';
      u.nearest = nearestTo(zip, places);
    }
  }
  return { pods: out, unplaced: unplaced.sort((a, b) => a.name.localeCompare(b.name)), requests: await requestsFor(visible) };
}

export async function coachPodPosts(user: User, podId: string) {
  const [p] = await sql`SELECT 1 FROM pods WHERE id = ${podId}`;
  if (!p) throw new InputError('Pod not found.', 404);
  return { posts: await postsOf(podId, user.id) };
}

export interface PodAction { action: string; podId?: string; name?: string; athleteId?: string; body?: string; postId?: string; commentId?: string; pinned?: boolean; zip?: string | null }

/** Put someone in a pod (one pod per person); any open ask to join a pod is answered by it. */
async function placeIn(athleteId: string, podId: string) {
  await sql.begin(async (tx) => {
    await tx`DELETE FROM pod_members WHERE athlete_id = ${athleteId} AND pod_id <> ${podId}`;
    await tx`INSERT INTO pod_members (pod_id, athlete_id) VALUES (${podId}, ${athleteId}) ON CONFLICT DO NOTHING`;
    await tx`DELETE FROM pod_requests WHERE athlete_id = ${athleteId}`;
  });
}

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
      await placeIn(a.athleteId, p.id);
      return { ok: true, id: p.id };
    }
    case 'approve': case 'decline': {
      // An ask to join a nearby pod (decision 0037): yes places them in the pod they asked for.
      if (!a.athleteId || !(await mayCoach(a.athleteId))) throw new InputError('You can only place people you coach.', 403);
      const [r] = await sql`SELECT pod_id FROM pod_requests WHERE athlete_id = ${a.athleteId}`;
      if (!r) throw new InputError('That ask was already answered or taken back.', 404);
      if (a.action === 'approve') await placeIn(a.athleteId, r.pod_id as string);
      else await sql`DELETE FROM pod_requests WHERE athlete_id = ${a.athleteId}`;
      return { ok: true, id: r.pod_id as string };
    }
    case 'setZip': {
      const p = await pod();
      const blank = !a.zip || !a.zip.trim();
      const zip = blank ? null : cleanZip(a.zip);
      if (!blank && (!zip || !placeOf(zip))) throw new InputError('Type a 5-digit US ZIP code we know, like 33431.');
      await sql`UPDATE pods SET zip = ${zip} WHERE id = ${p.id}`;
      return { ok: true, id: p.id };
    }
    case 'list': case 'unlist': {
      const p = await pod();
      if (p.kind === 'family') throw new InputError('The family pod is never shown to others.');
      await sql`UPDATE pods SET listed = ${a.action === 'list'} WHERE id = ${p.id}`;
      return { ok: true, id: p.id };
    }
    case 'post': {
      const p = await pod();
      const text = clean(a.body ?? '');
      if (!text) throw new InputError('Write something first.');
      const r = await sql.begin(async (tx) => {
        if (a.pinned) await tx`UPDATE pod_posts SET pinned = false WHERE pod_id = ${p.id} AND pinned`;
        const [row] = await tx`INSERT INTO pod_posts (pod_id, athlete_id, body, pinned) VALUES (${p.id}, ${user.id}, ${text}, ${!!a.pinned}) RETURNING id`;
        return row!;
      });
      return { ok: true, id: r.id as string };
    }
    case 'pin': case 'unpin': {
      // One pinned post per pod: Olga's question for the week.
      const [post] = a.postId ? await sql`SELECT pod_id FROM pod_posts WHERE id = ${a.postId}` : [];
      if (!post) throw new InputError('Post not found.', 404);
      await sql.begin(async (tx) => {
        if (a.action === 'pin') await tx`UPDATE pod_posts SET pinned = false WHERE pod_id = ${post.pod_id} AND pinned`;
        await tx`UPDATE pod_posts SET pinned = ${a.action === 'pin'} WHERE id = ${a.postId!}`;
      });
      return { ok: true };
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
