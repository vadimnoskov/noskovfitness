/**
 * Result logging and personal history. Prescription and performance stay separate: the workout is never edited;
 * a result stores exactly what this person did (including scaled loads) in `performed`.
 */
import { volumeWarningsFor, forgetVolume } from './volume';
import { rxContext, forgetRxContext, weaknessContext, learnedContext, forgetLearned } from './rx-context';
import { lightDays, implementsOf } from './warmups';
import { stimulusFor, individualRx, starterDay, toDumbbell, toMinimal, toIndoor, DB_RX, MIN_RX, type Track, isSingleRepMax, weaknessWork, skillFamiliesToday, amountsMissing } from '@workspace/fitness-core';
import { sql, refreshWorkoutTags, syncFollower } from '@workspace/fitness-db';
import { nameOf, deriveTags, personalize, withCap, coachingNotes, recentResults, compareResult, bestOf, prescribedReps, type Comparison, type PastResult, type Workout, type Result, type LiftSet, type MovementPrescription, type ScoreType, type LoadProfile, type EquipmentProfile } from '@workspace/fitness-core';
import type { User } from './accounts';
import { programOfAthlete, visibleAthleteIds, coachesAthlete, GROUP_ID } from './data';
import { noteFor, type NoteArgs } from './ai-notes';
import { resolveWarmUp } from './warmups';
import { saveLibraryWorkout } from './designer';
import { readWrittenWorkout } from '@workspace/fitness-core';

export class InputError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

const workoutOf = (r: Record<string, any>): Workout => {
  const w: Workout = { id: r.id, name: r.name ?? undefined, structure: r.structure, movements: r.movements, scoreType: r.score_type, ...(r.benchmark ? { benchmark: r.benchmark } : {}) };
  return showWritten(r, w) ? { ...w, originalText: r.original_text } : w;
};

/**
 * Show the workout as written (decision 0040) when the reading can't show all of it: amounts not read, a text check
 * that found numbers missing, or a text the coach wrote or edited. Otherwise the rebuilt lines (they carry every number).
 */
export function showWritten(r: Record<string, any>, w: Workout): boolean {
  if (!r.original_text?.trim()) return false;
  if (amountsMissing(w).length || r.text_check === 'differs' || r.source === 'coach') return true;
  return r.published_text != null && r.published_text !== r.original_text;
}

/** Who may this user log or view results for? */
export async function canActFor(user: User, athleteId: string) {
  return user.id === athleteId || (await visibleAthleteIds(user)).has(athleteId);
}

/** A person, their standing load setting, and the equipment at a program day's location. */
async function personFor(athleteId: string) {
  const [a] = await sql`SELECT id, name, sex, units, load_profile, birth_year, starter, track FROM athletes WHERE id = ${athleteId}`;
  if (!a) throw new InputError('Unknown athlete.');
  const learned = await learnedContext(a.id as string, a.sex as 'male' | 'female');
  return { learned, id: a.id as string, name: a.name as string, sex: a.sex as 'male' | 'female', units: a.units as 'lb' | 'kg', loadProfile: (a.load_profile as LoadProfile | null) ?? null, birthYear: (a.birth_year as number | null) ?? null,
    starter: (a.starter as { from?: string; beginner?: boolean } | null) ?? null, track: (a.track as Track | null) ?? null };
}

/** The person's own version (their Rx) of a program day's workout: profile + location + the coach's override for that day. */
export async function versionFor(dayId: string, athleteId: string) {
  const [[d], person, ctx] = await Promise.all([
    sql`
      SELECT d.id, d.date, d.status, d.equipment_profile_id, d.warm_up AS day_warm_up, w.warm_up AS workout_warm_up, w.id AS wid, w.name, w.structure, w.movements, w.score_type, w.benchmark, w.tags, w.original_text, w.text_check, w.published_text, w.source,
             e.id AS eid, e.name AS ename, e.items, v.changes AS override, coalesce(v.rx_standard, false) AS rx_standard
      FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
      LEFT JOIN equipment_profiles e ON e.id = d.equipment_profile_id
      LEFT JOIN athlete_versions v ON v.day_id = d.id AND v.athlete_id = ${athleteId}
      WHERE d.id = ${dayId}
        AND EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = d.group_id AND gm.athlete_id = ${athleteId})`,
    personFor(athleteId),
    rxContext(athleteId),
  ]);
  if (!d) throw new InputError('Program day not found.');
  const written = workoutOf({ id: d.wid, name: d.name, structure: withCap(d.structure, d.original_text), movements: d.movements, score_type: d.score_type, benchmark: d.benchmark, original_text: d.original_text, text_check: d.text_check, published_text: d.published_text, source: d.source });
  // A person on the dumbbell track inside a full-equipment program does the dumbbell version, when there is one.
  // …and a person on the minimal-equipment track, the minimal version (light dumbbells, no high-skill gymnastics).
  const dbVersion = person.track === 'dumbbell' ? toDumbbell(written) : person.track === 'minimal' ? toMinimal(written)?.workout : undefined;
  const standard = dbVersion ? { ...dbVersion, id: written.id } : written;
  const location: EquipmentProfile | undefined = d.eid ? { id: d.eid, name: d.ename, items: d.items } : undefined;
  const override = Array.isArray(d.override) && d.override.length
    ? Object.fromEntries((d.override as { index: number; to: number }[]).map((o) => [o.index, o.to])) : undefined;
  const v = personalize(standard, person, location, override);
  // Age on the day, counted as the youngest it can be from the birth year (so a teen is never treated as an adult early).
  const age = person.birthYear ? Number(String(d.date instanceof Date ? d.date.toISOString() : d.date).slice(0, 4)) - person.birthYear - 1 : null;
  const teenMax = age !== null && age < 18 && isSingleRepMax(v.workout);
  const dayStr = String(d.date instanceof Date ? d.date.toISOString() : d.date).slice(0, 10);
  // A beginner's first weeks (starter tests): half volume, no single-rep max.
  const beginnerDay = person.starter?.beginner ? starterDay(person.starter.from, dayStr) : undefined;
  const rx = d.rx_standard ? { workout: v.workout, changes: [], suggestions: [], predicted: undefined } : individualRx(v.workout, d.tags, ctx.pace, ctx.level, age, beginnerDay);
  const trackChange = !dbVersion ? [] : person.track === 'minimal'
    ? [{ kind: 'track' as const, text: `minimal-equipment track: home version with light dumbbells (Rx ${MIN_RX.male}/${MIN_RX.female} lb per hand), no high-skill gymnastics` }]
    : [{ kind: 'track' as const, text: `dumbbell track: barbell and kettlebell movements as their dumbbell versions (Rx ${DB_RX.male}/${DB_RX.female} lb per hand)` }];
  return { day: d, person, standard, version: rx.workout, changes: v.changes, override: !!override, location: location?.name,
    rx: { changes: [...trackChange, ...rx.changes], suggestions: rx.suggestions, predicted: rx.predicted, standard: !!d.rx_standard, teenMax, pace: ctx.pace, paceN: ctx.paceN, level: ctx.level } };
}

/**
 * This person did the program day `d` on another date (decision 0078): there is a result for that day and its workout
 * with another date, and none on the day itself. For them the workout belongs to the date they did it. If the coach put
 * another workout on the day since, that one is still to do.
 */
export const doneElsewhere = (athlete: any) => sql`(
  EXISTS (SELECT 1 FROM results mr WHERE mr.day_id = d.id AND mr.athlete_id = ${athlete} AND mr.workout_id = d.main_workout_id AND mr.date <> d.date)
  AND NOT EXISTS (SELECT 1 FROM results mr WHERE mr.day_id = d.id AND mr.athlete_id = ${athlete} AND mr.workout_id = d.main_workout_id AND mr.date = d.date))`;

/**
 * The planned workout(s) for a date, as this person's own version, plus what they already logged that day.
 * `moves` (the phone app, decision 0078): workouts from other days done on this date come first, and this date's
 * workouts done on another date are left out.
 */
export async function getToday(date: string, athleteId: string, opts?: { group?: string; skipSync?: boolean; moves?: boolean }) {
  // Each person sees their own program's days (the family's, or their coach's program for them).
  const group = opts?.group ?? (await programOfAthlete(athleteId));
  if (!opts?.skipSync) await syncFollower(group, GROUP_ID, date, date);
  const [own, taken, results, checkInRows] = await Promise.all([
    sql`
      SELECT d.id, d.date::text AS date FROM program_days d
      WHERE d.group_id = ${group} AND d.date = ${date} AND d.status IN ('proposed','approved','done')
        ${opts?.moves ? sql`AND NOT ${doneElsewhere(athleteId)}` : sql``} ORDER BY d.seq`,
    opts?.moves ? sql`
      SELECT d.id, d.date::text AS date FROM program_days d
      JOIN results r ON r.day_id = d.id AND r.workout_id = d.main_workout_id
      WHERE r.athlete_id = ${athleteId} AND r.date = ${date} AND d.date <> ${date} AND d.group_id = ${group}
      GROUP BY d.id, d.date ORDER BY max(r.created_at) DESC` : Promise.resolve([]),
    myResults(athleteId, sql`r.date = ${date}`),
    sql`SELECT feeling FROM check_ins WHERE athlete_id = ${athleteId} AND date = ${date}`,
  ]);
  const [c] = checkInRows;
  const planned = [];
  const light = own.length ? await lightDays(group, date, date) : new Map<string, true | 'mobility'>();
  for (const d of [...taken, ...own]) {
    const moved = d.date !== date;
    const v = await versionFor(d.id, athleteId);
    const [history, weaknesses, vol] = await Promise.all([
      previousOn(v.standard.id, athleteId, date),
      v.day.status === 'done' ? Promise.resolve(null) : weaknessContext(athleteId),
      v.day.status === 'done' ? Promise.resolve(new Map<string, string[]>()) : volumeWarningsFor([{ id: athleteId, name: v.person.name }], [{ date, workout: v.version }], date, group),
    ]);
    planned.push({
      dayId: d.id, moved, status: v.day.status, workout: v.version, standard: v.standard, changes: v.changes, override: v.override, location: v.location, tags: v.day.tags,
      totalReps: prescribedReps(v.version), previous: history.slice(0, 5), previousCount: history.length,
      best: bestOf(v.standard.scoreType, history) ?? null, coaching: coachingNotes(v.version, history, date),
      warmUp: resolveWarmUp(v.standard, v.day.tags, v.day.day_warm_up, v.day.workout_warm_up, { date, implementsAvailable: implementsOf(v.day.items), longPractice: !moved && planned.length === taken.length && light.get(date) }),
      rx: v.rx,
      // Personal weakness work (L2: in the warm-up, without pre-fatigue); not on done days.
      weaknessWork: weaknesses ? weaknessWork(weaknesses, v.version, date, skillFamiliesToday(v.standard, date)) ?? null : null,
      stimulus: stimulusFor(v.version, v.day.tags, {
        // Recent times (last two years), so a best from years ago doesn't set today's window.
        bestSec: recentResults(history, date).filter((h) => h.completed && h.score.timeSec).reduce<number | undefined>((a, h) => (a === undefined || h.score.timeSec! < a ? h.score.timeSec : a), undefined),
        lastSec: history.find((h) => h.completed && h.score.timeSec)?.score.timeSec,
      }),
      volumeWarnings: vol.get(`${athleteId}|${date}`) ?? [],
    });
  }
  return { date, planned, results, checkIn: (c?.feeling as number | undefined) ?? null };
}

/** The AI-written plan for one person on one program day (null when AI notes are off or the call failed). */
export async function getCoachingNote(dayId: string, athleteId: string): Promise<{ note: { approach: string; tips: string[] } | null; model?: string; edited?: string }> {
  const [e] = await sql`SELECT body FROM plan_edits WHERE day_id = ${dayId} AND athlete_id = ${athleteId}`;
  if (e) return { note: null, edited: e.body as string };
  return noteFor(await coachingNoteArgs(dayId, athleteId));
}

/** Coach's own text for one person's plan on a day; empty text removes it (back to the AI or built-in plan). */
export async function setPlanNote(dayId: string, athleteId: string, text: string) {
  const body = text.replace(/\r\n/g, '\n').trim();
  const [d] = await sql`SELECT id FROM program_days WHERE id = ${dayId}`;
  if (!d) throw new InputError('Program day not found.');
  if (!body) await sql`DELETE FROM plan_edits WHERE day_id = ${dayId} AND athlete_id = ${athleteId}`;
  else await sql`INSERT INTO plan_edits (day_id, athlete_id, body) VALUES (${dayId}, ${athleteId}, ${body})
    ON CONFLICT (day_id, athlete_id) DO UPDATE SET body = EXCLUDED.body, edited_at = now()`;
  return { ok: true };
}

/** The facts an AI note for this person and day is written from. */
export async function coachingNoteArgs(dayId: string, athleteId: string): Promise<NoteArgs> {
  const v = await versionFor(dayId, athleteId);
  const [a] = await sql`SELECT birth_year FROM athletes WHERE id = ${athleteId}`;
  const [d] = await sql`SELECT d.date::text AS date, d.coach_note, w.original_text FROM program_days d JOIN workouts w ON w.id = d.main_workout_id WHERE d.id = ${dayId}`;
  const previous = await previousOn(v.standard.id, athleteId, d!.date);
  return {
    dayId, athleteId, birthYear: a?.birth_year ?? null, date: d!.date, sex: v.person.sex, units: v.person.units,
    workoutText: (d!.original_text as string | null) ?? workoutTitleText(v.standard), version: v.version, changes: v.changes.map((c) => `${nameOf(v.standard.movements[c.index]!.movement)} ${c.from ?? '?'} → ${c.to} ${c.unit}`),
    previous, coachNote: d!.coach_note,
  };
}
const workoutTitleText = (w: Workout) => [w.name, ...w.movements.map((m) => `${m.reps ?? ''} ${nameOf(m.movement)}`.trim())].filter(Boolean).join('\n');

/** This person's earlier results on a workout (before a date), newest first, in the shape coaching and comparison use. */
/** On the home track: their own track, or a member of a minimal-equipment program (they get indoor versions of runs). */
export async function onHomeTrack(athleteId: string): Promise<boolean> {
  const [r] = await sql`SELECT (a.track = 'minimal' OR EXISTS (SELECT 1 FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.athlete_id = a.id AND g.track IN ('minimal', 'challenge'))) AS home
    FROM athletes a WHERE a.id = ${athleteId}`;
  return !!r?.home;
}

/** Earlier results of this workout, leaving out indoor versions (a run swapped for indoor moves isn't comparable). */
export async function previousOn(workoutId: string, athleteId: string, before: string): Promise<(PastResult & { id: string; notes: string | null })[]> {
  const rows = await sql`SELECT id, date::text AS date, score, as_prescribed, completed, notes FROM results
    WHERE workout_id = ${workoutId} AND athlete_id = ${athleteId} AND date < ${before} AND COALESCE(performed->>'indoor', '') <> 'true' ORDER BY date DESC, created_at DESC LIMIT 50`;
  return rows.map((r) => ({ id: r.id, date: r.date, score: r.score, rx: r.as_prescribed, completed: r.completed, notes: r.notes }));
}

/** Coach sets (or resets) one person's weights for one program day. */
export async function setAthleteVersion(user: User, input: { dayId: string; athleteId: string; reset?: boolean; standardVolume?: boolean; loads?: { index: number; value: number }[] }) {
  if (!(await coachesAthlete(user, input.athleteId))) throw new InputError('Only the coach can change a version.', 403);
  if (input.reset) { await sql`DELETE FROM athlete_versions WHERE day_id = ${input.dayId} AND athlete_id = ${input.athleteId}`; return { ok: true }; }
  if (input.standardVolume !== undefined) {
    const base = await versionFor(input.dayId, input.athleteId);
    await sql`INSERT INTO athlete_versions (day_id, athlete_id, workout, changes, rx_standard) VALUES (${input.dayId}, ${input.athleteId}, ${sql.json(base.version as never)}, '[]'::jsonb, ${input.standardVolume})
      ON CONFLICT (day_id, athlete_id) DO UPDATE SET rx_standard = EXCLUDED.rx_standard`;
    return { ok: true };
  }
  const base = await versionFor(input.dayId, input.athleteId);
  const override = (input.loads ?? []).map((l) => ({ index: Math.floor(l.index), to: num(l.value, 2000) })).filter((o): o is { index: number; to: number } => o.to !== undefined && o.index >= 0 && o.index < base.standard.movements.length);
  const v = personalize(base.standard, base.person, undefined, Object.fromEntries(override.map((o) => [o.index, o.to])));
  await sql`INSERT INTO athlete_versions (day_id, athlete_id, workout, changes) VALUES (${input.dayId}, ${input.athleteId}, ${sql.json(v.workout as never)}, ${sql.json(override as never)})
    ON CONFLICT (day_id, athlete_id) DO UPDATE SET workout = EXCLUDED.workout, changes = EXCLUDED.changes`;
  return { ok: true };
}

export async function myResults(athleteId: string, where: any, limit = 200, offset = 0) {
  const rows = await sql`
    SELECT r.id, r.date::text AS date, r.score, r.as_prescribed, r.completed, r.notes, r.source, r.performed, r.day_id,
           r.entered_by, w.id AS workout_id, w.name, w.structure, w.movements, w.score_type, w.benchmark
    FROM results r JOIN workouts w ON w.id = r.workout_id
    WHERE r.athlete_id = ${athleteId} AND ${where}
    ORDER BY r.date DESC, r.created_at DESC, r.id LIMIT ${limit} OFFSET ${offset}`;
  return rows.map((r) => ({
    id: r.id, date: r.date, score: r.score as Result['score'], rx: r.as_prescribed, completed: r.completed, notes: r.notes,
    source: r.source, editable: r.source === 'app', dayId: r.day_id, performed: r.performed as Workout,
    workout: workoutOf({ id: r.workout_id, name: r.name, structure: r.structure, movements: r.movements, score_type: r.score_type, benchmark: r.benchmark }),
  }));
}

export async function getHistory(athleteId: string, opts: { q?: string; offset?: number; limit?: number }) {
  const limit = Math.min(100, Math.max(1, opts.limit ?? 40));
  const offset = Math.max(0, Math.floor(opts.offset ?? 0));
  const q = opts.q?.trim();
  const where = sql`TRUE
    ${q ? sql`AND (w.name ILIKE ${'%' + q + '%'} OR w.original_text ILIKE ${'%' + q + '%'} OR w.movements::text ILIKE ${'%' + q.toLowerCase().replace(/\s+/g, '-') + '%'})` : sql``}`;
  const results = await myResults(athleteId, where, limit + 1, offset);
  const [{ total } = { total: 0 }] = await sql`SELECT count(*)::int AS total FROM results WHERE athlete_id = ${athleteId}`;
  return { results: results.slice(0, limit), more: results.length > limit, total };
}

export async function getWorkoutDetail(workoutId: string, athleteId: string) {
  const [w] = await sql`SELECT id, name, structure, movements, score_type, benchmark, tags, original_text, text_check, published_text, source, repeat_every_days, repeat_times, repeat_until::text AS repeat_until, repeat_from::text AS repeat_from,
    (SELECT max(source_date)::text FROM workout_sources s WHERE s.workout_id = workouts.id) AS published FROM workouts WHERE id = ${workoutId}`;
  if (!w) throw new InputError('Workout not found.', 404);
  const results = await myResults(athleteId, sql`r.workout_id = ${workoutId}`);
  return { workout: workoutOf({ ...w, structure: withCap(w.structure, w.original_text) }), tags: w.tags, originalText: w.original_text, results,
    published: w.published ?? null, repeat: w.repeat_every_days ? { everyDays: w.repeat_every_days, times: w.repeat_times ?? null, until: w.repeat_until ?? null, from: w.repeat_from ?? null } : null };
}

export interface SearchFilters {
  kind?: string; domain?: string; modality?: string; done?: string; offset?: number;
  /** any benchmark, the Girls, the Heroes, tests (benchmark tests and max efforts: max reps, max set) or lift tests (rep maxes). */
  benchmark?: string;
  /** Has this movement (part of its name, e.g. "strict pull-up"). */
  movement?: string;
  /** popular (most done here, the default), recent (published latest) or name. */
  sort?: string;
}

/** A published date written as 250819, 2025-08-19 or 8/19/2025. */
function dateTerm(t: string): string | undefined {
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d\d)(\d\d)(\d\d)$/))) return `20${m[1]}-${m[2]}-${m[3]}`;
  if ((m = t.match(/^(\d{4})-(\d\d)-(\d\d)$/))) return t;
  if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
  return undefined;
}

/** SQL conditions on `workouts w` for what the coach typed: every word somewhere, or the date it was published. */
export function textMatch(q: string) {
  const terms = q.trim().toLowerCase().split(/\s+/).filter((t) => t.length >= 2).slice(0, 6);
  const dates = terms.map(dateTerm).filter((d): d is string => !!d);
  return [
    ...terms.filter((t) => !dateTerm(t)).map((t) => sql`(w.name ILIKE ${'%' + t + '%'} OR w.original_text ILIKE ${'%' + t + '%'}
      OR EXISTS (SELECT 1 FROM workout_movements wm JOIN movements mv ON mv.key = wm.movement_key WHERE wm.workout_id = w.id AND mv.name ILIKE ${'%' + t + '%'}))`),
    ...(dates.length ? [sql`EXISTS (SELECT 1 FROM workout_sources s WHERE s.workout_id = w.id AND s.source_date IN ${sql(dates)})`] : []),
  ];
}

/**
 * Find any workout: every word must appear in the name, the written text or a movement name ("echo bike 50 seconds");
 * a date finds the workout published that day. Filters: structure, time domain, which modalities, done by anyone or not.
 */
export async function searchWorkouts(q: string, f: SearchFilters = {}) {
  const text = textMatch(q);
  const filtered = !!(f.kind || f.domain || f.modality || f.done || f.benchmark || f.movement);
  if (!text.length && !filtered) return { workouts: [], total: 0 };
  const mods = f.modality ? [...f.modality] : [];
  const where = [
    ...text,
    ...(f.kind ? [sql`w.structure->>'kind' = ${f.kind}`] : []),
    ...(f.domain ? [sql`w.tags->>'timeDomain' = ${f.domain}`] : []),
    // Exactly these modalities (e.g. M = machine and running only).
    ...(mods.length ? [sql`(SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}') FROM jsonb_array_elements_text(w.tags->'modalityPattern') x) = ${mods.sort()}::text[]`] : []),
    ...(f.benchmark === 'any' ? [sql`w.benchmark IS NOT NULL`] : f.benchmark === 'girl' || f.benchmark === 'hero' ? [sql`w.benchmark->>'category' = ${f.benchmark}`]
      : f.benchmark === 'test' ? [sql`(w.benchmark->>'category' IN ('test','lift') OR (w.structure->>'kind' = 'max' AND jsonb_array_length(w.movements) <= 2))`]
      : f.benchmark === 'liftTest' ? [sql`(w.benchmark->>'category' = 'lift' OR (w.structure->>'kind' = 'max' AND w.structure->>'what' = 'load') OR (w.structure->>'kind' = 'sets' AND jsonb_array_length(w.movements) = 1))`] : []),
    ...(f.movement?.trim() ? [sql`EXISTS (SELECT 1 FROM workout_movements wm JOIN movements mv ON mv.key = wm.movement_key WHERE wm.workout_id = w.id AND mv.name ILIKE ${'%' + f.movement.trim().slice(0, 40) + '%'})`] : []),
    ...(f.done === 'yes' ? [sql`EXISTS (SELECT 1 FROM results r2 WHERE r2.workout_id = w.id)`] : f.done === 'no' ? [sql`NOT EXISTS (SELECT 1 FROM results r2 WHERE r2.workout_id = w.id)`] : []),
  ];
  const cond = where.reduce((a, c) => sql`${a} AND ${c}`, sql`jsonb_array_length(w.movements) > 0`);
  const [{ total }] = await sql`SELECT count(*)::int AS total FROM workouts w WHERE ${cond}`;
  const rows = await sql`
    SELECT w.id, w.name, w.structure, w.movements, w.score_type, w.benchmark, w.original_text,
      (SELECT count(*)::int FROM results r WHERE r.workout_id = w.id) AS times,
      (SELECT max(date)::text FROM results r WHERE r.workout_id = w.id) AS last_done,
      (SELECT max(source_date)::text FROM workout_sources s WHERE s.workout_id = w.id) AS published
    FROM workouts w WHERE ${cond}
    ORDER BY ${f.sort === 'recent' ? sql`published DESC NULLS LAST, w.name` : f.sort === 'name' ? sql`w.name NULLS LAST, published DESC NULLS LAST`
      : sql`(w.benchmark IS NOT NULL) DESC, times DESC, published DESC NULLS LAST, w.name`} LIMIT 25 OFFSET ${Math.max(0, Math.min(5000, f.offset ?? 0))}`;
  return { total, workouts: rows.map((r) => ({ workout: workoutOf(r), times: r.times, lastDone: r.last_done, published: r.published, text: r.original_text ?? null })) };
}

// ---------- logging ----------

export interface LogInput {
  athleteId: string; date: string; workoutId: string; dayId?: string;
  /** Edit this result (entered in the app, same person and workout) instead of adding one. */
  resultId?: string;
  /** Made by the phone for each new result: saving the same clientId again returns the first save. */
  clientId?: string;
  asPrescribed: boolean; completed: boolean;
  score: { timeSec?: number; rounds?: number; reps?: number; loads?: number[]; sets?: LiftSet[]; distanceM?: number; calories?: number };
  /** Weights actually used, per movement index, in the athlete's units. */
  loads?: { index: number; value: number; unit?: 'lb' | 'kg' }[];
  /** What was changed when not Rx (e.g. "jumping pull-ups, 35 lb"). */
  scaling?: string;
  notes?: string;
  /** Done as the indoor (no running) version: saved as scaled, marked in what was performed, never compared with runs. */
  indoor?: boolean;
}

const num = (v: unknown, max: number) => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new InputError('Check the numbers in your score.');
  return n;
};

/** A heavy day's sets as sent by the phone, with only sensible values kept. */
export function cleanSets(sets: LiftSet[] | undefined): LiftSet[] {
  return (sets ?? []).slice(0, 100).flatMap((x) => {
    const load = num(x.load, 2000), reps = num(x.reps, 1000), rest = num(x.restSec, 6 * 3600), lift = num(x.lift, 20);
    if (load === undefined || reps === undefined) return [];
    return [{ load, reps: Math.round(reps), ...(x.warmUp ? { warmUp: true } : {}), ...(x.missed ? { missed: true } : {}),
      ...(rest !== undefined ? { restSec: Math.round(rest) } : {}), ...(lift ? { lift: Math.floor(lift) } : {}) }];
  });
}

/** Keep only the score fields that make sense for this workout's score type. */
export function cleanScore(type: ScoreType, s: LogInput['score'], completed: boolean): Result['score'] {
  const out: Result['score'] = {};
  const timeSec = num(s.timeSec, 6 * 3600), rounds = num(s.rounds, 1000), reps = num(s.reps, 100000);
  const distanceM = num(s.distanceM, 500000), calories = num(s.calories, 10000);
  const loads = (s.loads ?? []).map((l) => num(l, 2000)).filter((l): l is number => l !== undefined);
  const sets = cleanSets(s.sets);
  switch (type) {
    case 'time':
      if (completed) { if (!timeSec) throw new InputError('Enter your time.'); out.timeSec = timeSec; }
      else { if (reps === undefined) throw new InputError('Enter the reps you completed before the time cap.'); out.reps = reps; if (timeSec) out.timeSec = timeSec; }
      break;
    case 'rounds-reps':
      if (rounds === undefined) throw new InputError('Enter the rounds you completed.');
      out.rounds = Math.floor(rounds); out.reps = Math.floor(reps ?? 0);
      break;
    case 'load':
      if (!loads.length) throw new InputError('Enter at least one weight.');
      out.loads = loads;
      if (sets.length) out.sets = sets;
      break;
    case 'reps': if (reps === undefined) throw new InputError('Enter your reps.'); out.reps = reps; break;
    case 'distance': if (!distanceM) throw new InputError('Enter the distance.'); out.distanceM = distanceM; break;
    case 'calories': if (!calories) throw new InputError('Enter the calories.'); out.calories = calories; break;
    // A lift on the clock written without a score keeps the weights that were logged.
    case 'none': if (loads.length) { out.loads = loads; if (sets.length) out.sets = sets; } break;
  }
  return out;
}

export async function logResult(user: User, input: LogInput): Promise<{ ok: true; id: string; comparison: Comparison; duplicate: boolean }> {
  if (!await canActFor(user, input.athleteId)) throw new InputError('You can only log your own results.', 403);
  // A retried save (the phone syncing after being offline) returns the first one instead of adding a duplicate.
  if (input.clientId && !input.resultId) {
    const first = await savedFor(input.clientId, input.athleteId);
    if (first) return first;
  }
  const [athlete] = await sql`SELECT id, sex, units, track FROM athletes WHERE id = ${input.athleteId}`;
  if (!athlete) throw new InputError('Unknown athlete.');
  const [w] = await sql`SELECT id, name, structure, movements, score_type, benchmark FROM workouts WHERE id = ${input.workoutId}`;
  if (!w) throw new InputError('Workout not found.', 404);
  if (input.resultId) {
    const [old] = await sql`SELECT athlete_id, workout_id, source, day_id, score FROM results WHERE id = ${input.resultId}`;
    if (!old) throw new InputError('Result not found.', 404);
    if (old.source !== 'app') throw new InputError('Imported history cannot be edited here.', 403);
    if (old.athlete_id !== input.athleteId || old.workout_id !== input.workoutId) throw new InputError('That result is for another person or workout.');
    input = { ...input, dayId: old.day_id ?? undefined };
    // The console's form doesn't show the recorded sets (or the weights of a lift written without a score): keep them
    // when the weights weren't changed.
    const was = old.score as Result['score'], sent = input.score.loads;
    if (was?.loads?.length && !input.score.sets && (w.score_type === 'none' && !sent?.length || JSON.stringify(sent) === JSON.stringify(was.loads))) {
      input = { ...input, score: { ...input.score, loads: was.loads, ...(was.sets ? { sets: was.sets } : {}) } };
    }
  }
  if (input.dayId) {
    const [d] = await sql`SELECT id FROM program_days WHERE id = ${input.dayId}`;
    if (!d) throw new InputError('Program day not found.');
  }
  const written = workoutOf(w);
  // On the dumbbell track (the athlete's own), what was done is the dumbbell version.
  const dbv = athlete.track === 'dumbbell' ? toDumbbell(written) : athlete.track === 'minimal' ? toMinimal(written)?.workout : undefined;
  const asLogged = dbv ? { ...dbv, id: written.id } : written;
  const indoor = input.indoor ? toIndoor(asLogged)?.workout : undefined;
  if (input.indoor && !indoor) throw new InputError('This workout has no run, so there is no indoor version.');
  if (indoor) input = { ...input, asPrescribed: false, scaling: ['Indoor version (no running)', input.scaling?.trim()].filter(Boolean).join('; ') };
  const workout = indoor ?? asLogged;
  const sex = athlete.sex as 'male' | 'female';
  // What was actually done: the prescription with this athlete's loads (Rx for their sex, or the scaled loads entered).
  const movements: MovementPrescription[] = workout.movements.map((m, i) => {
    // The weights actually used (the form pre-fills the Rx for this person's sex; scaled weights replace it).
    const scaled = input.loads?.find((l) => l.index === i);
    if (scaled) {
      const value = num(scaled.value, 2000);
      if (value === undefined) return m;
      return { ...m, load: { ...(m.load ?? {}), unit: scaled.unit ?? (athlete.units as 'lb' | 'kg'), [sex]: value } };
    }
    return m;
  });
  // Which version was done: their own (personal) Rx when logged "as prescribed" against a program day, else the standard.
  const mine = input.dayId && input.asPrescribed ? (await versionFor(input.dayId, input.athleteId)).version.version : undefined;
  const performed: Workout = { ...workout, movements, ...(mine && !indoor ? { version: mine } : {}), ...(indoor ? { indoor: true } : {}) } as Workout;
  const score = cleanScore(workout.scoreType, input.score, input.completed);
  const tags = deriveTags(performed, { resultSec: score.timeSec, amrapRounds: score.rounds, sex });
  const notes = [input.scaling?.trim() ? `Scaled: ${input.scaling.trim()}` : '', input.notes?.trim() ?? ''].filter(Boolean).join('\n').slice(0, 2000) || null;
  const [row] = input.resultId
    ? await sql`UPDATE results SET date = ${input.date}, performed = ${sql.json(performed as never)}, as_prescribed = ${input.asPrescribed},
        completed = ${input.completed}, score = ${sql.json(score as never)}, tags = ${sql.json(tags as never)}, notes = ${notes}, entered_by = ${user.id}
        WHERE id = ${input.resultId} RETURNING id`
    : await sql`
    INSERT INTO results (athlete_id, date, day_id, workout_id, performed, as_prescribed, completed, score, tags, notes, source, entered_by, client_id)
    VALUES (${input.athleteId}, ${input.date}, ${input.dayId ?? null}, ${input.workoutId}, ${sql.json(performed as never)}, ${input.asPrescribed},
            ${input.completed}, ${sql.json(score as never)}, ${sql.json(tags as never)}, ${notes}, 'app', ${user.id}, ${input.clientId ?? null})
    ON CONFLICT (client_id) DO NOTHING
    RETURNING id`;
  // Two saves of the same clientId at once: the other one won; return it.
  if (!row) {
    const first = input.clientId ? await savedFor(input.clientId, input.athleteId) : undefined;
    if (first) return first;
    throw new InputError('The result could not be saved. Try again.', 409);
  }
  // Every result updates what the person's profile has learned (weights, pace, conditioning, usual volume).
  forgetLearned(input.athleteId); forgetRxContext(input.athleteId); forgetVolume(input.athleteId);
  // Indoor times say nothing about the workout as written (its stimulus, its tags), and aren't compared with runs.
  if (score.timeSec && !indoor) await refreshWorkoutTags(input.workoutId);
  const earlier = indoor ? [] : await previousOn(input.workoutId, input.athleteId, input.date);
  const comparison = compareResult(workout.scoreType, { date: input.date, score, rx: input.asPrescribed, completed: input.completed }, earlier);
  return { ok: true, id: row.id as string, comparison, duplicate: false };
}

/** The result already saved with this clientId (for this person), with its comparison, or undefined. */
async function savedFor(clientId: string, athleteId: string) {
  const [r] = await sql`SELECT r.id, r.athlete_id, r.date::text AS date, r.workout_id, r.score, r.as_prescribed, r.completed, w.score_type
    FROM results r JOIN workouts w ON w.id = r.workout_id WHERE r.client_id = ${clientId}`;
  if (!r) return undefined;
  if (r.athlete_id !== athleteId) throw new InputError('That result id is already used.', 409);
  const earlier = await previousOn(r.workout_id as string, athleteId, r.date as string);
  const comparison = compareResult(r.score_type as ScoreType, { date: r.date, score: r.score, rx: r.as_prescribed, completed: r.completed }, earlier);
  return { ok: true as const, id: r.id as string, comparison, duplicate: true };
}

/** Only results entered in the app can be deleted (imported history is never rewritten). */
/**
 * The coach adds a workout to the library from its written text, as the main site writes it ("Max reps strict pull-ups",
 * "5 rounds for time of: …"). The same structure and movements already saved are reused. Returns its id.
 */
export async function createWorkout(text: string, name?: string) {
  const p = readWrittenWorkout(text);
  const w = p.workout;
  if (!w || !w.movements.length) throw new InputError('Could not read the workout. Write one movement per line, e.g. "Max reps strict pull-ups" or "21-15-9 reps for time of:" then the movements.');
  const unknown = (p as { unknown?: string[] }).unknown;
  if (unknown?.length) throw new InputError(`Could not read: ${unknown.slice(0, 3).join('; ')}.`);
  const id = await saveLibraryWorkout(w, text.trim(), 'coach', name?.trim() || undefined);
  return { ok: true, id };
}

export async function deleteResult(user: User, id: string) {
  const [r] = await sql`SELECT athlete_id, source, workout_id FROM results WHERE id = ${id}`;
  if (!r) throw new InputError('Result not found.', 404);
  if (r.source !== 'app') throw new InputError('Imported history cannot be deleted here.', 403);
  if (!await canActFor(user, r.athlete_id)) throw new InputError('You can only delete your own results.', 403);
  await sql`DELETE FROM results WHERE id = ${id}`;
  forgetLearned(r.athlete_id as string); forgetRxContext(r.athlete_id as string); forgetVolume(r.athlete_id as string);
  if (r.workout_id) await refreshWorkoutTags(r.workout_id as string);
  return { ok: true };
}
