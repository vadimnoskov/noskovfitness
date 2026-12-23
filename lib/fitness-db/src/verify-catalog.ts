/**
 * Proof that the engine works the same from the database's movement catalog as from the built-in one: reads every library
 * workout, derives what the planner uses, and proposes eight weeks for each program that is planned (nothing is saved), once
 * with each catalog, and lists every difference.
 *
 *   DATABASE_URL=... pnpm --filter @workspace/fitness-db run verify:catalog
 *
 * Read-only, except that it fills the movement table if it is empty. Once the coach has edited movements, differences
 * for those movements are expected.
 */
import {
  BUILT_IN_FAMILIES, setCatalog, readWrittenWorkout, deriveTags, estimateMinutes, toMinimal, toDumbbell, workoutLines, workoutTitle, suggestWarmUp, stimulusFor, checkEquipment, nameOf, resolve, plan, addDays, FAMILIES,
  type Workout, type EquipmentProfile,
} from '@workspace/fitness-core';
import { sql } from './client';
import { planInput } from './engine';
import { loadMovementCatalog } from './movement-catalog';

const rows = await sql`SELECT id, name, original_text, structure, movements, score_type FROM workouts ORDER BY id`;
const profiles = (await sql`SELECT id, name, items, limits FROM equipment_profiles ORDER BY id`) as unknown as EquipmentProfile[];
const programs = await sql`SELECT id FROM groups WHERE track NOT IN ('minimal', 'challenge') ORDER BY id`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

let planned = 0;
/** Everything the catalog feeds, per workout and per program, as text. */
async function snapshot(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const r of rows) {
    const w: Workout = { id: r.id, name: r.name ?? undefined, structure: r.structure, movements: r.movements, scoreType: r.score_type };
    const lines = String(r.original_text ?? '').split('\n');
    out.set(`workout ${r.id} (${r.name ?? lines[0]})`, JSON.stringify([
      r.original_text ? readWrittenWorkout(r.original_text) : null, lines.map((l) => resolve(l)), w.movements.map((m) => nameOf(m.movement)),
      deriveTags(w), estimateMinutes(w), workoutLines(w), workoutTitle(w), toMinimal(w), toDumbbell(w),
      suggestWarmUp(w), stimulusFor(w, deriveTags(w)), profiles.map((p) => checkEquipment(w, p, 4)),
    ]));
  }
  // The next four weeks as they stand, and four empty weeks later on, so every day there is the planner's own pick.
  planned = 0;
  for (const g of programs) for (const from of [today, addDays(today, 180)]) {
    const proposals = plan((await planInput(g.id, from, addDays(from, 27))).input);
    planned += proposals.length;
    out.set(`program ${g.id} from ${from}`, JSON.stringify(proposals));
  }
  return out;
}

setCatalog(BUILT_IN_FAMILIES);
const builtIn = await snapshot();
const { added, movements } = await loadMovementCatalog();
const sameOrder = BUILT_IN_FAMILIES.every((f, i) => FAMILIES[i]?.id === f.id);
const fromDb = await snapshot();
await sql.end();

const different = [...builtIn].filter(([k, v]) => fromDb.get(k) !== v).map(([k]) => k);
console.log({ movements, addedNow: added, sameOrder, workoutsChecked: rows.length, programs: programs.length, daysPlanned: planned, different: different.length });
if (different.length) { console.log(different.slice(0, 50).join('\n')); process.exitCode = 1; }
