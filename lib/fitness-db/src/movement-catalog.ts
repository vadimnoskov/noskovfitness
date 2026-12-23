/**
 * The movement catalog in the database (decision 0050). The server fills table movement_families from the built-in list
 * the first time, then loads it into the engine at start: from then on the table is the source of truth, and a built-in
 * movement added in a later release is only inserted, never written over what the coach has.
 */
import { BUILT_IN_FAMILIES, setCatalog, type Family } from '@workspace/fitness-core';
import { sql } from './client';

const ATTRIBUTES = ['count', 'start', 'receive', 'style', 'position', 'variants', 'defaultCount'] as const;

/** A catalog movement as a table row. `sort` leaves gaps, so a movement can be placed between two others. */
export function toRow(f: Family, sort: number) {
  return {
    id: f.id, sort, name: f.name, modality: f.modality, pattern: f.pattern, unit: f.unit, implements: f.implements,
    attributes: Object.fromEntries(ATTRIBUTES.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])),
    match: f.match, variant_match: f.variantMatch ?? [], variant_names: f.variantNames ?? {}, base_name: f.baseName ?? null, contains: f.contains ?? [], facts: f.facts ?? null,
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
  };
}

/** Add the built-in movements the table doesn't have yet. Returns how many. */
export async function seedMovementCatalog(): Promise<number> {
  const have = new Set((await sql`SELECT id FROM movement_families`).map((r) => r.id as string));
  const rows = BUILT_IN_FAMILIES.map((f, i) => toRow(f, (i + 1) * 100)).filter((r) => !have.has(r.id));
  for (const r of rows) {
    await sql`INSERT INTO movement_families (id, sort, name, modality, pattern, unit, implements, attributes, match, variant_match, variant_names, base_name, contains, facts)
      VALUES (${r.id}, ${r.sort}, ${r.name}, ${r.modality}, ${r.pattern}, ${r.unit}, ${sql.json(r.implements)}, ${sql.json(r.attributes as never)}, ${sql.json(r.match)},
        ${sql.json(r.variant_match)}, ${sql.json(r.variant_names)}, ${r.base_name}, ${sql.json(r.contains)}, ${r.facts ? sql.json(r.facts as never) : null}) ON CONFLICT (id) DO NOTHING`;
  }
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
  return { added, movements: families.length };
}
