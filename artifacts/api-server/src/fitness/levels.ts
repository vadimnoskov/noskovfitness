/**
 * Workout levels, Fitness Level and imbalances (fitness-core levels.ts) from the coach's private percentile tables,
 * kept in the database (app_meta 'percentile_tables'), never in the repository. The head coach uploads them once.
 */
import { sql } from '@workspace/fitness-db';
import { parsePercentiles, workoutLevels, fitnessLevel, imbalances, IMBALANCE_SKILL, SKILL_MOVEMENTS, type PercentileRow, type LevelResult } from '@workspace/fitness-core';
import { InputError } from './logging';
import type { User } from './accounts';

let cache: { at: number; rows: PercentileRow[] } | undefined;
const ensureMeta = () => sql`CREATE TABLE IF NOT EXISTS app_meta (key text PRIMARY KEY, value text NOT NULL)`;

export async function percentileTables(): Promise<PercentileRow[]> {
  if (cache && Date.now() - cache.at < 300_000) return cache.rows;
  await ensureMeta();
  const [r] = await sql`SELECT value FROM app_meta WHERE key = 'percentile_tables'`;
  const rows = r ? parsePercentiles(r.value as string) : [];
  cache = { at: Date.now(), rows };
  return rows;
}

/** Head coach: save the tables (tab-separated text: workout, unit, m/f, 99th … 20th). */
export async function savePercentiles(user: User, f: Record<string, unknown>) {
  if (!user.isCoach) throw new InputError('Head coach only.', 403);
  const text = typeof f.tsv === 'string' ? f.tsv : '';
  if (text.length > 200_000) throw new InputError('The file is too large.');
  const rows = parsePercentiles(text);
  if (!rows.length) throw new InputError('No tables found: each line is workout, unit, m or f, then the 99th to 20th percentile values, separated by tabs.');
  await ensureMeta();
  await sql`INSERT INTO app_meta (key, value) VALUES ('percentile_tables', ${text}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  cache = undefined;
  return { ok: true, tables: rows.length, workouts: new Set(rows.map((r) => r.workout)).size };
}

/** The levels section of the athlete picture (null when no tables are loaded). */
export async function levelsFor(results: readonly Record<string, unknown>[], sex: 'male' | 'female', units: 'lb' | 'kg', chosen: string[], today: string) {
  const tables = await percentileTables();
  if (!tables.length) return null;
  const rs: LevelResult[] = results.map((r) => ({ date: r.date as string, score: (r.score ?? {}) as LevelResult['score'], completed: r.completed as boolean, asPrescribed: r.as_prescribed as boolean, name: r.name as string, performed: r.performed as LevelResult['performed'] }));
  const levels = workoutLevels(tables, rs, sex, units, today);
  const groups = imbalances(levels, tables);
  // A lagging gymnastics movement can go into warm-up weakness work, if the coach adds it.
  const gym = groups.find((g) => g.key === 'gymnastics');
  const suggest = gym && (gym.status === 'major' || gym.status === 'minor') && gym.lowest && IMBALANCE_SKILL[gym.lowest]
    && !chosen.includes(IMBALANCE_SKILL[gym.lowest]!) ? [{ key: IMBALANCE_SKILL[gym.lowest]!, name: SKILL_MOVEMENTS.find((m) => m.key === IMBALANCE_SKILL[gym.lowest!])?.name ?? gym.lowest,
      why: `${gym.lowest} is ${gym.spread} levels below your best gymnastics max set (${gym.status} imbalance)` }] : [];
  return {
    fitness: fitnessLevel(levels, tables), imbalances: groups,
    workouts: [...levels.values()].sort((a, b) => (b.level ?? 0) - (a.level ?? 0)),
    tables: new Set(tables.filter((t) => t.sex === sex).map((t) => t.workout)).size,
    suggest,
  };
}
