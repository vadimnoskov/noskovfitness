/**
 * The Program screen's own requests (decision 0053): workouts to choose from for a day, a re-plan shown before it is
 * used, the targets and rules, the workouts whose weight the coach still has to give, and undo.
 */
import {
  sql, getGroup, getPolicy, savePolicy, getEquipmentProfiles, planInput, planRange, proposeRange, saveConversions, refreshWorkoutTags,
} from '@workspace/fitness-db';
import {
  rankDay, workoutFacts, workMinutes, withCap, schemeOf, isCardioDay, toMinimal, checkEquipment, FAMILY_BY_ID, DEFAULT_POLICY, withDefaults, workoutLines,
  type Candidate, type ProgrammingPolicy, type Workout, type WorkoutFacts, type WorkoutTags,
} from '@workspace/fitness-core';
import { getPublishedProfile } from './library-data';
import { InputError, textMatch } from './logging';

const FOLLOWS = ['minimal', 'challenge'];
const workoutOf = (r: Record<string, any>): Workout => ({ id: r.id, name: r.name ?? undefined, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type });

// ---------- workouts for a day ----------

export interface OptionQuery {
  date: string;
  /** The day being changed; without it the date is empty. */
  dayId?: string;
  q?: string; time?: string; scheme?: string; load?: string; modality?: string;
  /** Like the day's workout, or something else. */
  like?: 'same' | 'different';
  offset?: number;
}
export interface Option {
  id: string; workout: Workout; tags: WorkoutTags; facts: WorkoutFacts; benchmark: Candidate['benchmark'];
  /** The rule that speaks against it on this day; the coach may use it anyway. */
  conflict: string | null;
  reviewed: boolean;
  /** Its home version, on the Minimal Equipment program. */
  home: { workout: Workout; changes: string[] } | null;
}
const PAGE = 10;
const SAME_AGAIN = 0.12;
const kinds = (t: WorkoutTags) => [...new Set(t.modalityPattern)].sort().join('');

/** Every workout that could go on the day, best first for the day and the targets. With a search, the whole library. */
export async function options(groupId: string, o: OptionQuery): Promise<{ total: number; options: Option[] }> {
  const group = await getGroup(groupId);
  const [{ input, candidates }, current] = await Promise.all([
    planInput(groupId, o.date, o.date, { replaceMine: true }),
    o.dayId ? sql`SELECT w.id, w.tags, w.structure, w.movements, w.score_type, w.name, w.original_text FROM program_days d JOIN workouts w ON w.id = d.main_workout_id WHERE d.id = ${o.dayId} AND d.group_id = ${groupId}` : [],
  ]);
  const now = current[0], follows = FOLLOWS.includes(group.track);
  let pool = input.candidates;
  const reviewed = new Set(pool.map((c) => c.id));
  const text = textMatch(o.q ?? '');
  if (text.length) {
    const rows = await sql`SELECT w.id, w.name, w.structure, w.movements, w.score_type, w.benchmark, w.tags, w.original_text FROM workouts w
      WHERE ${text.reduce((a, c) => sql`${a} AND ${c}`)} AND jsonb_array_length(w.movements) > 0 AND w.review_status NOT IN ('hidden', 'deleted') AND coalesce(w.source, '') NOT IN ('minimal track', 'dumbbell track')
      ORDER BY (w.benchmark IS NOT NULL) DESC, (w.review_status = 'reviewed') DESC, w.name LIMIT 300`;
    const known = new Map(pool.map((c) => [c.id.replace(/^db:/, ''), c]));
    pool = rows.map((r) => { const workout = workoutOf(r); return known.get(r.id) ?? { id: r.id, workout, tags: r.tags, benchmark: r.benchmark, minutes: workMinutes(workout) }; });
  }
  pool = pool.filter((c) => c.id !== now?.id
    && (!o.time || c.tags.timeDomain === o.time) && (!o.scheme || schemeOf(c.tags.movementCount) === o.scheme) && (!o.load || c.tags.load === o.load)
    && (!o.modality || (o.modality === 'M' ? isCardioDay(c.tags) : c.tags.modalityPattern.includes(o.modality as 'G' | 'W'))));
  const like = (t: WorkoutTags) => {
    if (!now || !o.like) return 0;
    const n = now.tags as WorkoutTags, close = (t.timeDomain === n.timeDomain ? 0.15 : 0) + (kinds(t) === kinds(n) ? 0.08 : 0) + (t.movementCount === n.movementCount ? 0.04 : 0);
    return o.like === 'same' ? close : -close;
  };
  const q = (o.q ?? '').trim().toLowerCase();
  // A name the coach typed comes first, whatever the rules say about it.
  const named = (c: Candidate) => { const n = (c.workout.name ?? '').toLowerCase(); return !q ? 0 : n === q ? 4 : n.startsWith(q) ? 3 : c.benchmark && n.includes(q) ? 2 : 0; };
  const ranked = rankDay({ ...input, candidates: pool }, o.date)
    .map((r) => ({ c: r.c, reason: follows ? undefined : r.reason, rank: r.score.total + like(r.c.tags) + named(r.c) - (r.reason && !follows ? 1 : 0) }))
    .sort((a, b) => b.rank - a.rank || a.c.id.localeCompare(b.c.id));
  // Different movements first: the second deadlift day in the list steps back a little, the third more.
  if (!q) {
    const seen = new Map<string, number>();
    for (const r of ranked) { const k = [...new Set(r.c.workout.movements.map((m) => m.movement.family))].sort().join(), n = seen.get(k) ?? 0; seen.set(k, n + 1); r.rank -= SAME_AGAIN * n; }
    ranked.sort((a, b) => b.rank - a.rank || a.c.id.localeCompare(b.c.id));
  }
  const page = ranked.slice(o.offset ?? 0, (o.offset ?? 0) + PAGE);
  // A dumbbell version the coach may pick has to exist.
  const ids = await saveConversions(page.map((r) => r.c.id), candidates);
  const profile = input.equipmentFor(o.date), jumpRope = !!profile?.items.some((i) => i.implement === 'jump-rope' && i.quantity > 0);
  return {
    total: ranked.length,
    options: page.map(({ c, reason }) => {
      const id = ids.get(c.id) ?? c.id, fits = !profile || checkEquipment(c.workout, profile, 1).ok, home = group.track === 'minimal' && !fits ? toMinimal(c.workout, { jumpRope }) : undefined;
      const last = input.lastWorkoutDate.get(c.id);
      return {
        id, workout: { ...c.workout, id }, tags: c.tags, facts: workoutFacts(c.workout, c.tags, c.minutes, c.benchmark), benchmark: c.benchmark ?? null,
        conflict: reason === 'done recently' && last ? `done or planned ${last}` : reason ?? null, reviewed: reviewed.has(c.id), home: home ? { workout: home.workout, changes: home.changes } : null,
      };
    }),
  };
}

// ---------- targets, rules, re-plan ----------

export interface PolicyChange { targets?: Partial<Record<keyof ProgrammingPolicy['targets'], Record<string, number>>>; rules?: Record<string, number> }
/** The rules the Balance screen steps up and down; the rest stay in Settings. */
const BOARD_RULES: Record<string, [number, number]> = { heavyPerWeek: [0, 3], cardioPerWeek: [0, 3], maxBenchmarksPerWeek: [0, 3], heavyRepsMax: [10, 60], shortMixShare: [0, 90], maxMinutes: [15, 90] };

function changed(cur: ProgrammingPolicy, ch?: PolicyChange): ProgrammingPolicy {
  if (!ch) return cur;
  const next = structuredClone(cur);
  for (const [s, buckets] of Object.entries(ch.targets ?? {})) {
    const rec = next.targets[s as keyof ProgrammingPolicy['targets']] as Record<string, number> | undefined;
    if (!rec) throw new InputError('Unknown target.');
    for (const [k, v] of Object.entries(buckets ?? {})) if (k in rec && Number.isFinite(v) && v >= 0 && v <= 100) rec[k] = Math.round(v); else throw new InputError('Targets are whole percentages from 0 to 100.');
    if (Math.abs(Object.values(rec).reduce((a, b) => a + b, 0) - 100) > 2) throw new InputError('The targets of a box have to add up to 100%.');
  }
  for (const [k, v] of Object.entries(ch.rules ?? {})) {
    const r = BOARD_RULES[k];
    if (!r || !Number.isFinite(v) || v < r[0] || v > r[1]) throw new InputError('That rule value is out of range.');
    (next.rules as unknown as Record<string, number>)[k] = Math.round(v);
  }
  return next;
}

/** What the screen needs besides the days: the settings, the two starting points for targets, and the benchmarks. */
export async function board(groupId: string) {
  const { workouts: _n, ...published } = getPublishedProfile().blend;
  const [policy, benchmarks, [n]] = await Promise.all([getPolicy(groupId), improving(groupId), sql`SELECT count(*)::int AS c FROM workouts w WHERE ${toSettle()}`]);
  return { policy, presets: { guide: DEFAULT_POLICY.targets, published: withDefaults({ targets: published }).targets }, benchmarks, toCheck: n!.c as number };
}

export async function saveBoard(groupId: string, ch: PolicyChange) {
  const cur = await getPolicy(groupId);
  await savePolicy(groupId, { ...changed(cur, ch), version: cur.version + 1 });
}

const planned = async (groupId: string) => {
  const g = await getGroup(groupId);
  if (FOLLOWS.includes(g.track)) throw new InputError('This program follows another one: re-plan that one.', 409);
  if (!(await getEquipmentProfiles(groupId)).length) throw new InputError('Add a location with its equipment (Athletes) before planning workouts.', 409);
};

/** The plan a re-plan would give, and nothing saved: approved days and the coach's own picks stay as they are. */
export async function preview(groupId: string, from: string, to: string, ch?: PolicyChange) {
  await planned(groupId);
  const { proposals, keep, candidates } = await planRange(groupId, from, to, { policy: changed(await getPolicy(groupId), ch), dry: true });
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const days = proposals.flatMap((p) => [p.candidateId, ...(p.partB ? [p.partB.candidateId] : [])].map((id) => {
    const c = byId.get(id)!;
    return { date: p.date, workoutId: id, tags: c.tags, facts: workoutFacts(c.workout, c.tags, c.minutes, c.benchmark) };
  }));
  return { from, to, keep, days: days.sort((a, b) => a.date.localeCompare(b.date)) };
}

/** Save the settings that were previewed and plan with them. */
export async function usePlan(groupId: string, from: string, to: string, ch?: PolicyChange) {
  await planned(groupId);
  if (ch?.targets || ch?.rules) await saveBoard(groupId, ch);
  return proposeRange(groupId, from, to);
}

// ---------- is it working ----------

/** A score as one number, higher is better; undefined when it can't be compared. */
function points(s: Record<string, any>): number | undefined {
  if (typeof s.timeSec === 'number') return -s.timeSec;
  if (typeof s.rounds === 'number') return s.rounds * 1000 + (s.reps ?? 0);
  if (Array.isArray(s.loads) && s.loads.length) return Math.max(...s.loads);
  return [s.reps, s.distanceM, s.calories].find((v) => typeof v === 'number');
}
const kindOf = (s: Record<string, any>) => ['timeSec', 'rounds', 'loads', 'reps', 'distanceM', 'calories'].find((k) => s[k] !== undefined);

/**
 * The guide's test of a program: are most people getting better on the benchmarks? For each one that somebody repeated
 * in the last two years: how many of them did better the last time than the first.
 */
async function improving(groupId: string) {
  const rows = await sql`SELECT w.id, w.name, r.athlete_id, r.score FROM results r JOIN workouts w ON w.id = r.workout_id
    WHERE w.benchmark IS NOT NULL AND r.as_prescribed AND r.completed AND r.date > current_date - 730 AND r.athlete_id IN (SELECT athlete_id FROM group_members WHERE group_id = ${groupId}) ORDER BY r.date`;
  const next = new Map((await sql`SELECT main_workout_id AS id, min(date)::text AS date FROM program_days WHERE group_id = ${groupId} AND status IN ('proposed','approved') AND date >= current_date GROUP BY 1`).map((r) => [r.id as string, r.date as string]));
  const by = new Map<string, { name: string; people: Map<string, Record<string, any>[]> }>();
  for (const r of rows) {
    const b = by.get(r.id) ?? { name: r.name as string, people: new Map() };
    b.people.set(r.athlete_id, [...(b.people.get(r.athlete_id) ?? []), r.score]);
    by.set(r.id, b);
  }
  return [...by].map(([id, b]) => {
    let better = 0, of = 0;
    for (const list of b.people.values()) {
      const same = list.filter((s) => kindOf(s) === kindOf(list.at(-1)!)), a = points(same[0] ?? {}), z = points(same.at(-1) ?? {});
      if (same.length < 2 || a === undefined || z === undefined) continue;
      of++; if (z > a) better++;
    }
    return { id, name: b.name, better, of, next: next.get(id) ?? null };
  }).filter((b) => b.of > 0).sort((a, b) => b.of - a.of || a.name.localeCompare(b.name)).slice(0, 8);
}

// ---------- a barbell without a weight ----------

const toSettle = () => sql`w.tags ? 'loadUnknown' AND w.review_status = 'reviewed' AND w.programmable AND jsonb_array_length(w.movements) > 0`;

export async function toCheck() {
  const rows = await sql`SELECT w.id, w.name, w.structure, w.movements, w.score_type, w.tags, w.benchmark, w.original_text FROM workouts w WHERE ${toSettle()} ORDER BY (w.benchmark IS NOT NULL) DESC, w.name, w.id`;
  return { workouts: rows.map((r) => {
    const w = workoutOf(r);
    return { id: r.id as string, text: (r.original_text as string | null)?.trim() || workoutLines(w).join('\n'), tags: r.tags as WorkoutTags, facts: workoutFacts(w, r.tags, workMinutes(w), r.benchmark),
      lifts: [...new Set(w.movements.filter(needsWeight).map((m) => FAMILY_BY_ID[m.movement.family]?.name ?? m.movement.family))] };
  }) };
}
const needsWeight = (m: Workout['movements'][number]) => (m.movement.implement ?? FAMILY_BY_ID[m.movement.family]?.implements[0]) === 'barbell' && !m.load;

/** How heavy a held workout is: in words (it then counts so), or a weight, which its barbell movements then show. */
export async function settle(id: string, o: { load?: string; weight?: string; hide?: boolean }) {
  const [r] = await sql`SELECT id, movements, tags_override FROM workouts WHERE id = ${id} AND tags ? 'loadUnknown'`;
  if (!r) throw new InputError('This workout is already done.', 409);
  if (o.hide) await sql`UPDATE workouts SET review_status = 'hidden', reviewed_at = NULL WHERE id = ${id}`;
  else if (o.weight?.trim()) {
    const m = o.weight.trim().match(/^(\d{2,3})(?:\s*\/\s*(\d{2,3}))?\s*(lbs?|kg)?\.?$/i);
    if (!m) throw new InputError('Write a weight like 135/95 lb: men first, then women.');
    const load = { male: Number(m[1]), ...(m[2] ? { female: Number(m[2]) } : {}), unit: /kg/i.test(m[3] ?? '') ? 'kg' : 'lb' };
    const movements = (r.movements as Workout['movements']).map((x) => (needsWeight(x) ? { ...x, load } : x));
    await sql`UPDATE workouts SET movements = ${sql.json(movements as never)} WHERE id = ${id}`;
  } else if (['light', 'medium', 'heavy'].includes(o.load ?? '')) {
    await sql`UPDATE workouts SET tags_override = ${sql.json({ ...((r.tags_override as object | null) ?? {}), load: o.load } as never)} WHERE id = ${id}`;
  } else throw new InputError('Choose light, medium or heavy, or write a weight.');
  await refreshWorkoutTags(id);
}

// ---------- undo ----------

const COLUMNS = ['id', 'date', 'seq', 'status', 'equipment_profile_id', 'practice_workout_id', 'main_workout_id', 'origin', 'coach_note', 'warm_up', 'alternatives', 'warnings'] as const;
type Row = Record<(typeof COLUMNS)[number], any>;
/** What skipping a workout or never proposing it changes on the workout itself. */
const FLAGS = ['id', 'programmable', 'programmable_reason', 'review_status', 'repeat_every_days', 'repeat_times', 'repeat_until', 'repeat_since', 'repeat_from'] as const;
type Flags = Record<(typeof FLAGS)[number], any>;
export interface Snapshot { rows: Row[]; holds: string[]; policy: ProgrammingPolicy; workout?: Flags }
const UNDO_MS = 15 * 60_000;
/** The last change per program, kept in memory: undo is for a slip noticed right away. */
const last = new Map<string, { at: number; before: Snapshot; after: string }>();

export async function snapshot(groupId: string, workoutId?: string): Promise<Snapshot> {
  const [rows, holds, policy, [workout]] = await Promise.all([
    sql`SELECT id, date::text AS date, seq, status, equipment_profile_id, practice_workout_id, main_workout_id, origin, coach_note, warm_up, alternatives, warnings
      FROM program_days WHERE group_id = ${groupId} AND date >= current_date - 14 ORDER BY id`,
    sql`SELECT date::text AS date FROM follow_holds WHERE group_id = ${groupId} AND date >= current_date - 14 ORDER BY date`, getPolicy(groupId),
    workoutId ? sql`SELECT id, programmable, programmable_reason, review_status, repeat_every_days, repeat_times, repeat_until::text AS repeat_until, repeat_since::text AS repeat_since, repeat_from::text AS repeat_from FROM workouts WHERE id = ${workoutId}` : [],
  ]);
  return { rows: rows as unknown as Row[], holds: holds.map((h) => h.date as string), policy, ...(workout ? { workout: workout as unknown as Flags } : {}) };
}
export async function remember(groupId: string, before: Snapshot) {
  const after = JSON.stringify(await snapshot(groupId, before.workout?.id));
  if (after === JSON.stringify(before)) return false;
  last.set(groupId, { at: Date.now(), before, after });
  return true;
}

/** Put the program back as it was before the last change, unless something else has changed since. */
export async function undo(groupId: string) {
  const u = last.get(groupId);
  if (!u || Date.now() - u.at > UNDO_MS) throw new InputError('There is nothing to undo.', 409);
  last.delete(groupId);
  if (JSON.stringify(await snapshot(groupId, u.before.workout?.id)) !== u.after) throw new InputError('The program has changed since, so this can no longer be undone.', 409);
  const { rows, holds, policy, workout: w } = u.before, was = JSON.parse(u.after) as Snapshot;
  await sql.begin(async (tx) => {
    const keep = rows.map((r) => r.id as string);
    const added = was.rows.filter((r) => !keep.includes(r.id)).map((r) => r.id as string);
    if (added.length) await tx`DELETE FROM program_days WHERE group_id = ${groupId} AND id = ANY(${added})`;
    // Out of the way first, so (group, date, seq) never collides while days go back.
    await tx`UPDATE program_days SET seq = seq + 1000 WHERE group_id = ${groupId} AND id = ANY(${keep})`;
    for (const r of rows) {
      await tx`INSERT INTO program_days (id, group_id, date, seq, status, equipment_profile_id, practice_workout_id, main_workout_id, origin, coach_note, warm_up, alternatives, warnings)
        VALUES (${r.id}, ${groupId}, ${r.date}, ${r.seq}, ${r.status}, ${r.equipment_profile_id}, ${r.practice_workout_id}, ${r.main_workout_id}, ${tx.json(r.origin)}, ${r.coach_note}, ${r.warm_up}, ${tx.json(r.alternatives)}, ${tx.json(r.warnings)})
        ON CONFLICT (id) DO UPDATE SET date = EXCLUDED.date, seq = EXCLUDED.seq, status = EXCLUDED.status, equipment_profile_id = EXCLUDED.equipment_profile_id, practice_workout_id = EXCLUDED.practice_workout_id,
          main_workout_id = EXCLUDED.main_workout_id, origin = EXCLUDED.origin, coach_note = EXCLUDED.coach_note, warm_up = EXCLUDED.warm_up, alternatives = EXCLUDED.alternatives, warnings = EXCLUDED.warnings, updated_at = now()`;
    }
    const free = was.holds.filter((h) => !holds.includes(h));
    if (free.length) await tx`DELETE FROM follow_holds WHERE group_id = ${groupId} AND date = ANY(${free}::date[])`;
    for (const h of holds) await tx`INSERT INTO follow_holds (group_id, date) VALUES (${groupId}, ${h}) ON CONFLICT DO NOTHING`;
    if (w) await tx`UPDATE workouts SET programmable = ${w.programmable}, programmable_reason = ${w.programmable_reason}, review_status = ${w.review_status}, repeat_every_days = ${w.repeat_every_days}, repeat_times = ${w.repeat_times},
      repeat_until = ${w.repeat_until}, repeat_since = ${w.repeat_since}, repeat_from = ${w.repeat_from} WHERE id = ${w.id}`;
  });
  if (JSON.stringify(policy) !== JSON.stringify(was.policy)) await savePolicy(groupId, policy);
}
