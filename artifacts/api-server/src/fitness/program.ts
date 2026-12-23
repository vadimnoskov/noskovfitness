import { sql, checkPlannedDays } from '@workspace/fitness-db';
import { withCap, workMinutes, workoutFacts, type Workout, type WorkoutFacts, type WorkoutTags, type ScoreBreakdown } from '@workspace/fitness-core';
import { resolveWarmUp, lightDays, implementsOf, type DayWarmUp } from './warmups';
import { volumeWarningsFor } from './volume';
import { showWritten } from './logging';

export interface PlannedDay {
  id: string; date: string; seq: number; status: 'proposed' | 'approved' | 'done' | 'skipped';
  equipmentId: string | null; workoutId: string; name: string | null; benchmark: { category: string; label?: string } | null;
  workout: Workout; tags: WorkoutTags;
  /** What the board shows and counts (short name, minutes, reps, muscles, worksheet rows). */
  facts: WorkoutFacts;
  /** The next later date this program has the same workout on. */
  again: string | null;
  /** by 'minimal': the day follows the family's; `fromTitle` and `changes` say from what and how. */
  origin: { by: string; mine?: boolean; score?: ScoreBreakdown; fromTitle?: string; alternative?: string; changes?: string[] };
  /** The family's workout this day follows (minimal-equipment track). */
  family?: { workout: Workout; benchmark: { category: string; label?: string } | null } | null;
  alternatives: { candidateId: string; score: ScoreBreakdown; name?: string | null; tags?: WorkoutTags; workout?: Workout }[];
  warnings: string[];
  /** Volume-jump warnings per person (from today on). */
  volume: { athleteId: string; name: string; warnings: string[] }[];
  /** A planner rule this day breaks where it now sits (e.g. after Push forward or a move); null when fine. */
  ruleIssue: string | null;
  repeat: { everyDays: number; until: string | null; times: number | null; from: string | null } | null;
  warmUp: DayWarmUp;
  review: { status: 'todo' | 'reviewed' | 'hidden' | 'deleted'; draft: boolean } | null;
}

export async function getPlannedDays(groupId: string, from: string, to: string): Promise<PlannedDay[]> {
  const rows = await sql`
    SELECT d.id, d.date::text AS date, d.seq, d.status, d.equipment_profile_id, d.origin, d.alternatives, d.warnings,
           w.id AS wid, w.name, w.benchmark, w.structure, w.movements, w.score_type, w.tags, w.original_text, w.text_check, w.published_text, w.source, w.review_status, w.repeat_every_days, w.repeat_until::text AS repeat_until, w.repeat_times, w.repeat_from::text AS repeat_from,
           d.warm_up AS day_warm_up, w.warm_up AS workout_warm_up,
           (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY (r.score->>'timeSec')::numeric) FROM results r WHERE r.workout_id = w.id AND r.score ? 'timeSec') AS med,
           (SELECT min(n.date)::text FROM program_days n WHERE n.group_id = d.group_id AND n.main_workout_id = d.main_workout_id AND n.date > d.date AND n.status IN ('proposed','approved')) AS again
    FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
    WHERE d.group_id = ${groupId} AND d.date BETWEEN ${from} AND ${to} ORDER BY d.date, d.seq`;
  const altIds = [...new Set(rows.flatMap((r) => (r.alternatives as { candidateId: string }[]).map((a) => a.candidateId)))];
  // Days that follow the family's: the family's workout, to compare.
  const fromIds = [...new Set(rows.map((r) => (r.origin as { by?: string; from?: string })).filter((o) => o.by === 'minimal' && o.from).map((o) => o.from!))];
  const today = new Date().toISOString().slice(0, 10);
  const [alts, fams, light, profs, members, issues] = await Promise.all([
    altIds.length ? sql`SELECT id, name, structure, movements, score_type, tags FROM workouts WHERE id = ANY(${altIds})` : Promise.resolve([]),
    fromIds.length ? sql`SELECT id, name, benchmark, structure, movements, score_type, original_text FROM workouts WHERE id = ANY(${fromIds})` : Promise.resolve([]),
    lightDays(groupId, from, to),
    sql`SELECT e.id, e.items, g.default_equipment_id FROM equipment_profiles e JOIN groups g ON g.id = ${groupId} WHERE e.group_id = ${groupId}`,
    sql`SELECT a.id, a.name FROM athletes a JOIN group_members gm ON gm.athlete_id = a.id WHERE gm.group_id = ${groupId} ORDER BY a.name`,
    checkPlannedDays(groupId, from < today ? today : from, to),
  ]);
  const altById = new Map(alts.map((a) => [a.id as string, a]));
  const famById = new Map(fams.map((w) => [w.id as string, w]));
  const profileItems = new Map(profs.map((p) => [p.id as string, p.items]));
  const defaultItems = profs.find((p) => p.id === p.default_equipment_id)?.items;
  const vol = await volumeWarningsFor(members as unknown as { id: string; name: string }[],
    rows.filter((r) => r.status === 'proposed' || r.status === 'approved').map((r) => ({ date: r.date as string, workout: { id: r.wid, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type } as Workout })), today, groupId);
  // The skill practice goes with the day's first workout only.
  const practiceShown = new Set<string>();
  return rows.map((r) => {
    const practice = !practiceShown.has(r.date) && light.get(r.date); practiceShown.add(r.date);
    const base: Workout = { id: r.wid, name: r.name ?? undefined, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type };
    // The reading can't show all of it (or the coach wrote or edited the text): send the workout as written too.
    const workout: Workout = showWritten(r, base) ? { ...base, originalText: r.original_text } : base;
    return {
    id: r.id, date: r.date, seq: r.seq, status: r.status, equipmentId: r.equipment_profile_id, workoutId: r.wid, name: r.name, benchmark: r.benchmark,
    workout, tags: r.tags, origin: r.origin, facts: workoutFacts(base, r.tags, workMinutes(base, r.med ? Number(r.med) : undefined), r.benchmark), again: r.again ?? null,
    family: (() => {
      const f = famById.get((r.origin as { from?: string }).from ?? '');
      return f ? { workout: { id: f.id, name: f.name ?? undefined, structure: withCap(f.structure, f.original_text), movements: f.movements, scoreType: f.score_type } as Workout, benchmark: f.benchmark } : null;
    })(),
    // The text as published or logged, for Copy text (it keeps what the movement lines can't show, e.g. a ladder).
    writtenText: r.original_text ?? null,
    // Library review (decision 0040): a day can hold a workout that isn't Reviewed yet (a new planner draft, or planned earlier).
    review: r.source === 'minimal track' ? null : { status: r.review_status, draft: r.source === 'designer' },
    warmUp: resolveWarmUp(workout, r.tags, r.day_warm_up, r.workout_warm_up, { date: r.date, implementsAvailable: implementsOf(profileItems.get(r.equipment_profile_id) ?? defaultItems), longPractice: practice }),
    repeat: r.repeat_every_days ? { everyDays: r.repeat_every_days, until: r.repeat_until, times: r.repeat_times ?? null, from: r.repeat_from ?? null } : null,
    warnings: r.warnings,
    ruleIssue: issues.get(r.id) ?? null,
    volume: r.status === 'proposed' || r.status === 'approved'
      ? members.map((m) => ({ athleteId: m.id as string, name: m.name as string, warnings: vol.get(`${m.id}|${r.date}`) ?? [] })).filter((x) => x.warnings.length) : [],
    alternatives: (r.alternatives as PlannedDay['alternatives']).map((a) => {
      const w = altById.get(a.candidateId);
      return { ...a, name: w?.name, tags: w?.tags, workout: w ? { id: w.id, name: w.name ?? undefined, structure: w.structure, movements: w.movements, scoreType: w.score_type } : undefined };
    }),
  }; });
}
