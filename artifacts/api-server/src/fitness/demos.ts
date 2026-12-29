/**
 * Olga's demo clips, managed from the coach console (decision 0028).
 *
 * The live list is the demo_clips table, seeded from the built-in list at startup. Phones get clips through demosOf
 * (app-view.ts), which reads an in-memory copy refreshed every minute and after each change.
 *
 * Adding or replacing a clip: the browser uploads the original straight to R2 (uploads/<id>) with a short-lived signed
 * link, because the published app takes requests of about 32 MB at most. The server then fetches it, shrinks it with
 * the bundled ffmpeg exactly like scripts/src/demo-clips.ts (MP4 960 px, still 640 px), puts both under demos/, and
 * deletes the original.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWriteStream, chmodSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DEMO_CLIPS, demoIndex, demoFor, demoFile, clipKeys, keyOf, nameOf, refOfKey, FAMILY_BY_ID, type DemoClip, type DemoIndex, type MovementRef } from '@workspace/fitness-core';
import { sql } from '@workspace/fitness-db';
import { InputError } from './logging';

const run = promisify(execFile);

// ---- the live list -------------------------------------------------------------------------------------------------

let index: DemoIndex = demoIndex(DEMO_CLIPS);
let loadedAt = 0;

/** Built-in clips that aren't in the table yet go in (a re-link or hide the coach made is never undone). */
export async function seedDemoClips(): Promise<number> {
  let added = 0;
  for (const c of DEMO_CLIPS) {
    const r = await sql`INSERT INTO demo_clips (slug, title, movement_key, file, built_in) VALUES (${c.slug}, ${c.title}, ${c.key}, ${demoFile(c)}, true)
      ON CONFLICT (slug) DO NOTHING RETURNING slug`;
    added += r.length;
  }
  await reloadDemos();
  return added;
}

type Row = { slug: string; title: string; movement_key: string | null; also_keys: string[] | null; file: string; hidden: boolean; built_in: boolean; updated_at: Date };
const allRows = async () => (await sql`SELECT * FROM demo_clips ORDER BY lower(title)`) as unknown as Row[];

export async function reloadDemos() {
  movementCache = null; // names may have changed
  const rows = await allRows();
  index = demoIndex(rows.filter((r) => !r.hidden).map((r) => ({ slug: r.slug, title: r.title, key: r.movement_key, also: r.also_keys, file: r.file })));
  loadedAt = Date.now();
}
/** The clip phones show for a movement; refreshes the copy in the background once a minute (several servers may run). */
export function liveDemoFor(ref: MovementRef): DemoClip | undefined {
  if (Date.now() - loadedAt > 60_000) { loadedAt = Date.now(); reloadDemos().catch(() => { loadedAt = 0; }); }
  return demoFor(ref, index);
}

export const mediaBase = () => process.env.MEDIA_BASE_URL?.replace(/\/+$/, '') || null;

// ---- R2 and ffmpeg -------------------------------------------------------------------------------------------------

const R2_ENV = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'] as const;
export const uploadsReady = () => R2_ENV.every((k) => !!process.env[k]) && !!mediaBase();
let client: S3Client | null = null;
function s3() {
  if (!uploadsReady()) throw new InputError('Clip uploads are not set up: the R2 secrets and MEDIA_BASE_URL are missing.');
  client ??= new S3Client({
    // R2_ENDPOINT: only for testing against a local S3 server.
    region: 'auto', endpoint: process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, forcePathStyle: !!process.env.R2_ENDPOINT,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  });
  return client;
}
const bucket = () => process.env.R2_BUCKET!;

/** The ffmpeg that ships with the app (works on the published site too); FFMPEG_PATH overrides it. */
function ffmpeg(): string {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const path = (createRequire(import.meta.url)('@ffmpeg-installer/ffmpeg') as { path: string }).path;
  try { if (!(statSync(path).mode & 0o100)) chmodSync(path, 0o755); } catch { /* read-only: try as is */ }
  return path;
}

/** Same settings as the first 92 clips: H.264, longest side 960 px, 30 fps, no sound, plays while downloading; still 1 s in. */
export async function convertClip(src: string, mp4: string, jpg: string) {
  const bin = ffmpeg();
  const fit = "scale='if(gt(iw,ih),min(960,iw),-2)':'if(gt(iw,ih),-2,min(960,ih))'";
  await run(bin, ['-y', '-loglevel', 'error', '-i', src, '-vf', `${fit},fps=30`, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '27',
    '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { timeout: 240_000, maxBuffer: 4 << 20 });
  await run(bin, ['-y', '-loglevel', 'error', '-ss', '1', '-i', src, '-frames:v', '1', '-vf', "scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,640)'", '-q:v', '4', jpg],
    { timeout: 60_000, maxBuffer: 4 << 20 });
}

const UPLOAD_ID = /^[0-9a-f-]{36}$/;
/** A link the browser PUTs the original video to (15 minutes). */
export async function uploadLink(contentType: string): Promise<{ uploadId: string; url: string }> {
  const uploadId = randomUUID();
  const url = await getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: `uploads/${uploadId}`, ContentType: contentType || 'application/octet-stream' }), { expiresIn: 900 });
  return { uploadId, url };
}

/** Fetch the uploaded original, shrink it, put demos/<file>.mp4 and .jpg, delete the original. */
async function processUpload(uploadId: string, file: string) {
  if (!UPLOAD_ID.test(uploadId)) throw new InputError('Unknown upload.');
  const dir = await mkdtemp(join(tmpdir(), 'clip-'));
  try {
    const src = join(dir, 'src'), mp4 = join(dir, 'out.mp4'), jpg = join(dir, 'out.jpg');
    const got = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: `uploads/${uploadId}` })).catch(() => null);
    if (!got?.Body) throw new InputError("The video didn't reach storage. Try the upload again.");
    await pipeline(got.Body as Readable, createWriteStream(src));
    try { await convertClip(src, mp4, jpg); } catch { throw new InputError("That file couldn't be read as a video."); }
    const put = async (key: string, path: string, type: string) =>
      s3().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: await readFile(path), ContentType: type, CacheControl: 'public, max-age=31536000' }));
    await put(`${file}.mp4`, mp4, 'video/mp4');
    await put(`${file}.jpg`, jpg, 'image/jpeg');
    await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: `uploads/${uploadId}` })).catch(() => undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// ---- the console screen --------------------------------------------------------------------------------------------

const CAMERA_SHY = new Set(['run', 'row', 'bike', 'ski', 'swim']);
let movementCache: { at: number; list: { key: string; name: string }[] } | null = null;

/** Every catalog movement plus every variant used in the workout library, for the "which movement does this clip show" picker. */
async function libraryMovements() {
  if (movementCache && Date.now() - movementCache.at < 10 * 60_000) return movementCache.list;
  const rows = await sql`SELECT DISTINCT m->'movement' AS ref FROM workouts w, jsonb_array_elements(w.movements) m WHERE m ? 'movement'`;
  const seen = new Map<string, string>();
  // Every catalog movement in its plain form, so a new one can be linked before any workout uses it.
  for (const id of Object.keys(FAMILY_BY_ID)) { const ref: MovementRef = { family: id }; seen.set(keyOf(ref), nameOf(ref)); }
  for (const r of rows) {
    const ref = r.ref as MovementRef | null;
    if (!ref?.family || !FAMILY_BY_ID[ref.family]) continue;
    const key = keyOf(ref);
    if (!seen.has(key)) seen.set(key, nameOf(ref));
  }
  const list = [...seen].map(([key, name]) => ({ key, name })).sort((a, b) => a.name.localeCompare(b.name));
  movementCache = { at: Date.now(), list };
  return list;
}

const keyName = (key: string) => { try { return nameOf(refOfKey(key)); } catch { return key; } };

export async function coachDemos(today: string) {
  const rows = await allRows();
  const base = mediaBase();
  const live = demoIndex(rows.filter((r) => !r.hidden).map((r) => ({ slug: r.slug, title: r.title, key: r.movement_key, also: r.also_keys, file: r.file })));
  // Movements in the next two weeks' plans (every program) that no clip shows.
  const planned = await sql`
    SELECT d.date::text AS date, w.movements FROM program_days d JOIN workouts w ON w.id IN (d.main_workout_id, d.practice_workout_id)
    WHERE d.date BETWEEN ${today} AND (${today}::date + 13) AND d.status IN ('proposed','approved') ORDER BY d.date`;
  const gaps = new Map<string, { key: string; name: string; dates: string[] }>();
  for (const p of planned) {
    for (const m of (p.movements as { movement?: MovementRef }[]) ?? []) {
      const ref = m.movement;
      if (!ref?.family || CAMERA_SHY.has(ref.family) || demoFor(ref, live)) continue;
      const key = keyOf(ref);
      const g = gaps.get(key) ?? { key, name: nameOf(ref), dates: [] };
      if (!g.dates.includes(p.date as string)) g.dates.push(p.date as string);
      gaps.set(key, g);
    }
  }
  return {
    uploadsReady: uploadsReady(),
    clips: rows.map((r) => ({
      slug: r.slug, title: r.title, key: r.movement_key, keyName: r.movement_key ? keyName(r.movement_key) : null, shows: clipKeys({ key: r.movement_key, also: r.also_keys }).map((key) => ({ key, name: keyName(key) })), hidden: r.hidden, builtIn: r.built_in,
      updatedAt: r.updated_at.toISOString(), video: base ? `${base}/${r.file}.mp4` : null, poster: base ? `${base}/${r.file}.jpg` : null,
    })),
    gaps: [...gaps.values()].sort((a, b) => a.dates[0]!.localeCompare(b.dates[0]!)),
    movements: await libraryMovements(),
  };
}

const slugify = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'clip';

export type DemoAction =
  | { action: 'add'; title: string; key?: string | null; keys?: string[]; uploadId: string }
  | { action: 'replace'; slug: string; uploadId: string }
  | { action: 'update'; slug: string; title?: string; key?: string | null; keys?: string[] }
  | { action: 'link' | 'unlink'; slug: string; key: string }
  | { action: 'hide' | 'show'; slug: string };

export async function coachDemoAction(a: DemoAction): Promise<{ ok: true; slug: string }> {
  const key = 'key' in a ? (a.key?.trim() || null) : undefined;
  const keys = 'keys' in a && a.keys ? [...new Set(a.keys.map((k) => k.trim()).filter(Boolean))] : key === undefined ? undefined : key ? [key] : [];
  for (const k of keys ?? []) if (!FAMILY_BY_ID[refOfKey(k).family]) throw new InputError('Unknown movement.');
  /** The movements a clip shows, first one first. One clip per movement: they come off the clips that showed them before. */
  const show = (slug: string, list: string[]) => sql.begin(async (tx) => {
    for (const o of await tx`SELECT slug, movement_key, also_keys FROM demo_clips WHERE slug <> ${slug} AND (movement_key = ANY(${list}) OR also_keys && ${list}::text[]) FOR UPDATE`) {
      const [first, ...rest] = clipKeys({ key: o.movement_key as string | null, also: o.also_keys as string[] | null }).filter((k) => !list.includes(k));
      await tx`UPDATE demo_clips SET movement_key = ${first ?? null}, also_keys = ${rest.length ? rest : null}, updated_at = now() WHERE slug = ${o.slug}`;
    }
    const [first, ...rest] = list;
    await tx`UPDATE demo_clips SET movement_key = ${first ?? null}, also_keys = ${rest.length ? rest : null}, updated_at = now() WHERE slug = ${slug}`;
  });
  if (a.action === 'add') {
    const title = a.title.trim();
    if (!title) throw new InputError('Give the clip a name.');
    let slug = slugify(title);
    for (let n = 2; (await sql`SELECT 1 FROM demo_clips WHERE slug = ${slug}`).length; n++) slug = `${slugify(title)}-${n}`;
    await processUpload(a.uploadId, `demos/${slug}`);
    await sql`INSERT INTO demo_clips (slug, title, movement_key, file) VALUES (${slug}, ${title}, ${null}, ${`demos/${slug}`})`;
    await show(slug, keys ?? []);
    await reloadDemos();
    return { ok: true, slug };
  }
  const [row] = await sql`SELECT slug, movement_key, also_keys FROM demo_clips WHERE slug = ${a.slug}`;
  if (!row) throw new InputError('Unknown clip.');
  if (a.action === 'replace') {
    // A new name for the new take: phones and browsers keep files for a year, so the old name would show the old take.
    const file = `demos/${a.slug}-${Date.now().toString(36)}`;
    await processUpload(a.uploadId, file);
    await sql`UPDATE demo_clips SET file = ${file}, updated_at = now() WHERE slug = ${a.slug}`;
  } else if (a.action === 'update') {
    if (a.title !== undefined && !a.title.trim()) throw new InputError('Give the clip a name.');
    if (a.title !== undefined) await sql`UPDATE demo_clips SET title = ${a.title.trim()}, updated_at = now() WHERE slug = ${a.slug}`;
    if (keys) await show(a.slug, keys);
  } else if (a.action === 'link' || a.action === 'unlink') {
    if (!key) throw new InputError('Choose the movement.');
    const now = clipKeys({ key: row.movement_key as string | null, also: row.also_keys as string[] | null }).filter((k) => k !== key);
    await show(a.slug, a.action === 'link' ? [...now, key] : now);
  } else {
    await sql`UPDATE demo_clips SET hidden = ${a.action === 'hide'}, updated_at = now() WHERE slug = ${a.slug}`;
  }
  await reloadDemos();
  return { ok: true, slug: a.slug };
}
