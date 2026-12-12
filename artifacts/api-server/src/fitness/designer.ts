/**
 * The workout designer for a program day (fitness-core designer.ts): drafts from the methodology templates, and the
 * coach's pick saved as a library workout (source "designer") and put on the day.
 */
import { sql, getGroup, getEquipmentProfiles, getPolicy } from '@workspace/fitness-db';
import { designDrafts, templateStats, deriveTags, keyOf, nameOf, movementModality, FAMILY_BY_ID, workoutTitle, addDays, type TemplateStats, type Workout, type MovementRef, type Draft } from '@workspace/fitness-core';
import { createHash } from 'node:crypto';

let statsCache: { at: number; v: TemplateStats } | undefined;
async function stats(): Promise<TemplateStats> {
  if (statsCache && Date.now() - statsCache.at < 3600_000) return statsCache.v;
  const rows = await sql`SELECT structure, movements, score_type FROM workouts WHERE source = 'published' AND programmable
    AND ((structure->>'kind' = 'for-time' AND jsonb_array_length(movements) = 2) OR (structure->>'kind' = 'amrap' AND jsonb_array_length(movements) = 3))`;
  const v = templateStats(rows.map((r) => ({ id: '', structure: r.structure, movements: r.movements, scoreType: r.score_type } as Workout)));
  statsCache = { at: Date.now(), v };
  return v;
}

/** The day, its location and what was done or planned close to it. */
async function draftsFor(groupId: string, dayId: string): Promise<{ drafts: Draft[]; date: string } | undefined> {
  const [d] = await sql`SELECT date::text AS date, equipment_profile_id FROM program_days WHERE id = ${dayId} AND group_id = ${groupId}`;
  if (!d) return undefined;
  const [group, profiles, policy, s] = await Promise.all([getGroup(groupId), getEquipmentProfiles(groupId), getPolicy(groupId), stats()]);
  const profile = profiles.find((p) => p.id === d.equipment_profile_id) ?? profiles.find((p) => p.id === group.default_equipment_id) ?? profiles[0];
  if (!profile) return { drafts: [], date: d.date };
  const from = addDays(d.date, -2), to = addDays(d.date, 2);
  const near = await sql`
    SELECT DISTINCT m.family FROM (
      SELECT w.movements FROM program_days pd JOIN workouts w ON w.id = pd.main_workout_id
        WHERE pd.group_id = ${groupId} AND pd.id <> ${dayId} AND pd.status IN ('proposed','approved','done') AND pd.date BETWEEN ${from} AND ${to}
      UNION ALL
      SELECT r.performed->'movements' FROM results r WHERE r.date BETWEEN ${from} AND ${to}
        AND r.athlete_id IN (SELECT athlete_id FROM group_members WHERE group_id = ${groupId})
    ) x, jsonb_to_recordset(x.movements) AS e(movement jsonb), LATERAL (SELECT e.movement->>'family' AS family) m`;
  const drafts = designDrafts({ date: d.date, stats: s, profile, groupSize: policy.rules.groupSize, track: group.track ?? 'full', recentFamilies: new Set(near.map((r) => r.family as string)) });
  return { drafts, date: d.date };
}

export async function getDrafts(groupId: string, dayId: string) {
  const r = await draftsFor(groupId, dayId);
  if (!r) return { drafts: [] };
  return { date: r.date, drafts: r.drafts.map((x, i) => ({ index: i, template: x.template, title: x.title, workout: x.workout, why: x.why, cards: x.cards })) };
}

/** Save the coach's pick as a library workout and put it on the day. Returns false when the draft no longer exists. */
export async function useDraft(groupId: string, dayId: string, index: number): Promise<boolean> {
  const r = await draftsFor(groupId, dayId);
  const draft = r?.drafts[index];
  if (!draft) return false;
  const id = await saveLibraryWorkout(draft.workout, draft.text, 'designer');
  await sql`UPDATE program_days SET main_workout_id = ${id}, origin = ${sql.json({ by: 'coach', draft: draft.template, cards: draft.cards } as never)}, updated_at = now()
    WHERE id = ${dayId} AND group_id = ${groupId}`;
  return true;
}

/**
 * Save a workout to the library (the same structure and movements are saved once) with its movements indexed for
 * search. `source`: 'designer' for the designer's drafts, 'coach' for one the coach wrote. Returns its id.
 */
export async function saveLibraryWorkout(w: Workout, text: string, source: 'designer' | 'coach', name = workoutTitle(w)): Promise<string> {
  const sig = `${source}:${createHash('sha256').update(JSON.stringify([w.structure, w.movements])).digest('hex').slice(0, 24)}`;
  const [row] = await sql`
    INSERT INTO workouts (signature, name, structure, movements, score_type, tags, source, original_text, programmable)
    VALUES (${sig}, ${name}, ${sql.json(w.structure as never)}, ${sql.json(w.movements as never)}, ${w.scoreType}, ${sql.json(deriveTags(w) as never)}, ${source}, ${text}, true)
    ON CONFLICT (signature) DO UPDATE SET signature = EXCLUDED.signature RETURNING id`;
  const id = row!.id as string;
  for (const [i, m] of w.movements.entries()) {
    const key = keyOf(m.movement);
    await sql`INSERT INTO movements (key, family, name, modality, pattern, ref) VALUES (${key}, ${m.movement.family}, ${nameOf(m.movement)}, ${movementModality({ movement: m.movement })}, ${FAMILY_BY_ID[m.movement.family]!.pattern}, ${sql.json(m.movement as MovementRef as never)})
      ON CONFLICT (key) DO NOTHING`;
    await sql`INSERT INTO workout_movements (workout_id, position, movement_key) VALUES (${id}, ${i}, ${key}) ON CONFLICT DO NOTHING`;
  }
  return id;
}
