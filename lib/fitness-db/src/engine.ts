/**
 * Database side of the programming engine: loads the picture (history, plan, library, policy, equipment),
 * runs the pure planner from @nf/core, and saves proposed days.
 */
import {
  isHeavyDay, isShortMix, dayStress, plan, blocked, withDefaults, workMinutes, keyOf, withCap, trainingDatesBetween, addDays,
  type Candidate, type PastDay, type ProgrammingPolicy, type EquipmentProfile, type Workout, type WorkoutTags, powerPoints, weaknessGrid, plannerWeakness, usualVolume, type UsualVolume, writtenPractice, type Track, type PlanInput,
} from '@workspace/fitness-core';
import { sql } from './client';
import { trackCandidates, saveConversions } from './tracks';

export async function getPolicy(groupId: string): Promise<ProgrammingPolicy> {
  const [r] = await sql`SELECT policy FROM programming_policy WHERE group_id = ${groupId}`;
  return withDefaults(r?.policy);
}
export async function savePolicy(groupId: string, p: ProgrammingPolicy) {
  await sql`INSERT INTO programming_policy (group_id, policy) VALUES (${groupId}, ${sql.json(p as never)})
            ON CONFLICT (group_id) DO UPDATE SET policy = EXCLUDED.policy, updated_at = now()`;
}

export async function getGroup(groupId: string) {
  const [g] = await sql`SELECT id, name, training_days, default_equipment_id, track FROM groups WHERE id = ${groupId}`;
  return g as { id: string; name: string; training_days: number[]; default_equipment_id: string | null; track: Track };
}

export async function getEquipmentProfiles(groupId: string): Promise<EquipmentProfile[]> {
  return (await sql`SELECT id, name, items, limits FROM equipment_profiles WHERE group_id = ${groupId} ORDER BY name`) as unknown as EquipmentProfile[];
}

/** Every workout in the library that the engine may propose. */
export async function loadCandidates(): Promise<Candidate[]> {
  const rows = await sql`
    SELECT w.id, w.name, w.structure, w.movements, w.score_type, w.benchmark, w.tags, w.original_text, w.repeat_every_days, w.repeat_until::text AS repeat_until, w.repeat_times, w.repeat_since::text AS repeat_since, w.repeat_from::text AS repeat_from,
      (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY (r.score->>'timeSec')::numeric) FROM results r WHERE r.workout_id = w.id AND r.score ? 'timeSec') AS med
    FROM workouts w
    -- Only workouts the coach reviewed (decision 0040), plus any the coach set to repeat.
    WHERE ((w.programmable AND w.review_status = 'reviewed') OR (w.repeat_every_days IS NOT NULL AND w.review_status NOT IN ('hidden', 'deleted')))
      AND jsonb_array_length(w.movements) > 0 AND w.score_type <> 'none'
      AND coalesce(w.name, '') !~* '(warm-?up|lifting$|mobility|stretch)'`;
  return rows.map((r) => {
    const workout: Workout = { id: r.id, name: r.name ?? undefined, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type };
    return {
      id: r.id, workout, tags: r.tags as WorkoutTags, benchmark: r.benchmark, minutes: workMinutes(workout, r.med ? Number(r.med) : undefined),
      ...(writtenPractice(r.original_text) ? { practice: true } : {}),
      repeat: r.repeat_every_days ? { everyDays: r.repeat_every_days, ...(r.repeat_until ? { until: r.repeat_until } : {}), ...(r.repeat_from ? { from: r.repeat_from } : {}),
        ...(r.repeat_times ? { times: r.repeat_times, since: r.repeat_since ?? undefined } : {}) } : null,
    };
  });
}

/** The program's history (its members' results, one entry per date) plus its planned days, from `from` on. */
async function loadPicture(groupId: string, from: string, exclude?: { from: string; to: string; keep?: string[] }) {
  const [res, planned] = await Promise.all([
    sql`
      SELECT r.date::text AS date, w.id, w.tags, w.benchmark, w.structure, w.movements, w.score_type, array_agg(DISTINCT wm.movement_key) AS keys
      FROM results r JOIN workouts w ON w.id = r.workout_id JOIN workout_movements wm ON wm.workout_id = w.id
      WHERE r.date >= ${from} AND r.athlete_id IN (SELECT athlete_id FROM group_members WHERE group_id = ${groupId})
      GROUP BY r.date, w.id`,
    sql`
      SELECT d.date::text AS date, w.id, w.tags, w.benchmark, w.structure, w.movements, w.score_type, array_agg(DISTINCT wm.movement_key) AS keys
      FROM program_days d JOIN workouts w ON w.id = d.main_workout_id JOIN workout_movements wm ON wm.workout_id = w.id
      WHERE d.group_id = ${groupId} AND d.status IN ('approved','proposed') AND d.date >= ${from}
        ${exclude ? sql`AND NOT (d.status = 'proposed' AND d.date BETWEEN ${exclude.from} AND ${exclude.to} AND d.date <> ALL(${exclude.keep ?? []}::date[]))` : sql``}
      GROUP BY d.date, w.id`,
  ]);
  const byDate = new Map<string, PastDay>();
  const work = new Map<string, Workout[]>();
  const lastWorkout = new Map<string, string>(), lastMovement = new Map<string, string>();
  for (const r of [...res, ...planned]) {
    const d: PastDay = byDate.get(r.date) ?? { date: r.date, workoutIds: [], tags: [], movementKeys: [], heavy: false, benchmarkCount: 0, liftTestCount: 0 };
    if (!d.workoutIds.includes(r.id)) {
      d.workoutIds.push(r.id); d.tags.push(r.tags); d.movementKeys.push(...r.keys);
      const w: Workout = { id: r.id, structure: r.structure, movements: r.movements, scoreType: r.score_type };
      work.set(r.date, [...(work.get(r.date) ?? []), w]);
      if (isShortMix(r.tags, workMinutes(w))) d.shortMix = (d.shortMix ?? 0) + 1;
      d.kinds = [...(d.kinds ?? []), w.structure.kind];
      d.heavy ||= isHeavyDay(r.tags);
      if (r.benchmark && r.benchmark.category !== 'lift') d.benchmarkCount++;
      if (r.benchmark?.category === 'lift') d.liftTestCount = (d.liftTestCount ?? 0) + 1;
    }
    byDate.set(r.date, d);
    if ((lastWorkout.get(r.id) ?? '') < r.date) lastWorkout.set(r.id, r.date);
    for (const k of r.keys) if ((lastMovement.get(k) ?? '') < r.date) lastMovement.set(k, r.date);
  }
  for (const [date, d] of byDate) d.stress = dayStress(work.get(date) ?? []);
  return { history: [...byDate.values()], lastWorkout, lastMovement };
}

/**
 * Propose workouts for every open training day in [from, to]. Existing proposed days in the range are replaced; approved
 * and done days, and the ones the coach chose or moved, are kept and taken into account (`replaceMine` replaces those
 * too: the coach asked for a new pick for that very day).
 */
export async function proposeRange(groupId: string, from: string, to: string, opts: { extraDates?: string[]; monoOnly?: boolean; replaceMine?: boolean } = {}) {
  // A program that follows another (the minimal-equipment track) gets its days from that program, not the planner,
  // except an extra day the coach adds there by hand ("+ Add" on a rest day).
  if (['minimal', 'challenge'].includes((await getGroup(groupId))?.track ?? '') && !(opts.extraDates?.length && from === to)) return { planned: 0, skippedDates: 0 };
  const { proposals, policy, dates, keep, profileFor } = await planRange(groupId, from, to, opts);
  await sql.begin(async (tx) => {
    await tx`DELETE FROM program_days WHERE group_id = ${groupId} AND status = 'proposed' AND date BETWEEN ${from} AND ${to} AND date <> ALL(${keep}::date[])`;
    for (const p of proposals) {
      await tx`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
        VALUES (${groupId}, ${p.date}, (SELECT coalesce(max(seq), 0) + 1 FROM program_days WHERE group_id = ${groupId} AND date = ${p.date}), 'proposed', ${profileFor(p.date).id}, ${p.candidateId},
          ${tx.json({ by: 'engine', score: p.score, policyVersion: policy.version } as never)}, ${tx.json(p.alternatives as never)}, ${tx.json(p.warnings)})`;
      // A short test's part B (a heavy lift or a second workout) is the same day's second workout.
      if (p.partB) await tx`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
        VALUES (${groupId}, ${p.date}, (SELECT coalesce(max(seq), 0) + 1 FROM program_days WHERE group_id = ${groupId} AND date = ${p.date}), 'proposed', ${profileFor(p.date).id}, ${p.partB.candidateId},
          ${tx.json({ by: 'engine', partB: true, score: p.partB.score, policyVersion: policy.version } as never)}, ${tx.json(p.partB.alternatives as never)}, ${tx.json(p.partB.warnings)})`;
    }
  });
  return { planned: proposals.length, skippedDates: dates.length - proposals.length };
}

/**
 * Weakness-grid cells the group's training should lean into a little (see plannerWeakness in fitness-core). Built from
 * each member's own results and measurements; empty when nobody has enough data.
 */
export async function groupWeakness(groupId: string, asOf: string): Promise<Map<string, number>> {
  return (await groupPicture(groupId, asOf)).weaknessCells;
}

/** Per-member inputs the planner needs from results: the weakness grid (group) and each person's usual volume. */
export async function groupPicture(groupId: string, asOf: string): Promise<{ weaknessCells: Map<string, number>; usualVolumes: UsualVolume[] }> {
  const members = await sql`SELECT a.id, a.sex FROM athletes a JOIN group_members gm ON gm.athlete_id = a.id WHERE gm.group_id = ${groupId}`;
  const grids = [];
  const usualVolumes: UsualVolume[] = [];
  for (const m of members) {
    const [results, dims] = await Promise.all([
      sql`SELECT id, date::text AS date, workout_id, performed, score, completed, tags FROM results
          WHERE athlete_id = ${m.id} AND date > ${asOf}::date - 1100 AND date <= ${asOf} ORDER BY date`,
      sql`SELECT kind, date::text AS date, value::float8 AS value, unit FROM measurements WHERE athlete_id = ${m.id}`,
    ]);
    const { points } = powerPoints(results as never, m.sex, dims as never);
    const grid = weaknessGrid(points, results.map((r) => ({ date: r.date, timeDomain: r.tags?.timeDomain, modalities: r.tags?.modalityPattern })), asOf);
    if (grid.fit) grids.push(grid);
    usualVolumes.push(usualVolume(results as never, asOf));
  }
  return { weaknessCells: plannerWeakness(grids), usualVolumes };
}

/** For each published workout, the workouts published 1–3 days after it (any date it appeared on). */
let publishedNextCache: { at: number; map: Map<string, Set<string>> } | undefined;
export async function loadPublishedNext(): Promise<Map<string, Set<string>>> {
  if (publishedNextCache && Date.now() - publishedNextCache.at < 10 * 60 * 1000) return publishedNextCache.map;
  const rows = await sql`SELECT DISTINCT a.workout_id AS a, b.workout_id AS b FROM workout_sources a
    JOIN workout_sources b ON b.source = a.source AND b.source_date > a.source_date AND b.source_date <= a.source_date + 3 AND b.workout_id <> a.workout_id
    WHERE a.source = 'published'`;
  const map = new Map<string, Set<string>>();
  for (const r of rows) { const set = map.get(r.a) ?? new Set<string>(); set.add(r.b); map.set(r.a, set); }
  publishedNextCache = { at: Date.now(), map };
  return map;
}

export interface PlanOptions {
  extraDates?: string[]; monoOnly?: boolean;
  /** Plan with these settings instead of the saved ones (a preview). */
  policy?: ProgrammingPolicy;
  /** Also replace proposed days the coach chose or moved. */
  replaceMine?: boolean;
  /** Save nothing at all, not even the dumbbell versions a plan uses (a preview). */
  dry?: boolean;
}

/**
 * Everything the planner needs for the open days in [from, to]: the library, the history and the settings.
 * `monoOnly`: only monostructural workouts (a run, row, bike, ski or swim), e.g. an extra weekend day.
 */
export async function planInput(groupId: string, from: string, to: string, opts: PlanOptions = {}) {
  const [saved, group, profiles, library] = await Promise.all([getPolicy(groupId), getGroup(groupId), getEquipmentProfiles(groupId), loadCandidates()]);
  const onTrack = await trackCandidates(library, group.track ?? 'full');
  const candidates = opts.monoOnly ? onTrack.filter((c) => c.tags.modalityPattern.length > 0 && c.tags.modalityPattern.every((m) => m === 'M')) : onTrack;
  const policy = opts.policy ?? saved;
  const existing = await sql`SELECT date::text AS date, status, equipment_profile_id, (origin->>'by' = 'coach' OR origin ? 'mine') AS mine
    FROM program_days WHERE group_id = ${groupId} AND date BETWEEN ${from} AND ${to}`;
  // Days with something the coach settled: approved, done or skipped there, or chosen or moved by the coach.
  // A skipped day stays empty until the coach asks for a workout there.
  const keep = [...new Set(existing.filter((d) => (d.status === 'skipped' ? !opts.extraDates?.includes(d.date) : d.status !== 'proposed' || (d.mine && !opts.replaceMine))).map((d) => d.date as string))];
  // Workout history reaches back a year so "not repeated within N days" sees older repeats.
  const { history, lastWorkout, lastMovement } = await loadPicture(groupId, addDays(from, -Math.max(policy.windowDays, policy.rules.noRepeatWorkoutDays)), { from, to, keep });
  const fixed = new Set(keep);
  const locByDate = new Map(existing.map((d) => [d.date, d.equipment_profile_id as string | null]));
  // Re-plan every training day plus any date that already has a proposed workout (the coach moved or added one there,
  // e.g. a Wednesday that is not a usual training day): re-planning must never silently drop a day.
  const proposedDates = existing.filter((d) => d.status === 'proposed').map((d) => d.date as string);
  const dates = [...new Set([...trainingDatesBetween(from, to, group.training_days), ...proposedDates, ...(opts.extraDates ?? [])])].filter((d) => !fixed.has(d)).sort();
  const defaultProfile = profiles.find((p) => p.id === group.default_equipment_id) ?? profiles[0]!;
  const profileFor = (date: string) => profiles.find((p) => p.id === locByDate.get(date)) ?? defaultProfile;
  const [{ weaknessCells, usualVolumes }, publishedNext, timedCandidates] = await Promise.all([groupPicture(groupId, from), loadPublishedNext(), repeatsLeft(groupId, candidates, from, to)]);
  const input: PlanInput = { dates, history, candidates: timedCandidates, policy, equipmentFor: profileFor, lastWorkoutDate: lastWorkout, lastMovementDate: lastMovement, weaknessCells, usualVolumes, publishedNext, alternatives: 4 };
  return { input, policy, dates, keep, profileFor, candidates };
}

/**
 * What the planner would propose for the open days in [from, to]; the days themselves are not saved. `policy` overrides
 * the saved one, e.g. to preview a setting change before the coach confirms it.
 */
export async function planRange(groupId: string, from: string, to: string, opts: PlanOptions = {}) {
  const { input, policy, dates, keep, profileFor, candidates } = await planInput(groupId, from, to, opts);
  const proposals = plan(input);
  if (opts.dry) return { proposals, policy, dates, keep, profileFor, candidates };
  // Dumbbell versions the plan uses are saved as workouts of their own.
  const ids = await saveConversions(proposals.flatMap((p) => [p.candidateId, ...p.alternatives.map((a) => a.candidateId),
    ...(p.partB ? [p.partB.candidateId, ...p.partB.alternatives.map((a) => a.candidateId)] : [])]), candidates);
  if (ids.size) for (const p of [...proposals, ...proposals.flatMap((q) => (q.partB ? [q.partB] : []))]) {
    p.candidateId = ids.get(p.candidateId) ?? p.candidateId;
    for (const a of p.alternatives) a.candidateId = ids.get(a.candidateId) ?? a.candidateId;
  }
  return { proposals, policy, dates, keep, profileFor, candidates };
}

/**
 * A repeat set for a number of times counts what this program already did or has planned since the coach set it
 * (results and planned days outside the range being re-planned); `times` becomes how many are left.
 */
async function repeatsLeft(groupId: string, candidates: Candidate[], from: string, to: string): Promise<Candidate[]> {
  const timed = candidates.filter((c) => c.repeat?.times !== undefined);
  if (!timed.length) return candidates;
  const ids = timed.map((c) => c.id);
  const rows = await sql`
    SELECT workout_id, date FROM results WHERE workout_id IN ${sql(ids)} AND athlete_id IN (SELECT athlete_id FROM group_members WHERE group_id = ${groupId})
    UNION
    SELECT main_workout_id, date FROM program_days WHERE group_id = ${groupId} AND main_workout_id IN ${sql(ids)} AND status IN ('proposed','approved','done')
      AND NOT (status = 'proposed' AND date BETWEEN ${from} AND ${to})`;
  const left = new Map(timed.map((c) => {
    const since = c.repeat!.since ?? '0000-00-00';
    const used = new Set(rows.filter((r) => r.workout_id === c.id && String(r.date instanceof Date ? r.date.toISOString() : r.date).slice(0, 10) > since).map((r) => String(r.date instanceof Date ? r.date.toISOString() : r.date).slice(0, 10))).size;
    return [c.id, Math.max(0, c.repeat!.times! - used)];
  }));
  return candidates.map((c) => (left.has(c.id) ? { ...c, repeat: { ...c.repeat!, times: left.get(c.id)! } } : c));
}

/**
 * Fresh engine alternatives for one program day (e.g. after its location changed), keeping its workout.
 * The engine's own top pick for the date becomes the first alternative when it differs from the current workout.
 */
export async function refreshAlternatives(groupId: string, dayId: string) {
  const [day] = await sql`SELECT date::text AS date, equipment_profile_id, main_workout_id FROM program_days WHERE id = ${dayId} AND group_id = ${groupId}`;
  if (!day) return;
  const [policy, profiles, library, group] = await Promise.all([getPolicy(groupId), getEquipmentProfiles(groupId), loadCandidates(), getGroup(groupId)]);
  const candidates = await trackCandidates(library, group.track ?? 'full');
  const { history, lastWorkout, lastMovement } = await loadPicture(groupId, addDays(day.date, -Math.max(policy.windowDays, policy.rules.noRepeatWorkoutDays)), { from: day.date, to: day.date });
  const profile = profiles.find((p) => p.id === day.equipment_profile_id) ?? profiles[0]!;
  const [{ weaknessCells, usualVolumes }, publishedNext] = await Promise.all([groupPicture(groupId, day.date), loadPublishedNext()]);
  const [p] = plan({ dates: [day.date], history, candidates, policy, equipmentFor: () => profile, lastWorkoutDate: lastWorkout, lastMovementDate: lastMovement, weaknessCells, usualVolumes, publishedNext, alternatives: 5 });
  if (!p) return;
  const ids = await saveConversions([p.candidateId, ...p.alternatives.map((a) => a.candidateId)], candidates);
  const options = [{ candidateId: p.candidateId, score: p.score }, ...p.alternatives].map((a) => ({ ...a, candidateId: ids.get(a.candidateId) ?? a.candidateId }))
    .filter((a) => a.candidateId !== day.main_workout_id).slice(0, 4);
  await sql`UPDATE program_days SET alternatives = ${sql.json(options as never)}, updated_at = now() WHERE id = ${dayId}`;
}

export { keyOf };

/**
 * Re-check the planner's rules on the planned days in [from, to] as they now sit, e.g. after Push forward, a drag or a
 * swap moved them: back-to-back heavy days or movements beyond their exception, benchmarks per week, lift-test spacing,
 * the same workout two days running, equipment at the day's location. Returns the first broken rule per day id.
 */
export async function checkPlannedDays(groupId: string, from: string, to: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const [policy, group, profiles] = await Promise.all([getPolicy(groupId), getGroup(groupId), getEquipmentProfiles(groupId)]);
  const days = await sql`
    SELECT d.id, d.date::text AS date, d.equipment_profile_id, w.id AS wid, w.name, w.structure, w.movements, w.score_type, w.tags, w.benchmark, w.original_text
    FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
    WHERE d.group_id = ${groupId} AND d.status IN ('proposed','approved') AND d.date BETWEEN ${from} AND ${to}`;
  if (!days.length) return out;
  const [{ history }, publishedNext] = await Promise.all([loadPicture(groupId, addDays(from, -policy.windowDays)), loadPublishedNext()]);
  // Home programs follow another one, and their heavy days are slow sets with light dumbbells: no check of muscles or heavy reps there.
  if (['minimal', 'challenge'].includes(group?.track ?? '')) { for (const h of history) delete h.stress; policy.rules.heavyRepsMax = 0; }
  const byDate = new Map(history.map((h) => [h.date, h]));
  const defaultProfile = profiles.find((p) => p.id === group?.default_equipment_id) ?? profiles[0]!;
  for (const d of days) {
    const c: Candidate = { id: d.wid, workout: { id: d.wid, name: d.name ?? undefined, structure: withCap(d.structure, d.original_text), movements: d.movements, scoreType: d.score_type }, tags: d.tags, benchmark: d.benchmark };
    const window = history.filter((h) => h.date < d.date && h.date >= addDays(d.date, -policy.windowDays));
    const near = (n: number) => byDate.get(addDays(d.date, n));
    const profile = profiles.find((p) => p.id === d.equipment_profile_id) ?? defaultProfile;
    const reason = blocked(c, d.date, { dates: [], history, candidates: [], policy, equipmentFor: () => profile, lastWorkoutDate: new Map(), lastMovementDate: new Map(), publishedNext }, window, near(-1), near(1));
    if (reason && reason !== 'too long' && reason !== 'repeat not due yet') out.set(d.id, reason);
  }
  return out;
}
