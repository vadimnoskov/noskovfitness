/**
 * Workout library review (decision 0040): the coach's view of every workout, to mark them Reviewed (the planner proposes
 * only those), hide or delete them, fix their text, and add new ones.
 * - list: every workout at once, compact, so the console can search and filter without "load more";
 * - detail: the original text next to what the planner reads, and what a text check found missing;
 * - read: what the planner would read from a text (nothing is saved);
 * - save: edit a workout's text (it is read again) or add a new one, optionally marking it Reviewed;
 * - action: mark many Reviewed / Needs review / hidden / shown, or delete the ones nobody has done or planned.
 */
import { sql, recheckText, refreshWorkoutTags, checkRow } from '@workspace/fitness-db';
import { readWrittenWorkout, workoutLines, workoutTitle, deriveTags, keyOf, nameOf, movementModality, FAMILY_BY_ID, withCap, type Workout, type MovementRef } from '@workspace/fitness-core';
import { InputError } from './logging';
import { saveLibraryWorkout } from './designer';

type Status = 'todo' | 'reviewed' | 'hidden';
export type LibrarySource = 'cf' | 'mine' | 'coach';
const sourceOf = (s: string | null): LibrarySource => (s === 'published' ? 'cf' : s === 'coach' || s === 'designer' ? 'coach' : 'mine');
const kindOf = (bench: { category?: string } | null, structure: { kind?: string }) => {
  const c = bench?.category;
  if (c === 'girl' || c === 'hero' || c === 'open') return c;
  if (c === 'test' || structure.kind === 'max') return 'test';
  if (structure.kind === 'sets') return 'lift';
  return 'metcon';
};

/** Every workout in the library (the minimal track's home versions are left out: they follow the family's days). */
export async function list() {
  const rows = await sql`
    SELECT w.id, w.name, w.source, w.review_status, w.text_check, w.programmable, w.programmable_reason, w.benchmark, w.structure->>'kind' AS kind,
      left(coalesce(w.original_text, ''), 200) AS text, w.original_text IS DISTINCT FROM coalesce(w.published_text, w.original_text) AS edited,
      s.first::text AS first, r.n AS done, r.last::text AS last, w.created_at::date::text AS added
    FROM workouts w
    LEFT JOIN (SELECT workout_id, min(source_date) AS first FROM workout_sources GROUP BY 1) s ON s.workout_id = w.id
    LEFT JOIN (SELECT workout_id, count(*)::int AS n, max(date) AS last FROM results GROUP BY 1) r ON r.workout_id = w.id
    WHERE coalesce(w.source, '') <> 'minimal track' AND w.review_status <> 'deleted'
    ORDER BY coalesce(s.first, r.last, w.created_at::date) DESC, w.name`;
  return {
    workouts: rows.map((r) => ({
      id: r.id as string, name: (r.name as string | null) ?? null, text: r.text as string, status: r.review_status as Status,
      source: sourceOf(r.source as string | null), draft: r.source === 'designer', kind: kindOf(r.benchmark, { kind: r.kind }),
      check: (r.text_check as 'match' | 'differs' | null) ?? null, reference: !r.programmable, edited: !!r.edited,
      date: (r.first as string | null) ?? (r.last as string | null) ?? (r.added as string), done: (r.done as number | null) ?? 0, lastDone: (r.last as string | null) ?? null,
    })),
  };
}

const workoutOf = (r: Record<string, any>): Workout => ({ id: r.id, name: r.name ?? undefined, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type });
const readingOf = (w: Workout) => ({ male: workoutLines(w, { sex: 'male' }), female: workoutLines(w, { sex: 'female' }) });

async function usage(id: string) {
  const [u] = await sql`SELECT (SELECT count(*)::int FROM results WHERE workout_id = ${id}) AS results,
      (SELECT count(*)::int FROM program_days d WHERE d.main_workout_id = ${id} OR d.practice_workout_id = ${id}
         OR d.alternatives @> jsonb_build_array(jsonb_build_object('candidateId', ${id}::text))) AS days`;
  return { results: u!.results as number, days: u!.days as number };
}

export async function detail(id: string) {
  const [r] = await sql`SELECT w.id, w.name, w.source, w.review_status, w.reviewed_at::text AS reviewed_at, w.structure, w.movements, w.score_type, w.tags,
      w.original_text, w.published_text, w.text_check, w.text_missing, w.programmable, w.programmable_reason, w.benchmark,
      (SELECT array_agg(source_date::text ORDER BY source_date) FROM workout_sources WHERE workout_id = w.id) AS dates
    FROM workouts w WHERE w.id = ${id}`;
  if (!r || r.review_status === 'deleted') throw new InputError('Workout not found.', 404);
  const w = workoutOf(r);
  const used = await usage(id);
  return {
    id, name: (r.name as string | null) ?? null, title: workoutTitle({ ...w, benchmark: r.benchmark ?? undefined }), source: sourceOf(r.source), draft: r.source === 'designer',
    status: r.review_status as Status, reviewedAt: (r.reviewed_at as string | null) ?? null,
    kind: kindOf(r.benchmark, r.structure), text: (r.original_text as string | null) ?? '', publishedText: (r.published_text as string | null) ?? null,
    reading: readingOf(w), tags: r.tags, check: (r.text_check as 'match' | 'differs' | null) ?? null, missing: (r.text_missing as number[] | null) ?? [],
    reference: !r.programmable, reason: (r.programmable_reason as string | null) ?? null, dates: (r.dates as string[] | null) ?? [],
    results: used.results, plannedDays: used.days, canDelete: used.results === 0 && used.days === 0,
  };
}

/** What the planner reads from a written workout (nothing saved). Throws when nothing can be read. */
export function parse(text: string) {
  const p = readWrittenWorkout(text);
  const w = p.workout as Workout | undefined;
  const unknown = ((p as { unknown?: string[] }).unknown ?? []).filter(Boolean);
  if (!w || !w.movements.length) {
    return { ok: false as const, unknown, problem: 'Could not read a workout. Write the format on the first line ("21-15-9 reps, for time of:", "3 rounds for time of:", "AMRAP in 12 minutes:") and one movement per line, e.g. "Thruster, 95/65 lb".' };
  }
  return { ok: true as const, w, unknown };
}

export async function read(text: string) {
  const p = parse(text);
  if (!p.ok) return { ok: false, problem: p.problem, unknown: p.unknown, reading: null, tags: null, check: null, missing: [], title: null };
  const c = checkRow({ structure: p.w.structure, movements: p.w.movements, score_type: p.w.scoreType, original_text: text });
  return {
    ok: !p.unknown.length, problem: p.unknown.length ? `Could not read ${p.unknown.length === 1 ? 'this line' : 'these lines'}: ${p.unknown.slice(0, 3).join('; ')}.` : null,
    unknown: p.unknown, reading: readingOf(p.w), tags: deriveTags(p.w), check: c.check, missing: c.missing ?? [], title: workoutTitle(p.w),
  };
}

/** Which movements a workout has, for searches and counts. */
async function indexMovements(tx: any, id: string, w: Workout) {
  await tx`DELETE FROM workout_movements WHERE workout_id = ${id}`;
  for (const [i, m] of w.movements.entries()) {
    if (!FAMILY_BY_ID[m.movement.family]) continue;
    const key = keyOf(m.movement);
    await tx`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${m.movement.family}, ${nameOf(m.movement)}, ${movementModality({ movement: m.movement })}, ${FAMILY_BY_ID[m.movement.family]!.pattern}, ${tx.json(m.movement as MovementRef as never)})
      ON CONFLICT (key) DO NOTHING`;
    await tx`INSERT INTO workout_movements (workout_id, position, movement_key) VALUES (${id}, ${i}, ${key}) ON CONFLICT DO NOTHING`;
  }
}

/** Store a new reading of a workout whose text stays the same (a movement was added or got a new spelling). */
export async function saveReading(id: string, w: Workout) {
  await sql.begin(async (tx) => {
    await tx`UPDATE workouts SET structure = ${tx.json(w.structure as never)}, movements = ${tx.json(w.movements as never)}, score_type = ${w.scoreType}, tags = ${tx.json(deriveTags(w) as never)} WHERE id = ${id}`;
    await indexMovements(tx, id, w);
  });
  await refreshWorkoutTags(id);
  await recheckText([id]);
}

/** Edit a workout's text (read again; its results stay linked) or add a new workout. Returns the workout's detail. */
export async function save(input: { id?: string | null; text: string; name?: string | null; review: boolean }) {
  const text = input.text.trim();
  const p = parse(text);
  if (!p.ok) throw new InputError(p.problem);
  if (p.unknown.length) throw new InputError(`Could not read: ${p.unknown.slice(0, 3).join('; ')}. Fix ${p.unknown.length === 1 ? 'that line' : 'those lines'} or remove ${p.unknown.length === 1 ? 'it' : 'them'}.`);
  const w = p.w;
  const name = input.name?.trim() || null;
  let id = input.id ?? null;
  if (id) {
    const [cur] = await sql`SELECT id, name FROM workouts WHERE id = ${id} AND review_status <> 'deleted'`;
    if (!cur) throw new InputError('Workout not found.', 404);
    await sql.begin(async (tx) => {
      await tx`UPDATE workouts SET structure = ${tx.json(w.structure as never)}, movements = ${tx.json(w.movements as never)}, score_type = ${w.scoreType},
          tags = ${tx.json(deriveTags(w) as never)}, original_text = ${text}, name = ${input.name === undefined ? cur.name : name}
        WHERE id = ${id}`;
      await indexMovements(tx, id!, w);
    });
    await refreshWorkoutTags(id); // tags from the members' logged times, as for any other workout
  } else {
    id = await saveLibraryWorkout(w, text, 'coach', name ?? workoutTitle(w));
  }
  await recheckText([id]);
  if (input.review) await setStatus([id], 'review');
  return detail(id);
}

export type LibraryAction = 'review' | 'unreview' | 'hide' | 'unhide' | 'delete';

async function setStatus(ids: string[], action: Exclude<LibraryAction, 'delete'>) {
  if (action === 'review') {
    // Reviewed means "the planner may propose it": a reference-only workout the coach reviews becomes programmable.
    return sql`UPDATE workouts SET review_status = 'reviewed', reviewed_at = now(), programmable = true, programmable_reason = NULL
      WHERE id = ANY(${ids}) AND review_status <> 'deleted' RETURNING id`;
  }
  const to = action === 'hide' ? 'hidden' : 'todo';
  const from = action === 'unhide' ? sql`review_status = 'hidden'` : action === 'unreview' ? sql`review_status = 'reviewed'` : sql`review_status <> 'deleted'`;
  return sql`UPDATE workouts SET review_status = ${to}, reviewed_at = NULL WHERE id = ANY(${ids}) AND ${from} RETURNING id`;
}

export async function action(ids: string[], act: LibraryAction) {
  if (act !== 'delete') return { changed: (await setStatus(ids, act)).length, kept: 0 };
  // Delete only what nobody has done or planned; a crossfit.com workout stays as a "deleted" mark so an import doesn't bring it back.
  const free = await sql`SELECT w.id, w.source FROM workouts w WHERE w.id = ANY(${ids}) AND w.review_status <> 'deleted'
      AND NOT EXISTS (SELECT 1 FROM results r WHERE r.workout_id = w.id)
      AND NOT EXISTS (SELECT 1 FROM program_days d WHERE d.main_workout_id = w.id OR d.practice_workout_id = w.id
                      OR d.alternatives @> jsonb_build_array(jsonb_build_object('candidateId', w.id::text)))`;
  const published = free.filter((r) => r.source === 'published').map((r) => r.id as string);
  const other = free.filter((r) => r.source !== 'published').map((r) => r.id as string);
  if (published.length) await sql`UPDATE workouts SET review_status = 'deleted', reviewed_at = NULL WHERE id = ANY(${published})`;
  if (other.length) await sql`DELETE FROM workouts WHERE id = ANY(${other})`;
  return { changed: free.length, kept: ids.length - free.length };
}
