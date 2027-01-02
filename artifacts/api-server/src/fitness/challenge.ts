/**
 * Challenges (decision 0041), e.g. the January challenge: 12 workouts in 4 Sunday-to-Saturday weeks, 3 a week on any
 * days. A workout counts when the member logs it (any result in a challenge week, up to the weekly goal; extras don't
 * add). Everyone in a challenge shares one pod and one program ("Sunday + 2", built from Minimal Equipment). Joining
 * through the challenge's link (or a challenge member's own link) is free until the challenge's trial date.
 */
import { personToday, visibleThrough } from './ahead';
import { sql, challengeWeekStart, challengeWeeks, sourceWeek, weekPicks, byDate, syncChallengeProgram, addDaysIso } from '@workspace/fitness-db';
import { nyDate, workoutTitle, type Workout } from '@workspace/fitness-core';
import { InputError } from './logging';
import { GROUP_ID } from './data';
import { randomBytes } from 'node:crypto';
import { mediaUrl, photosEnabled, jpegFrom, putJpeg, removeMedia } from './media';
import { newCode } from './signin';

type Row = { id: string; name: string; starts: string; ends: string; week_start: number; per_week: number; goal: number; counts: string; reward: string | null;
  reward_ru: string | null; pod_id: string | null; group_id: string | null; source_group_id: string | null; trial_until: string | null; rules: unknown; photo: string | null };
const COLS = sql`id, name, starts::text AS starts, ends::text AS ends, week_start, per_week, goal, counts, reward, reward_ru, pod_id, group_id, source_group_id, trial_until::text AS trial_until, rules, photo`;
const DAY = 86400000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DAY);
const todayIso = () => new Date().toISOString().slice(0, 10);
/**
 * The weeks that count (decision 0080). A short last week, with fewer days than the weekly goal (the January
 * challenge's finale on Sunday, January 31), joins the week before it: that day can make up a missed workout, the
 * phone keeps four rows of dots, and the count never passes the goal.
 */
function countWeeks(c: Row): string[] {
  const all = challengeWeeks(c);
  return all.length > 1 && daysBetween(all[all.length - 1]!, c.ends) + 1 < c.per_week ? all.slice(0, -1) : all;
}
/** The counting week (index into countWeeks) holding a date inside the challenge, or -1. */
function weekIndex(c: Row, weeks: string[], date: string): number {
  if (date < c.starts || date > c.ends || !weeks.length) return -1;
  const i = weeks.indexOf(challengeWeekStart(date, c.week_start));
  return i < 0 ? weeks.length - 1 : i; // not found = the short last week, folded into the one before
}
/** The last day of a counting week: the folded last week runs to the challenge's last day. */
const weekEnd = (c: Row, weeks: string[], i: number) => { const e = addDaysIso(weeks[i]!, 6); return i === weeks.length - 1 && c.ends > e ? c.ends : e; };
const statusOf = (c: Row, date: string) => (date < c.starts ? 'upcoming' : date > c.ends ? 'over' : 'on') as 'upcoming' | 'on' | 'over';

export async function challengeById(id: string): Promise<Row | undefined> {
  return (await sql`SELECT ${COLS} FROM challenges WHERE id = ${id}`)[0] as unknown as Row | undefined;
}

/** The challenge someone is in: the newest one not over for more than two weeks (so the final board still shows). */
export async function challengeOf(athleteId: string, date = todayIso()): Promise<Row | undefined> {
  return (await sql`SELECT ${sql`c.id, c.name, c.starts::text AS starts, c.ends::text AS ends, c.week_start, c.per_week, c.goal, c.counts, c.reward, c.reward_ru, c.pod_id, c.group_id, c.source_group_id, c.trial_until::text AS trial_until, c.rules, c.photo`}
    FROM challenge_members m JOIN challenges c ON c.id = m.challenge_id
    WHERE m.athlete_id = ${athleteId} AND c.ends >= ${addDaysIso(date, -14)} ORDER BY c.starts DESC LIMIT 1`)[0] as unknown as Row | undefined;
}

/** A challenge that is upcoming or running, which a member's friends join through the member's own link. */
export async function openChallengeOf(athleteId: string): Promise<Row | undefined> {
  const c = await challengeOf(athleteId);
  return c && c.ends >= todayIso() ? c : undefined;
}

/** The free period someone has from a challenge (its trial date, if still ahead). */
export async function challengeTrialOf(athleteId: string): Promise<string | null> {
  const [r] = await sql`SELECT max(c.trial_until)::text AS t FROM challenge_members m JOIN challenges c ON c.id = m.challenge_id
    WHERE m.athlete_id = ${athleteId} AND c.trial_until > ${todayIso()}`;
  return (r?.t as string | null) ?? null;
}

/**
 * Put someone in a challenge: its pod (one pod per person, so out of any other) and its program (unless they are in
 * the family program, which stays theirs; their logged workouts still count).
 */
export async function enroll(athleteId: string, challengeId: string, tx: typeof sql = sql) {
  const [c] = await tx`SELECT pod_id, group_id FROM challenges WHERE id = ${challengeId}`;
  if (!c) throw new InputError('Challenge not found.', 404);
  await tx`INSERT INTO challenge_members (challenge_id, athlete_id) VALUES (${challengeId}, ${athleteId}) ON CONFLICT DO NOTHING`;
  // Coaches and the family program's people only join the count and the board: they keep their pod and program,
  // so Vadim and Olga can try a challenge without leaving the family pod.
  const [stay] = await tx`SELECT 1 FROM athletes a WHERE a.id = ${athleteId}
    AND (a.is_coach OR EXISTS (SELECT 1 FROM group_members gm WHERE gm.athlete_id = a.id AND gm.group_id = ${GROUP_ID}))`;
  if (stay) return;
  if (c.pod_id) {
    await tx`DELETE FROM pod_members WHERE athlete_id = ${athleteId} AND pod_id <> ${c.pod_id}`;
    await tx`INSERT INTO pod_members (pod_id, athlete_id) VALUES (${c.pod_id}, ${athleteId}) ON CONFLICT DO NOTHING`;
  }
  if (c.group_id) {
    await tx`DELETE FROM group_members WHERE athlete_id = ${athleteId} AND group_id <> ${c.group_id}`;
    await tx`INSERT INTO group_members (group_id, athlete_id) VALUES (${c.group_id}, ${athleteId}) ON CONFLICT DO NOTHING`;
  }
}

/** Days with a logged result per person per challenge week (week index from 0), from the challenge's first day to its last. */
async function weekCounts(c: Row, athleteIds: string[]): Promise<Map<string, number[]>> {
  const first = challengeWeekStart(c.starts, c.week_start);
  const n = countWeeks(c).length;
  const out = new Map(athleteIds.map((id) => [id, Array.from({ length: n }, () => 0)]));
  if (!athleteIds.length) return out;
  // A day with a logged result is one workout (a test and its part B the same day count once).
  const rows = await sql`SELECT athlete_id, ((date - ${first}::date) / 7)::int AS w, count(DISTINCT date)::int AS n FROM results
    WHERE athlete_id = ANY(${athleteIds}) AND date BETWEEN ${c.starts} AND ${c.ends} GROUP BY 1, 2`;
  // A day in the short last week (decision 0080) adds to the week before it.
  for (const r of rows) { const a = out.get(r.athlete_id as string); if (a && n) a[Math.min(r.w as number, n - 1)]! += r.n as number; }
  return out;
}
const counted = (c: Row, weeks: number[]) => Math.min(c.goal, weeks.reduce((s, n) => s + Math.min(n, c.per_week), 0));

const titleOf = (r: Record<string, any>) => workoutTitle({ name: r.name ?? undefined, structure: r.structure, movements: r.movements, benchmark: r.benchmark ?? undefined } as Workout);

/**
 * Sunday park workouts (decision 0047): a challenge program's Sunday days are the coach's park workout, shown only to
 * people marked as coming to the park. Everyone else sees Sunday as a rest day.
 */
export async function hidesSunday(group: string, athleteId: string): Promise<boolean> {
  const [r] = await sql`SELECT g.track, a.sunday_park FROM groups g, athletes a WHERE g.id = ${group} AND a.id = ${athleteId}`;
  return r?.track === 'challenge' && !r.sunday_park;
}
export async function parkOf(athleteId: string): Promise<boolean> {
  const [r] = await sql`SELECT sunday_park FROM athletes WHERE id = ${athleteId}`;
  return !!r?.sunday_park;
}
export async function setPark(athleteId: string, on: boolean): Promise<{ on: boolean }> {
  const [r] = await sql`UPDATE athletes SET sunday_park = ${on} WHERE id = ${athleteId} RETURNING sunday_park`;
  if (!r) throw new InputError('Person not found.', 404);
  return { on: !!r.sunday_park };
}
export const isSunday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() === 0;

/** The member's challenge for Today: count, weeks, this week's workouts, and the next one to do. */
export async function appChallenge(athleteId: string, date: string, lang: 'en' | 'ru' = 'en', now = personToday(undefined)) {
  const c = await challengeOf(athleteId, date);
  if (!c) return null;
  const weeksAll = countWeeks(c);
  const counts = (await weekCounts(c, [athleteId])).get(athleteId)!;
  const status = statusOf(c, date);
  const wi = status === 'on' ? weekIndex(c, weeksAll, date) : -1;
  const thisWeek = wi >= 0 ? weeksAll[wi]! : null;
  let week: { dayId: string; workoutId: string; title: string; slot: 'sunday' | 'home'; date: string; done: boolean }[] = [];
  if (thisWeek && c.group_id) {
    const end = weekEnd(c, weeksAll, wi);
    await syncChallengeProgram(c.group_id, thisWeek, end);
    const [days, logged] = await Promise.all([
      sql`SELECT d.id, d.date::text AS date, d.origin, w.id AS wid, w.name, w.structure, w.movements, w.benchmark
        FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
        WHERE d.group_id = ${c.group_id} AND d.date BETWEEN ${thisWeek} AND ${end} AND d.status IN ('approved','proposed','done') ORDER BY d.date, d.seq`,
      // Results of this week, and this week's workouts done in another week. A result for one of this program's days in
      // another week marks nothing here (decision 0078).
      sql`SELECT r.day_id, r.workout_id FROM results r LEFT JOIN program_days d ON d.id = r.day_id AND d.group_id = ${c.group_id}
        WHERE r.athlete_id = ${athleteId} AND (d.date BETWEEN ${thisWeek} AND ${end} OR (d.id IS NULL AND r.date BETWEEN ${thisWeek} AND ${end})) ORDER BY r.date, r.created_at`,
    ]);
    // Each logged result marks at most one day: its own day first, otherwise the earliest undone day with that workout.
    const done = new Set<string>();
    const rest = logged.filter((r) => { const d = days.find((x) => x.id === r.day_id); if (d && !done.has(d.id as string)) { done.add(d.id as string); return false; } return true; });
    for (const r of rest) { const d = days.find((x) => x.wid === r.workout_id && !done.has(x.id as string)); if (d) done.add(d.id as string); }
    const [hide, through] = await Promise.all([hidesSunday(c.group_id, athleteId), visibleThrough(c.group_id, now)]);
    week = days.filter((d) => !(hide && isSunday(d.date as string)) && !(through && (d.date as string) > through)).map((d) => ({ dayId: d.id as string, workoutId: d.wid as string, title: titleOf(d), slot: (isSunday(d.date as string) ? 'sunday' : 'home') as 'sunday' | 'home', date: d.date as string, done: done.has(d.id as string) }));
  }
  const weekDone = wi >= 0 && counts[wi]! >= c.per_week;
  const nextDay = weekDone ? undefined : week.find((d) => !d.done);
  const count = counted(c, counts);
  return {
    id: c.id, name: c.name, start: c.starts, end: c.ends, goal: c.goal, perWeek: c.per_week, photo: mediaUrl(c.photo), podId: c.pod_id,
    reward: (lang === 'ru' ? c.reward_ru || c.reward : c.reward) ?? null, status,
    startsInDays: status === 'upcoming' ? daysBetween(date, c.starts) : null,
    count, finished: count >= c.goal,
    weeks: weeksAll.map((start, i) => ({ start, done: Math.min(counts[i] ?? 0, c.per_week) })),
    weekDone, week,
    next: nextDay ? { dayId: nextDay.dayId, workoutId: nextDay.workoutId, date: nextDay.date, slot: nextDay.slot } : null,
    sundayPark: await parkOf(athleteId),
  };
}

/** The challenge pod's board: everyone's count, highest first, and the group total. */
export async function board(athleteId: string, date = todayIso(), lang: 'en' | 'ru' = 'en') {
  const challenge = await appChallenge(athleteId, date, lang);
  if (!challenge) return { challenge: null, board: [], total: 0 };
  const c = (await challengeById(challenge.id))!;
  const people = await sql`SELECT a.id, a.name, a.photo FROM challenge_members m JOIN athletes a ON a.id = m.athlete_id WHERE m.challenge_id = ${c.id}`;
  const counts = await weekCounts(c, people.map((p) => p.id as string));
  const rows = people.map((p) => ({ athleteId: p.id as string, name: p.name as string, photo: mediaUrl(p.photo as string | null), count: counted(c, counts.get(p.id as string)!), me: p.id === athleteId }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { challenge, board: rows, total: rows.reduce((s, r) => s + r.count, 0) };
}

/** After a result is logged: the new count, and whether this one counted. */
export async function afterLog(athleteId: string, resultDate: string) {
  const c = await challengeOf(athleteId, resultDate);
  if (!c || resultDate < c.starts || resultDate > c.ends) return c ? { count: counted(c, (await weekCounts(c, [athleteId])).get(athleteId)!), goal: c.goal, weekDone: false, counted: false } : null;
  const counts = (await weekCounts(c, [athleteId])).get(athleteId)!;
  const wi = weekIndex(c, countWeeks(c), resultDate);
  const n = counts[wi] ?? 0;
  // Counted when it is the day's first result and the week wasn't full yet.
  const [same] = await sql`SELECT count(*)::int AS n FROM results WHERE athlete_id = ${athleteId} AND date = ${resultDate}`;
  return { count: counted(c, counts), goal: c.goal, weekDone: n >= c.per_week, counted: (same?.n as number) === 1 && n <= c.per_week };
}

// ---------- Console ----------

const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'challenge';
const DATE = /^\d{4}-\d\d-\d\d$/;

export type ChallengeInput = { name: string; starts: string; ends: string; perWeek: number; goal: number; reward?: string | null; rewardRu?: string | null;
  trialUntil?: string | null; sourceGroupId?: string | null; podName?: string | null; programName?: string | null };

function check(i: ChallengeInput) {
  if (!i.name.trim() || i.name.length > 80) throw new InputError('Give the challenge a name.');
  if (!DATE.test(i.starts) || !DATE.test(i.ends) || i.ends < i.starts) throw new InputError('Choose the first and last day.');
  if (daysBetween(i.starts, i.ends) > 120) throw new InputError('A challenge can run up to 120 days.');
  if (!(i.perWeek >= 1 && i.perWeek <= 7) || !(i.goal >= 1 && i.goal <= 200)) throw new InputError('Workouts a week: 1 to 7; goal: 1 to 200.');
  if (i.trialUntil && (!DATE.test(i.trialUntil) || i.trialUntil < i.starts)) throw new InputError('Free until: a date after the challenge starts.');
}

/** New challenge: its pod, its "Sunday + 2" program (built from the source program, with the same home location) and its invite link. */
export async function create(coachId: string, i: ChallengeInput) {
  check(i);
  const source = i.sourceGroupId || ((await sql`SELECT id FROM groups WHERE track = 'minimal' ORDER BY id LIMIT 1`)[0]?.id as string | undefined);
  if (!source) throw new InputError('Create the Minimal Equipment program first.');
  const [src] = await sql`SELECT id, default_equipment_id FROM groups WHERE id = ${source}`;
  if (!src) throw new InputError('Program not found.');
  return sql.begin(async (tx) => {
    const taken = new Set((await tx`SELECT id FROM groups`).map((r) => r.id as string));
    let gid = slug(i.name);
    for (let n = 2; taken.has(gid); n++) gid = `${slug(i.name)}-${n}`;
    await tx`INSERT INTO groups (id, name, training_days, track) VALUES (${gid}, ${(i.programName ?? '').trim() || `${i.name.trim()} (Mon–Fri)`}, ${[1, 2, 3, 4, 5]}, 'challenge')`;
    // The same home location as the source program (light dumbbells, jump rope, running).
    const [prof] = src.default_equipment_id ? await tx`SELECT name, items, limits FROM equipment_profiles WHERE id = ${src.default_equipment_id}` : [];
    if (prof) {
      const pid = `${gid}-home`;
      await tx`INSERT INTO equipment_profiles (id, group_id, name, items, limits) VALUES (${pid}, ${gid}, ${prof.name}, ${tx.json(prof.items as never)}, ${tx.json(prof.limits as never)})`;
      await tx`UPDATE groups SET default_equipment_id = ${pid} WHERE id = ${gid}`;
    }
    const [pod] = await tx`INSERT INTO pods (name, kind, group_id) VALUES (${(i.podName ?? '').trim() || i.name.trim()}, 'members', ${gid}) RETURNING id`;
    const [c] = await tx`INSERT INTO challenges (name, starts, ends, week_start, per_week, goal, reward, reward_ru, pod_id, group_id, source_group_id, trial_until)
      VALUES (${i.name.trim()}, ${i.starts}, ${i.ends}, 0, ${i.perWeek}, ${i.goal}, ${i.reward?.trim() || null}, ${i.rewardRu?.trim() || null}, ${pod!.id}, ${gid}, ${source}, ${i.trialUntil || null}) RETURNING id`;
    await tx`INSERT INTO invites (code, kind, inviter_id, label, program_id, pod_id, trial_days, challenge_id)
      VALUES (${newCode()}, 'coach', ${coachId}, ${i.name.trim().slice(0, 80)}, ${gid}, ${pod!.id}, 30, ${c!.id})`;
    return { id: c!.id as string };
  });
}

export async function update(id: string, i: ChallengeInput) {
  check(i);
  if (!i.trialUntil && (await sql`SELECT 1 FROM invites WHERE challenge_id = ${id} AND no_card LIMIT 1`).length) throw new InputError('The WhatsApp group link needs the day billing starts. Keep a date there.');
  const [c] = await sql`UPDATE challenges SET name = ${i.name.trim()}, starts = ${i.starts}, ends = ${i.ends}, per_week = ${i.perWeek}, goal = ${i.goal},
      reward = ${i.reward?.trim() || null}, reward_ru = ${i.rewardRu?.trim() || null}, trial_until = ${i.trialUntil || null} WHERE id = ${id} RETURNING group_id`;
  if (!c) throw new InputError('Challenge not found.', 404);
  // The program keeps going outside the challenge dates (decision 0047); only the counting follows the dates.
  return { id };
}

export async function list() {
  const rows = await sql`SELECT c.id, c.name, c.starts::text AS starts, c.ends::text AS ends, c.goal, (SELECT count(*)::int FROM challenge_members m WHERE m.challenge_id = c.id) AS people
    FROM challenges c ORDER BY c.starts DESC`;
  const today = todayIso();
  return { challenges: rows.map((r) => ({ id: r.id as string, name: r.name as string, start: r.starts as string, end: r.ends as string, goal: r.goal as number, people: r.people as number,
    status: (today < (r.starts as string) ? 'upcoming' : today > (r.ends as string) ? 'over' : 'on') as 'upcoming' | 'on' | 'over' })) };
}

/** The console's view of one challenge: settings, link, people with their week counts, and each week's three workouts. */
export async function detail(id: string, base: string) {
  const c = await challengeById(id);
  if (!c) throw new InputError('Challenge not found.', 404);
  const weeks = countWeeks(c);
  const [inv, group, people, pod, program, source, picks] = await Promise.all([
    sql`SELECT code, uses FROM invites WHERE challenge_id = ${id} AND kind = 'coach' AND NOT no_card AND NOT disabled ORDER BY created_at LIMIT 1`,
    groupLink(id, base),
    sql`SELECT a.id, a.name, a.photo, m.joined_at, i.kind AS via, o.challenge_id = m.challenge_id AS by_group FROM challenge_members m JOIN athletes a ON a.id = m.athlete_id LEFT JOIN invites i ON i.code = a.invited_by LEFT JOIN invites o ON o.code = a.offer_code
      WHERE m.challenge_id = ${id} ORDER BY m.joined_at`,
    c.pod_id ? sql`SELECT name FROM pods WHERE id = ${c.pod_id}` : Promise.resolve([]),
    c.group_id ? sql`SELECT name FROM groups WHERE id = ${c.group_id}` : Promise.resolve([]),
    c.source_group_id ? sql`SELECT name FROM groups WHERE id = ${c.source_group_id}` : Promise.resolve([]),
    sql`SELECT week_start::text AS w, sunday_from::text AS f, sunday_seq FROM challenge_weeks WHERE challenge_id = ${id}`,
  ]);
  const counts = await weekCounts(c, people.map((p) => p.id as string));
  const pickBy = new Map(picks.map((p) => [p.w as string, { sundayFrom: p.f as string | null }]));
  const weekRows = [];
  for (const [wi, w] of weeks.entries()) {
    const days = c.source_group_id ? await sourceWeek(c.source_group_id, GROUP_ID, w) : [];
    const chosen = weekPicks(days, pickBy.get(w));
    const titles = new Map((days.length ? await sql`SELECT id, name, structure, movements, benchmark FROM workouts WHERE id = ANY(${days.map((d) => d.workoutId)})` : []).map((r) => [r.id as string, titleOf(r)]));
    weekRows.push({
      start: w, end: weekEnd(c, weeks, wi),
      options: byDate(days).map((g) => ({ date: g.date, seq: 1, title: g.days.map((d) => titles.get(d.workoutId) ?? 'Workout').join(' + '), status: g.days[0]!.status,
        slot: (chosen.find((p) => p.date.date === g.date)?.slot ?? null) as 'sunday' | 'home' | null })),
      picked: pickBy.has(w),
    });
  }
  const code = inv[0]?.code as string | undefined;
  return {
    id: c.id, name: c.name, start: c.starts, end: c.ends, perWeek: c.per_week, goal: c.goal, reward: c.reward, rewardRu: c.reward_ru, trialUntil: c.trial_until,
    photo: mediaUrl(c.photo), photosEnabled: photosEnabled(),
    status: statusOf(c, todayIso()), pod: (pod[0]?.name as string | undefined) ?? null, program: (program[0]?.name as string | undefined) ?? null,
    source: (source[0]?.name as string | undefined) ?? null, sourceId: c.source_group_id, programId: c.group_id,
    link: code ? `${base.replace(/\/$/, '')}/app/join?i=${code}` : null, linkUses: (inv[0]?.uses as number | undefined) ?? 0, groupLink: group,
    weeks: weekRows,
    people: people.map((p) => {
      const w = counts.get(p.id as string)!;
      return { athleteId: p.id as string, name: p.name as string, photo: mediaUrl(p.photo as string | null), joinedAt: new Date(p.joined_at as string).toISOString(),
        via: p.by_group ? 'group' as const : (p.via as string | null) === 'member' ? 'friend' : p.via ? 'link' : 'coach', weeks: w.map((n) => Math.min(n, c.per_week)), extras: w.reduce((s, n) => s + Math.max(0, n - c.per_week), 0), count: counted(c, w) };
    }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

/** The challenge's no-card link for Olga's WhatsApp group (decision 0048), or null until the coach makes it. */
async function groupLink(id: string, base: string) {
  const [i] = await sql`SELECT i.code, i.disabled, i.expires_on::text AS expires_on, count(a.id)::int AS joined, count(m.athlete_id)::int AS with_card
    FROM invites i LEFT JOIN athletes a ON a.offer_code = i.code LEFT JOIN memberships m ON m.athlete_id = a.id AND m.status IN ('trialing','active','past_due','paused')
    WHERE i.challenge_id = ${id} AND i.no_card GROUP BY i.code ORDER BY i.created_at LIMIT 1`;
  if (!i) return null;
  return { url: `${base.replace(/\/$/, '')}/app/join?i=${i.code}`, expiresOn: i.expires_on as string, joined: i.joined as number, withCard: i.with_card as number,
    status: (i.disabled ? 'off' : nyDate() > (i.expires_on as string) ? 'expired' : 'open') as 'open' | 'expired' | 'off' };
}

/** Coach: makes the group link, moves its last day (also after it has passed: the same link works again), or turns it off and on. */
export async function setGroupLink(id: string, coachId: string, a: { expiresOn?: string; on?: boolean }) {
  return sql.begin(async (tx) => {
    // Locked, so two taps can't make two links.
    const [c] = await tx`SELECT ends::text AS ends, trial_until::text AS trial_until, group_id, pod_id FROM challenges WHERE id = ${id} FOR UPDATE`;
    if (!c) throw new InputError('Challenge not found.', 404);
    if (a.expiresOn !== undefined) {
      if (!DATE.test(a.expiresOn) || Number.isNaN(Date.parse(a.expiresOn))) throw new InputError('Choose the last day the link works.');
      if (a.expiresOn < nyDate()) throw new InputError('Choose today or a later day. To stop the link now, turn it off.');
      if (a.expiresOn > c.ends) throw new InputError("The link can't work longer than the challenge.");
    }
    const [i] = await tx`SELECT code FROM invites WHERE challenge_id = ${id} AND no_card ORDER BY created_at LIMIT 1`;
    if (i) {
      if (a.expiresOn !== undefined) await tx`UPDATE invites SET expires_on = ${a.expiresOn} WHERE code = ${i.code}`;
      if (a.on !== undefined) await tx`UPDATE invites SET disabled = ${!a.on} WHERE code = ${i.code}`;
      return { ok: true };
    }
    if (!c.trial_until) throw new InputError('First set the day billing starts (Edit), so the app knows how long they train free.');
    if (a.expiresOn === undefined) throw new InputError('Choose the last day the link works.');
    await tx`INSERT INTO invites (code, kind, inviter_id, label, program_id, pod_id, trial_days, challenge_id, no_card, expires_on)
      VALUES (${newCode()}, 'coach', ${coachId}, 'WhatsApp group', ${c.group_id}, ${c.pod_id}, 0, ${id}, true, ${a.expiresOn})`;
    return { ok: true };
  });
}

/**
 * Coach: sets or removes the challenge photo shown across the top of the phone's challenge card. The console sends a
 * JPEG already resized to about 1200 px wide; each photo gets a new file name (files are cached for a year) and the
 * old one is removed.
 */
export async function setPhoto(id: string, photo: string | null): Promise<{ ok: true; photo: string | null }> {
  const c = await challengeById(id);
  if (!c) throw new InputError('Challenge not found.', 404);
  let key: string | null = null;
  if (photo) {
    if (!photosEnabled()) throw new InputError("Photos aren't set up on the server yet.", 503);
    const bytes = jpegFrom(photo);
    if (!bytes) throw new InputError('That photo could not be read. Try another one (JPEG, up to 3 MB).');
    key = `challenges/${id}-${randomBytes(4).toString('hex')}.jpg`;
    await putJpeg(key, bytes);
  }
  await sql`UPDATE challenges SET photo = ${key} WHERE id = ${id}`;
  if (c.photo && c.photo !== key) await removeMedia([c.photo]).catch(() => undefined);
  return { ok: true, photo: mediaUrl(key) };
}

/** Coach: which of the week's source workouts is the Sunday one. */
export async function setSunday(id: string, weekStart: string, from: string | null, seq = 1) {
  const c = await challengeById(id);
  if (!c) throw new InputError('Challenge not found.', 404);
  if (!countWeeks(c).includes(weekStart)) throw new InputError('Choose a challenge week.');
  if (from === null) await sql`DELETE FROM challenge_weeks WHERE challenge_id = ${id} AND week_start = ${weekStart}`;
  else await sql`INSERT INTO challenge_weeks (challenge_id, week_start, sunday_from, sunday_seq) VALUES (${id}, ${weekStart}, ${from}, ${seq})
    ON CONFLICT (challenge_id, week_start) DO UPDATE SET sunday_from = EXCLUDED.sunday_from, sunday_seq = EXCLUDED.sunday_seq`;
  if (c.group_id) await syncChallengeProgram(c.group_id, weekStart, addDaysIso(weekStart, 6));
  return { ok: true };
}

export async function addPeople(id: string, athleteIds: string[]) {
  if (!(await challengeById(id))) throw new InputError('Challenge not found.', 404);
  for (const a of athleteIds) await sql.begin((tx) => enroll(a, id, tx as unknown as typeof sql));
  return { ok: true };
}

/** Out of the challenge (they stay in its pod and program until the coach moves them). */
export async function removePerson(id: string, athleteId: string) {
  await sql`DELETE FROM challenge_members WHERE challenge_id = ${id} AND athlete_id = ${athleteId}`;
  return { ok: true };
}
