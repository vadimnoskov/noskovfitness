/**
 * The photos of a journal entry, up to six of one meal. The first is in journal_photos and the others in
 * journal_more_photos, so entries from before there could be several didn't have to change.
 */
import { sql } from '@workspace/fitness-db';

export const MAX_PHOTOS = 6;

/** In the order they were added, base64. */
export async function photosOf(entryId: string): Promise<string[]> {
  return (await sql`SELECT data FROM (SELECT 0 AS position, data FROM journal_photos WHERE entry_id = ${entryId}
    UNION ALL SELECT position, data FROM journal_more_photos WHERE entry_id = ${entryId}) p ORDER BY position`).map((r) => r.data as string);
}

/** One of them; 0 is the first. */
export async function photoAt(entryId: string, n: number): Promise<string | null> {
  if (!Number.isInteger(n) || n < 0 || n >= MAX_PHOTOS) return null;
  const [p] = n === 0 ? await sql`SELECT data FROM journal_photos WHERE entry_id = ${entryId}` : await sql`SELECT data FROM journal_more_photos WHERE entry_id = ${entryId} AND position = ${n}`;
  return (p?.data as string | undefined) ?? null;
}

/** Changes when any photo of the entry changes, to notice a correction made while Claude was reading. */
export const photoMark = (entryId: string) => sql`(SELECT coalesce(string_agg(md5(data), ',' ORDER BY position), '') FROM (SELECT 0 AS position, data FROM journal_photos WHERE entry_id = ${entryId}
  UNION ALL SELECT position, data FROM journal_more_photos WHERE entry_id = ${entryId}) p)`;

/** Replaces all photos of an entry with these, in this order. */
export async function setPhotos(tx: typeof sql, entryId: string, photos: string[]): Promise<void> {
  await tx`DELETE FROM journal_photos WHERE entry_id = ${entryId}`;
  await tx`DELETE FROM journal_more_photos WHERE entry_id = ${entryId}`;
  for (const [n, data] of photos.entries()) {
    const bytes = Buffer.byteLength(data, 'base64');
    if (n === 0) await tx`INSERT INTO journal_photos (entry_id, data, bytes) VALUES (${entryId}, ${data}, ${bytes})`;
    else await tx`INSERT INTO journal_more_photos (entry_id, position, data, bytes) VALUES (${entryId}, ${n}, ${data}, ${bytes})`;
  }
}

/** For a query on journal_entries e. */
export const PHOTO_COUNT = sql`((SELECT count(*) FROM journal_photos p WHERE p.entry_id = e.id) + (SELECT count(*) FROM journal_more_photos p WHERE p.entry_id = e.id))::int AS photos`;
