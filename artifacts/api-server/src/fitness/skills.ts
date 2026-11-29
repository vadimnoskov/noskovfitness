/**
 * The ten skills section of the athlete picture (fitness-core skills.ts), and the coach's ratings of practice skills.
 */
import { sql, getEquipmentProfiles, getGroup } from '@workspace/fitness-db';
import { skillRows, SKILLS, scoreText, withCap, type Workout, type PowerPoint, type SkillKey, type SkillRating } from '@workspace/fitness-core';
import { InputError } from './logging';
import { coachesAthlete, programOfAthlete } from './data';
import type { User } from './accounts';

const TEST_NAMES = [...new Set(SKILLS.flatMap((s) => s.tests.flatMap((g) => g.options.map((o) => o.name))))];

export async function skillsFor(athleteId: string, results: readonly Record<string, unknown>[], points: PowerPoint[], screen: { mark: string; date: string } | undefined, today: string) {
  const groupId = await programOfAthlete(athleteId);
  const [group, profiles, rows, [a]] = await Promise.all([
    getGroup(groupId), getEquipmentProfiles(groupId),
    sql`SELECT DISTINCT ON (name) id, name, structure, movements, score_type, original_text FROM workouts WHERE name IN ${sql(TEST_NAMES)} ORDER BY name, (benchmark IS NOT NULL) DESC, created_at`,
    sql`SELECT skill_ratings FROM athletes WHERE id = ${athleteId}`,
  ]);
  const profile = profiles.find((p) => p.id === group?.default_equipment_id) ?? profiles[0];
  const workouts = new Map(rows.map((r) => [r.name as string, { id: r.id, name: r.name, structure: withCap(r.structure, r.original_text), movements: r.movements, scoreType: r.score_type } as Workout]));
  const from2y = new Date(Date.parse(`${today}T00:00:00Z`) - 730 * 86400000).toISOString().slice(0, 10);
  const last = new Map<string, { date: string; text: string }>();
  const rxFamilies = new Set<string>();
  for (const r of results) {
    const name = r.name as string, date = r.date as string;
    if (TEST_NAMES.includes(name) && (!last.has(name) || last.get(name)!.date < date)) last.set(name, { date, text: scoreText({ score: r.score as never, completed: r.completed as boolean }) });
    if (r.as_prescribed && date >= from2y) for (const m of ((r.performed as Workout | null)?.movements ?? [])) rxFamilies.add(m.movement.family);
  }
  return skillRows({ today, ...(profile ? { profile } : {}), workouts, last, rxFamilies, points, ratings: (a?.skill_ratings ?? {}) as Partial<Record<SkillKey, SkillRating>>, ...(screen ? { screen } : {}) });
}

/** Coach: rate a practice skill 1–5 (0 clears it), with an optional note of the test used. */
export async function rateSkill(user: User, f: Record<string, unknown>) {
  const athleteId = String(f.athleteId ?? ''), key = String(f.skill ?? '') as SkillKey, date = String(f.date ?? '');
  if (!(await coachesAthlete(user, athleteId))) throw new InputError('You do not coach this athlete.', 403);
  const def = SKILLS.find((s) => s.key === key);
  if (!def?.rated) throw new InputError('Choose one of the practice skills.');
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw new InputError('Choose the date.');
  const rating = Number(f.rating);
  if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw new InputError('Rate from 1 to 5 (0 clears it).');
  const note = String(f.note ?? '').trim().slice(0, 300);
  const [a] = await sql`SELECT skill_ratings FROM athletes WHERE id = ${athleteId}`;
  const all = { ...((a?.skill_ratings ?? {}) as Record<string, SkillRating>) };
  if (rating === 0) delete all[key]; else all[key] = { rating, date, ...(note ? { note } : {}) };
  await sql`UPDATE athletes SET skill_ratings = ${sql.json(all as never)} WHERE id = ${athleteId}`;
  return { ok: true };
}
