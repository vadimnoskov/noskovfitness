/**
 * Stores how the app is used (decision 0074). Open to people who haven't signed in, so the join page counts too; the
 * same browser's earlier visits get their person when they sign in. No address (IP) is stored.
 */
import { sql } from '@workspace/fitness-db';
import { cleanActivity } from '@workspace/fitness-core';
import type { ActivityInput } from '@workspace/api-zod';
import type { User } from './accounts';
import { logger } from '../lib/logger';

const HOUR = 3600000;
/** Events in the last hour, per browser and for everyone signed out together: a runaway page or a prank can't fill the database. */
const PER_VISITOR = 2000, ALL_SIGNED_OUT = 20000;
const counts = new Map<string, { n: number; until: number }>();
export function overLimit(visitor: string, signedIn: boolean, n: number, now = Date.now()): boolean {
  if (counts.size > 2000) for (const [k, v] of counts) if (v.until < now) counts.delete(k);
  let over = false;
  for (const [key, max] of [[`v:${visitor}`, PER_VISITOR], ...(signedIn ? [] : [['out', ALL_SIGNED_OUT]])] as [string, number][]) {
    const c = counts.get(key), next = { n: (c && c.until > now ? c.n : 0) + n, until: c && c.until > now ? c.until : now + HOUR };
    counts.set(key, next);
    if (next.n > max) over = true;
  }
  return over;
}

export async function save(user: User | undefined, b: ActivityInput): Promise<void> {
  // Children who train through a parent are not recorded, nor is what their browser sent before they signed in.
  if (user && await isMinor(user.id)) { await sql`DELETE FROM app_visits WHERE visitor_id = ${b.visitor} AND athlete_id IS NULL`; return; }
  const now = new Date();
  const events = b.events.map((e) => cleanActivity(e, now)).filter((e) => e !== null);
  if (!events.length) return;
  const who = user?.id ?? null;
  const started = new Date(Math.min(...events.map((e) => e.at.getTime())));
  await sql.begin(async (tx) => {
    const [visit] = await tx`INSERT INTO app_visits (id, visitor_id, athlete_id, started_at, platform, from_icon, device, browser, language, utc_offset, invite)
      VALUES (${b.visit}, ${b.visitor}, ${who}, ${started}, ${b.platform}, ${!!b.fromIcon}, ${b.device ?? null}, ${b.browser ?? null}, ${b.language ?? null}, ${b.utcOffset ?? null}, ${b.invite?.trim().toUpperCase() || null})
      ON CONFLICT (id) DO UPDATE SET athlete_id = coalesce(app_visits.athlete_id, EXCLUDED.athlete_id), language = EXCLUDED.language, invite = coalesce(app_visits.invite, EXCLUDED.invite)
      WHERE app_visits.visitor_id = EXCLUDED.visitor_id RETURNING athlete_id`;
    // Someone else's visit, by id or by person: nothing is added to it.
    if (!visit || (who && visit.athlete_id !== who)) return;
    if (who) await tx`UPDATE app_visits SET athlete_id = ${who} WHERE visitor_id = ${b.visitor} AND athlete_id IS NULL`;
    await tx`INSERT INTO app_events ${tx(events.map((e) => ({ id: e.id, visit_id: b.visit, at: e.at, name: e.name, screen: e.screen, ms: e.ms, detail: tx.json(e.detail) })))} ON CONFLICT (id) DO NOTHING`;
  });
}

/**
 * Has this person opened the app, signed in, from the icon on their phone (or as the store app)? Children's visits aren't
 * recorded, so for them the answer is yes: nobody is asked forever for something we can't see.
 */
export async function iconOpened(id: string): Promise<boolean> {
  const [r] = await sql`SELECT EXISTS (SELECT 1 FROM app_visits WHERE athlete_id = ${id} AND (from_icon OR platform <> 'web')) AS yes`;
  return !!r?.yes || isMinor(id);
}

async function isMinor(id: string): Promise<boolean> {
  const [r] = await sql`SELECT coalesce(birth_date > current_date - interval '18 years', birth_year > extract(year FROM current_date) - 18, false) AS minor FROM athletes WHERE id = ${id}`;
  return !!r?.minor;
}

/** Details are kept a year; visits of people who never signed in, 90 days. */
export async function tidy(): Promise<void> {
  try { await sql`DELETE FROM app_visits WHERE started_at < now() - interval '365 days' OR (athlete_id IS NULL AND started_at < now() - interval '90 days')`; }
  catch (err) { logger.warn({ err: String(err) }, 'old app activity not removed; will try again'); }
}
