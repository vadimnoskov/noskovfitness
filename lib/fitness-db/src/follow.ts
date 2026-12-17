/**
 * A program on the minimal-equipment track follows another program (the family's) day by day: each of the leader's
 * proposed or approved days becomes the same day here, with the workout's minimal-equipment version (fitness-core
 * minimal.ts). The days are kept in step whenever the program is read, so a re-plan, a swap or an approval in the
 * family's program shows up here too. Done and skipped days here are never touched.
 *
 * The coach can change any day here (swap, pick a workout, move, skip, approve…). That date is then held
 * (follow_holds) and the family's changes no longer reach it, until "Use the family's version again".
 *
 * A minimal version is saved as a workout of its own (signature "min:<workout id>", not proposed by the planner), so
 * its results are its own. When the family's workout has no home version, the day's alternatives are tried in order.
 */
import { toMinimal, checkEquipment, deriveTags, movementModality, keyOf, nameOf, workoutTitle, withCap, FAMILY_BY_ID, type Workout, type MovementRef, type EquipmentProfile, type ScoreBreakdown } from '@workspace/fitness-core';
import { sql } from './client';
import { syncChallengeProgram } from './challenge';

const NO_SCORE: ScoreBreakdown = { variety: 0, freshness: 0, weakness: 0, benchmark: 0, penalty: 0, total: 0, notes: [] };

const SIG = 'min:';
/** jsonb comes back with its keys reordered: compare by content. */
const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

async function saveMinimal(source: Workout, version: Workout): Promise<string> {
  const sig = `${SIG}${source.id}`;
  const tags = deriveTags(version);
  const [row] = await sql`
    INSERT INTO workouts (signature, name, structure, movements, score_type, tags, source, programmable, programmable_reason)
    VALUES (${sig}, ${version.name ?? null}, ${sql.json(version.structure as never)}, ${sql.json(version.movements as never)}, ${version.scoreType}, ${sql.json(tags as never)},
            'minimal track', false, 'minimal-equipment version (minimal track only)')
    ON CONFLICT (signature) DO UPDATE SET name = EXCLUDED.name, structure = EXCLUDED.structure, movements = EXCLUDED.movements,
      score_type = EXCLUDED.score_type, tags = EXCLUDED.tags
      WHERE workouts.movements IS DISTINCT FROM EXCLUDED.movements OR workouts.structure IS DISTINCT FROM EXCLUDED.structure OR workouts.name IS DISTINCT FROM EXCLUDED.name
    RETURNING id`;
  const id = (row?.id as string | undefined) ?? ((await sql`SELECT id FROM workouts WHERE signature = ${sig}`)[0]!.id as string);
  if (row) {
    await sql`DELETE FROM workout_movements WHERE workout_id = ${id}`;
    for (const [i, m] of version.movements.entries()) {
      const key = keyOf(m.movement);
      await sql`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${m.movement.family}, ${nameOf(m.movement)}, ${movementModality({ movement: m.movement })}, ${FAMILY_BY_ID[m.movement.family]!.pattern}, ${sql.json(m.movement as MovementRef as never)})
        ON CONFLICT (key) DO NOTHING`;
      await sql`INSERT INTO workout_movements (workout_id, position, movement_key) VALUES (${id}, ${i}, ${key}) ON CONFLICT DO NOTHING`;
    }
  }
  return id;
}

const workoutOfRow = (r: Record<string, unknown>): Workout => ({
  id: r.id as string, name: (r.name as string | null) ?? undefined, structure: withCap(r.structure as never, r.original_text as string | null), movements: r.movements as never,
  scoreType: r.score_type as never, ...(r.benchmark ? { benchmark: r.benchmark as never } : {}),
});

/** Hold dates so the program it follows no longer changes them here (the coach changed them). */
export async function holdDates(groupId: string, dates: string[]) {
  const ds = [...new Set(dates.filter(Boolean))];
  if (!ds.length) return;
  const [g] = await sql`SELECT track FROM groups WHERE id = ${groupId}`;
  if (g?.track !== 'minimal') return;
  for (const d of ds) await sql`INSERT INTO follow_holds (group_id, date) VALUES (${groupId}, ${d}) ON CONFLICT DO NOTHING`;
}

/** "Use the family's version again" for one date: drop what the coach set there (unless done) and follow again. */
export async function releaseDate(groupId: string, leaderId: string, date: string) {
  await sql`DELETE FROM follow_holds WHERE group_id = ${groupId} AND date = ${date}`;
  await sql`DELETE FROM program_days WHERE group_id = ${groupId} AND date = ${date} AND status IN ('proposed','approved')`;
  await syncFollower(groupId, leaderId, date, date);
}

export async function heldDates(groupId: string, from: string, to: string): Promise<Set<string>> {
  const rows = await sql`SELECT date::text AS date FROM follow_holds WHERE group_id = ${groupId} AND date BETWEEN ${from} AND ${to}`;
  return new Set(rows.map((r) => r.date as string));
}

/** The home version of a workout for a following program's location (saved), or the workout itself if it already fits. */
export async function homeVersionId(groupId: string, workoutId: string): Promise<string> {
  const [g] = await sql`SELECT track, default_equipment_id FROM groups WHERE id = ${groupId}`;
  if (g?.track !== 'minimal') return workoutId;
  const [r] = await sql`SELECT id, name, structure, movements, score_type, benchmark, original_text, signature FROM workouts WHERE id = ${workoutId}`;
  if (!r || String(r.signature ?? '').startsWith(SIG)) return workoutId;
  const profiles = (await sql`SELECT id, name, items FROM equipment_profiles WHERE group_id = ${groupId}`) as unknown as EquipmentProfile[];
  const profile = profiles.find((p) => p.id === g.default_equipment_id) ?? profiles[0];
  const w = workoutOfRow(r);
  if (profile && checkEquipment(w, profile, 1).ok) return workoutId;
  const jumpRope = !!profile?.items.some((i) => i.implement === 'jump-rope' && i.quantity > 0);
  const v = toMinimal(w, { jumpRope });
  return v ? saveMinimal(w, v.workout) : workoutId;
}

/** Keep a following program's days in [from, to] in step with the program it follows. Returns how many days changed. */
export async function syncFollower(groupId: string, leaderId: string, from: string, to: string): Promise<number> {
  if (groupId === leaderId) return 0;
  const [g] = await sql`SELECT track, default_equipment_id FROM groups WHERE id = ${groupId}`;
  // A challenge program ("Sunday + 2") is built from its own source program (decision 0041).
  if (g?.track === 'challenge') return syncChallengeProgram(groupId, from, to, leaderId);
  if (g?.track !== 'minimal') return 0;
  const [profiles, lead, mine, held] = await Promise.all([
    sql`SELECT id, name, items FROM equipment_profiles WHERE group_id = ${groupId}` as unknown as Promise<EquipmentProfile[]>,
    sql`SELECT d.date::text AS date, d.seq, d.status, d.alternatives, w.id, w.name, w.structure, w.movements, w.score_type, w.benchmark, w.original_text
      FROM program_days d JOIN workouts w ON w.id = d.main_workout_id
      WHERE d.group_id = ${leaderId} AND d.status IN ('proposed','approved') AND d.date BETWEEN ${from} AND ${to} ORDER BY d.date, d.seq`,
    sql`SELECT id, date::text AS date, seq, status, main_workout_id, origin, alternatives FROM program_days WHERE group_id = ${groupId} AND date BETWEEN ${from} AND ${to}`,
    heldDates(groupId, from, to),
  ]);
  if (!lead.length && !mine.length) return 0;
  const profile = profiles.find((p) => p.id === g.default_equipment_id) ?? profiles[0];
  const jumpRope = !!profile?.items.some((i) => i.implement === 'jump-rope' && i.quantity > 0);
  const altIds = [...new Set(lead.flatMap((r) => ((r.alternatives ?? []) as { candidateId: string }[]).map((a) => a.candidateId)))];
  const alts = new Map((altIds.length ? await sql`SELECT id, name, structure, movements, score_type, benchmark, original_text FROM workouts WHERE id = ANY(${altIds})` : []).map((r) => [r.id as string, workoutOfRow(r)]));
  const mineByKey = new Map(mine.map((m) => [`${m.date}|${m.seq}`, m]));

  // Precompute minimal versions in memory and batch-lookup existing saved minimal workouts in one query.
  const plannedDays: {
    r: (typeof lead)[number];
    key: string;
    here: (typeof mine)[number] | undefined;
    family: Workout;
    pick: { source: Workout; version: Workout; changes: string[] };
    others: { source: Workout; version: Workout; score: ScoreBreakdown }[];
  }[] = [];
  const neededSigs = new Set<string>();
  const wanted = new Set<string>();
  for (const r of lead) {
    const key = `${r.date}|${r.seq}`;
    if (held.has(r.date as string)) continue;
    const here = mineByKey.get(key);
    if (here && (here.status === 'done' || here.status === 'skipped')) { wanted.add(key); continue; }
    const family = workoutOfRow(r);
    const famAlts = (r.alternatives ?? []) as { candidateId: string; score?: ScoreBreakdown }[];
    const tries = [family, ...famAlts.map((a) => alts.get(a.candidateId)).filter((w): w is Workout => !!w)];
    let pick: { source: Workout; version: Workout; changes: string[] } | undefined;
    const others: { source: Workout; version: Workout; score: ScoreBreakdown }[] = [];
    for (const w of tries) {
      const v = toMinimal(w, { jumpRope });
      // It has to be doable at the program's home location (no box, no bar…), or the next alternative is tried.
      if (!v || (profile && !checkEquipment(v.workout, profile, 1).ok)) continue;
      if (!pick) pick = { source: w, version: v.workout, changes: v.changes };
      // The family day's other alternatives, in their home versions: the coach's choices under More….
      // Each keeps the family alternative's score (the console reads its notes), or an empty one for the family's own pick.
      else if (others.length < 4) others.push({ source: w, version: v.workout, score: famAlts.find((a) => a.candidateId === w.id)?.score ?? NO_SCORE });
    }
    if (!pick) continue;
    neededSigs.add(`${SIG}${pick.source.id}`);
    for (const o of others) neededSigs.add(`${SIG}${o.source.id}`);
    plannedDays.push({ r, key, here, family, pick, others });
  }

  const existingBySig = new Map<string, { id: string; name: string | null; score_type: string; structure: unknown; movements: unknown }>();
  if (neededSigs.size) {
    const existing = await sql`SELECT id, signature, name, structure, movements, score_type FROM workouts WHERE signature = ANY(${[...neededSigs]})`;
    for (const row of existing) {
      existingBySig.set(row.signature as string, {
        id: row.id as string, name: (row.name as string | null) ?? null, score_type: row.score_type as string,
        structure: row.structure, movements: row.movements,
      });
    }
  }
  const idCache = new Map<string, string>();
  const resolveMinimal = async (source: Workout, version: Workout): Promise<string> => {
    const sig = `${SIG}${source.id}`;
    const cached = idCache.get(sig);
    if (cached) return cached;
    const ex = existingBySig.get(sig);
    if (ex && ex.name === (version.name ?? null) && ex.score_type === version.scoreType
      && stable(ex.structure) === stable(version.structure) && stable(ex.movements) === stable(version.movements)) {
      idCache.set(sig, ex.id);
      return ex.id;
    }
    const id = await saveMinimal(source, version);
    idCache.set(sig, id);
    return id;
  };

  let changed = 0;
  for (const { r, key, here, family, pick, others } of plannedDays) {
    const pickId = await resolveMinimal(pick.source, pick.version);
    const resolvedOthers: { candidateId: string; score: ScoreBreakdown }[] = [];
    for (const o of others) resolvedOthers.push({ candidateId: await resolveMinimal(o.source, o.version), score: o.score });
    const alternatives = resolvedOthers.filter((a) => a.candidateId !== pickId);
    wanted.add(key);
    const origin = {
      by: 'minimal', follows: leaderId, from: family.id, fromTitle: workoutTitle(family), changes: pick.changes,
      ...(pick.source.id !== family.id ? { alternative: workoutTitle(pick.source) } : {}),
    };
    if (here) {
      if (here.main_workout_id === pickId && here.status === r.status && stable(here.origin) === stable(origin) && stable(here.alternatives) === stable(alternatives)) continue;
      await sql`UPDATE program_days SET main_workout_id = ${pickId}, status = ${r.status}, origin = ${sql.json(origin as never)}, alternatives = ${sql.json(alternatives as never)}, warnings = '[]'::jsonb, updated_at = now() WHERE id = ${here.id}`;
    } else {
      await sql`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
        VALUES (${groupId}, ${r.date}, ${r.seq}, ${r.status}, ${profile?.id ?? null}, ${pickId}, ${sql.json(origin as never)}, ${sql.json(alternatives as never)}, '[]'::jsonb)`;
    }
    changed++;
  }
  // Days the family no longer has (moved, skipped, re-planned away) go here too, unless done or skipped.
  for (const m of mine) {
    if (wanted.has(`${m.date}|${m.seq}`) || m.status === 'done' || m.status === 'skipped' || held.has(m.date as string)) continue;
    await sql`DELETE FROM program_days WHERE id = ${m.id}`;
    changed++;
  }
  return changed;
}

/**
 * The general minimal-equipment program (coach, 2026-12-10): created once, empty, following the family's program, with
 * a home location of light dumbbells (pairs of 5, 10 and 15 lb), a jump rope and a running route. The coach can rename
 * it, change its location and add people.
 */
export async function ensureMinimalProgram(leaderId: string): Promise<boolean> {
  if ((await sql`SELECT 1 FROM groups WHERE id = 'minimal'`).length) return false;
  const [lead] = await sql`SELECT training_days FROM groups WHERE id = ${leaderId}`;
  if (!lead) return false;
  const [pol] = await sql`SELECT policy FROM programming_policy WHERE group_id = ${leaderId}`;
  const items = [
    { implement: 'dumbbell', quantity: 6, loads: [{ value: 5, unit: 'lb', qty: 2 }, { value: 10, unit: 'lb', qty: 2 }, { value: 15, unit: 'lb', qty: 2 }] },
    { implement: 'jump-rope', quantity: 1 },
    { implement: 'none', quantity: 1, note: 'running route' },
  ];
  await sql.begin(async (tx) => {
    await tx`INSERT INTO groups (id, name, training_days, track) VALUES ('minimal', 'Minimal Equipment', ${lead.training_days}, 'minimal')`;
    await tx`INSERT INTO equipment_profiles (id, group_id, name, items) VALUES ('minimal-home', 'minimal', 'Home: light dumbbells', ${tx.json(items as never)})`;
    await tx`UPDATE groups SET default_equipment_id = 'minimal-home' WHERE id = 'minimal'`;
    if (pol) await tx`INSERT INTO programming_policy (group_id, policy) VALUES ('minimal', ${tx.json(pol.policy as never)}) ON CONFLICT DO NOTHING`;
  });
  return true;
}
