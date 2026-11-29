/**
 * What Individual Rx needs about a person: their pace against the estimate and their conditioning level. Cached for a
 * minute, since Today asks for it once per planned workout.
 */
import { sql } from '@workspace/fitness-db';
import { paceFactor, powerPoints, conditioning, movementWeaknesses, weaknessList, learnLoads, type Workout, type WeaknessItem, type LearnedLoads } from '@workspace/fitness-core';

const cache = new Map<string, { at: number; v: { pace: number; paceN: number; level: number | null } }>();

export async function rxContext(athleteId: string): Promise<{ pace: number; paceN: number; level: number | null }> {
  const hit = cache.get(athleteId);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const [[a], results, dims] = await Promise.all([
    sql`SELECT sex, conditioning_prior FROM athletes WHERE id = ${athleteId}`,
    sql`SELECT id, date::text AS date, workout_id, performed, score, completed, tags FROM results
        WHERE athlete_id = ${athleteId} AND date > current_date - 1830 ORDER BY date`,
    sql`SELECT kind, date::text AS date, value::float8 AS value, unit FROM measurements WHERE athlete_id = ${athleteId}`,
  ]);
  if (!a) return { pace: 1, paceN: 0, level: null };
  const recent = results.filter((r) => (r.date as string) > new Date(Date.now() - 730 * 86400000).toISOString().slice(0, 10));
  const p = paceFactor(recent.map((r) => ({ performed: r.performed as Workout, score: r.score as { timeSec?: number }, completed: r.completed as boolean })));
  const { points } = powerPoints(results as never, a.sex, dims as never);
  const c = conditioning(points, results.map((r) => r.date as string), new Date().toISOString().slice(0, 10), a.conditioning_prior ?? null);
  const v = { pace: p.factor, paceN: p.n, level: c.level };
  cache.set(athleteId, { at: Date.now(), v });
  return v;
}
export const forgetRxContext = (athleteId: string) => cache.delete(athleteId);

/** A person's weakness list for warm-up weakness work: the coach's choices, then the last 2 years of results. Cached a minute. */
const wcache = new Map<string, { at: number; v: WeaknessItem[] }>();
export async function weaknessContext(athleteId: string): Promise<WeaknessItem[]> {
  const hit = wcache.get(athleteId);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const [[a], results] = await Promise.all([
    sql`SELECT weaknesses FROM athletes WHERE id = ${athleteId}`,
    sql`SELECT date::text AS date, performed, as_prescribed FROM results WHERE athlete_id = ${athleteId} AND date > current_date - 740 ORDER BY date`,
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const detected = movementWeaknesses(results.map((r) => ({ date: r.date as string, performed: r.performed as Workout, asPrescribed: r.as_prescribed as boolean })), today);
  const v = weaknessList(Array.isArray(a?.weaknesses) ? (a!.weaknesses as string[]) : [], detected);
  wcache.set(athleteId, { at: Date.now(), v });
  return v;
}
export const forgetWeaknesses = (athleteId: string) => wcache.delete(athleteId);

/** What a person's recent results teach about their weights (fitness-core learn.ts). Cached a minute; cleared on a new result. */
const lcache = new Map<string, { at: number; v: LearnedLoads }>();
export async function learnedContext(athleteId: string, sex: 'male' | 'female'): Promise<LearnedLoads> {
  const hit = lcache.get(athleteId);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const rows = await sql`SELECT r.date::text AS date, r.performed, r.tags->>'timeDomain' AS td, w.structure, w.movements, w.score_type, w.name
    FROM results r LEFT JOIN workouts w ON w.id = r.workout_id WHERE r.athlete_id = ${athleteId} AND r.date > current_date - 200`;
  const v = learnLoads(rows.map((r) => ({ date: r.date as string, performed: r.performed as Workout, timeDomain: (r.td as string | null) ?? undefined,
    ...(r.movements ? { standard: { id: '', name: r.name ?? undefined, structure: r.structure, movements: r.movements, scoreType: r.score_type } as Workout } : {}) })), sex, new Date().toISOString().slice(0, 10));
  lcache.set(athleteId, { at: Date.now(), v });
  return v;
}
export const forgetLearned = (athleteId: string) => lcache.delete(athleteId);
