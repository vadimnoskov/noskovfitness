/**
 * The movement catalog in the database (decision 0050). The server fills table movement_families from the built-in list
 * the first time, then loads it into the engine at start: from then on the table is the source of truth, and a built-in
 * movement added in a later release is only inserted, never written over what the coach has.
 */
import { BUILT_IN_FAMILIES, setCatalog, nameOf, movementModality, type Family, type MovementRef } from '@workspace/fitness-core';
import { sql } from './client';

const ATTRIBUTES = ['count', 'start', 'receive', 'style', 'position', 'variants', 'defaultCount'] as const;

/** A catalog movement as a table row. `sort` leaves gaps, so a movement can be placed between two others. */
export function toRow(f: Family, sort: number) {
  return {
    id: f.id, sort, name: f.name, modality: f.modality, pattern: f.pattern, unit: f.unit, implements: f.implements,
    attributes: Object.fromEntries(ATTRIBUTES.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])),
    match: f.match, variant_match: f.variantMatch ?? [], variant_names: f.variantNames ?? {}, base_name: f.baseName ?? null, contains: f.contains ?? [], facts: f.facts ?? null,
    spellings: f.spellings ?? [], instructions: f.instructions ?? null, own: !!f.own,
  };
}

/** The table row as the engine reads it; empty optional fields are left out, as in the built-in list. */
export function fromRow(r: Omit<ReturnType<typeof toRow>, 'sort'>): Family {
  return {
    id: r.id, name: r.name, modality: r.modality, pattern: r.pattern, implements: r.implements, unit: r.unit, match: r.match,
    ...(r.attributes as Partial<Family>),
    ...(r.variant_match.length ? { variantMatch: r.variant_match } : {}),
    ...(Object.keys(r.variant_names).length ? { variantNames: r.variant_names } : {}),
    ...(r.base_name ? { baseName: r.base_name } : {}),
    ...(r.contains.length ? { contains: r.contains } : {}),
    ...(r.facts ? { facts: r.facts } : {}),
    ...(r.spellings?.length ? { spellings: r.spellings } : {}),
    ...(r.instructions ? { instructions: r.instructions } : {}),
    ...(r.own ? { own: true as const } : {}),
  };
}

const JSON_COLUMNS = ['implements', 'attributes', 'match', 'variant_match', 'variant_names', 'contains', 'facts', 'spellings'] as const;
/** The row with its lists and objects marked as JSON for the database. */
const columns = (r: ReturnType<typeof toRow>) => ({ ...r, ...Object.fromEntries(JSON_COLUMNS.map((k) => [k, r[k] === null ? null : sql.json(r[k] as never)])) });

/** Add the built-in movements the table doesn't have yet. Returns how many. */
export async function seedMovementCatalog(): Promise<number> {
  const have = new Set((await sql`SELECT id FROM movement_families`).map((r) => r.id as string));
  const rows = BUILT_IN_FAMILIES.map((f, i) => toRow(f, (i + 1) * 100)).filter((r) => !have.has(r.id));
  for (const r of rows) await sql`INSERT INTO movement_families ${sql(columns(r) as never)} ON CONFLICT (id) DO NOTHING`;
  // Rows from before the facts had a column (or added without them) get the built-in facts; facts already there stay.
  for (const { id } of await sql`SELECT id FROM movement_families WHERE facts IS NULL`) {
    const facts = BUILT_IN_FAMILIES.find((f) => f.id === id)?.facts;
    if (facts) await sql`UPDATE movement_families SET facts = ${sql.json(facts as never)}, updated_at = now() WHERE id = ${id} AND facts IS NULL`;
  }
  return rows.length;
}

export async function readMovementCatalog(): Promise<Family[]> {
  return (await sql`SELECT * FROM movement_families ORDER BY sort, id`).map((r) => fromRow(r as never));
}

/** Fill the table if needed, then make it the catalog the engine uses. Throws (and changes nothing) when it can't be read. */
export async function loadMovementCatalog(): Promise<{ added: number; movements: number }> {
  const added = await seedMovementCatalog();
  const families = await readMovementCatalog();
  setCatalog(families);
  stamp = await catalogStamp();
  checkedAt = Date.now();
  return { added, movements: families.length };
}

// ---- changes from the Movements screen ----------------------------------------------------------------------------

let stamp = '', checkedAt = 0;
const catalogStamp = async () => { const [r] = await sql`SELECT count(*)::int AS n, max(updated_at)::text AS at FROM movement_families`; return `${r!.n} ${r!.at}`; };
/** Several servers may run: once a minute, look whether another one changed the catalog, and load it if so. */
export async function refreshMovementCatalog(): Promise<void> {
  if (Date.now() - checkedAt < 60_000) return;
  checkedAt = Date.now();
  if ((await catalogStamp()) !== stamp) await loadMovementCatalog();
}

/** Save a new or changed movement, keep the record before and after, and use the new catalog at once. */
export async function saveMovement(after: Family, by: string): Promise<void> {
  const current = await readMovementCatalog();
  const before = current.find((f) => f.id === after.id);
  // Checked as a whole first: a list the engine can't use is refused here and nothing is stored.
  setCatalog(before ? current.map((f) => (f.id === after.id ? after : f)) : [...current, after]);
  try {
    await sql.begin(async (tx) => {
      const [last] = await tx`SELECT coalesce(max(sort), 0)::int AS sort FROM movement_families`;
      const { sort: _s, id: _i, ...set } = columns(toRow(after, 0));
      if (before) await tx`UPDATE movement_families SET ${tx(set as never)}, updated_at = now() WHERE id = ${after.id}`;
      else await tx`INSERT INTO movement_families ${tx(columns(toRow(after, last!.sort + 100)) as never)}`;
      await tx`INSERT INTO movement_changes (family_id, changed_by, before, after) VALUES (${after.id}, ${by}, ${before ? tx.json(before as never) : null}, ${tx.json(after as never)})`;
      // The versions that workouts use carry the shown name and type.
      for (const m of await tx`SELECT key, ref FROM movements WHERE family = ${after.id}`) {
        await tx`UPDATE movements SET name = ${nameOf(m.ref as MovementRef)}, modality = ${movementModality({ movement: m.ref as MovementRef })}, pattern = ${after.pattern} WHERE key = ${m.key}`;
      }
    });
  } finally { await loadMovementCatalog(); }
}

/** Remove a movement the coach added, when no workout has it. Returns false when one does (or it is built in). */
export async function deleteMovement(id: string, by: string): Promise<boolean> {
  const before = (await readMovementCatalog()).find((f) => f.id === id);
  if (!before?.own) return false;
  const done = await sql.begin(async (tx) => {
    const [used] = await tx`SELECT EXISTS (SELECT 1 FROM workouts w WHERE w.movements @> jsonb_build_array(jsonb_build_object('movement', jsonb_build_object('family', ${id}::text))))
      OR EXISTS (SELECT 1 FROM results r WHERE r.performed->'movements' @> jsonb_build_array(jsonb_build_object('movement', jsonb_build_object('family', ${id}::text))))
      OR EXISTS (SELECT 1 FROM movement_families f WHERE f.id <> ${id} AND f.facts->'home' @> jsonb_build_array(jsonb_build_object('to', jsonb_build_object('family', ${id}::text)))) AS yes`;
    if (used!.yes) return false;
    await tx`UPDATE demo_clips SET movement_key = NULL, updated_at = now() WHERE split_part(movement_key, '|', 1) = ${id}`;
    await tx`UPDATE demo_clips SET also_keys = ARRAY(SELECT k FROM unnest(also_keys) k WHERE split_part(k, '|', 1) <> ${id}), updated_at = now() WHERE EXISTS (SELECT 1 FROM unnest(also_keys) k WHERE split_part(k, '|', 1) = ${id})`;
    await tx`DELETE FROM movements WHERE family = ${id}`;
    await tx`DELETE FROM movement_families WHERE id = ${id}`;
    await tx`INSERT INTO movement_changes (family_id, changed_by, before) VALUES (${id}, ${by}, ${tx.json(before as never)})`;
    return true;
  });
  if (done) await loadMovementCatalog();
  return done;
}
