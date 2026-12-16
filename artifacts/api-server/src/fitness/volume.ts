/**
 * Volume-jump warnings for planned workouts (fitness-core volume.ts): per person, against their own most reps of each
 * movement in one workout over the previous 12 months, plus a warning after a layoff. Thresholds are coach settings.
 */
import { sql, getPolicy } from '@workspace/fitness-db';
import { usualVolume, volumeWarnings, type UsualVolume, type Workout, type Result } from '@workspace/fitness-core';
import { GROUP_ID } from './data';

type Row = Pick<Result, 'performed' | 'score' | 'completed'> & { athlete_id: string; date: string };

const vcache = new Map<string, { at: number; v: UsualVolume }>();
export const forgetVolume = (athleteId: string) => {
  for (const k of vcache.keys()) if (k.startsWith(`${athleteId}|`)) vcache.delete(k);
};

/** Warnings for each (person, date, workout), keyed "athleteId|date". Only dates from `today` on are checked. */
export async function volumeWarningsFor(athletes: { id: string; name: string }[], items: { date: string; workout: Workout }[], today: string, groupId = GROUP_ID) {
  const out = new Map<string, string[]>();
  const todo = items.filter((i) => i.date >= today);
  if (!todo.length || !athletes.length) return out;
  const now = Date.now();
  const missing = athletes.map((a) => a.id).filter((id) => {
    const hit = vcache.get(`${id}|${today}`);
    return !(hit && now - hit.at < 60_000);
  });
  const [policy, rows] = await Promise.all([
    getPolicy(groupId),
    missing.length
      ? (sql`SELECT athlete_id, date::text AS date, performed, score, completed FROM results
          WHERE athlete_id = ANY(${missing}) AND date >= ${today}::date - 400 ORDER BY date` as unknown as Promise<Row[]>)
      : Promise.resolve([] as Row[]),
  ]);
  if (missing.length) {
    const byAthlete = new Map<string, Row[]>();
    for (const id of missing) byAthlete.set(id, []);
    for (const r of rows) byAthlete.get(r.athlete_id)?.push(r);
    const stamped = Date.now();
    for (const [id, list] of byAthlete) vcache.set(`${id}|${today}`, { at: stamped, v: usualVolume(list, today) });
  }
  const rules = { factor: policy.rules.volumeJumpFactor, minReps: policy.rules.volumeJumpMinReps, layoffDays: policy.rules.returnAfterDays };
  for (const a of athletes) {
    const usual = vcache.get(`${a.id}|${today}`)!.v;
    for (const i of todo) {
      const w = volumeWarnings(i.workout, usual, i.date, rules, today);
      if (w.length) out.set(`${a.id}|${i.date}`, w);
    }
  }
  return out;
}
