/**
 * Olga's demo clips: Drive -> small MP4 + still -> Cloudflare R2.
 *
 *   pnpm --filter @workspace/scripts run demo-clips            # all clips, skips ones already uploaded
 *   pnpm --filter @workspace/scripts run demo-clips -- --only db-rdl,burpee
 *   pnpm --filter @workspace/scripts run demo-clips -- --local /tmp/demos   # convert only, no upload (needs the originals in that folder as <slug>.src)
 *
 * Needs ffmpeg on the PATH, the Drive folder shared "Anyone with the link", and these secrets:
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (and MEDIA_BASE_URL for the API, not used here).
 *
 * Each clip becomes demos/<slug>.mp4 (H.264, longest side 960 px, 30 fps, no sound, starts playing before it finishes
 * downloading) and demos/<slug>.jpg (a still 1 s in, 640 px). Then demos/index.json lists what was uploaded.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { DEMO_CLIPS, type DemoClip } from '@workspace/fitness-core';

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const only = flag('--only')?.split(',').map((s) => s.trim());
const local = flag('--local');
const force = args.includes('--force');
const work = local ?? join(tmpdir(), 'demo-clips');
mkdirSync(work, { recursive: true });

const env = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`Missing secret ${k}`); return v; };
const s3 = local ? null : new S3Client({
  region: 'auto',
  endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY') },
});
const bucket = local ? '' : env('R2_BUCKET');

async function exists(key: string) {
  try { await s3!.send(new HeadObjectCommand({ Bucket: bucket, Key: key })); return true; } catch { return false; }
}
async function put(key: string, file: string, type: string) {
  await s3!.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: readFileSync(file), ContentType: type, CacheControl: 'public, max-age=31536000' }));
}

async function download(c: DemoClip, to: string) {
  const res = await fetch(`https://drive.usercontent.google.com/download?id=${c.drive}&export=download&confirm=t`);
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || type.includes('text/html')) throw new Error(`Drive download failed (${res.status} ${type}). Is the folder shared "Anyone with the link"?`);
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
}

function convert(src: string, mp4: string, jpg: string) {
  const fit = "scale='if(gt(iw,ih),min(960,iw),-2)':'if(gt(iw,ih),-2,min(960,ih))'";
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', `${fit},fps=30`, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27',
    '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1', '-i', src, '-frames:v', '1', '-vf', "scale='if(gt(iw,ih),640,-2)':'if(gt(iw,ih),-2,640)'", '-q:v', '4', jpg]);
}

const clips = DEMO_CLIPS.filter((c) => !only || only.includes(c.slug));
const done: { slug: string; title: string; key: string | null; kb: number }[] = [];
const failed: string[] = [];
for (const [i, c] of clips.entries()) {
  const tag = `[${i + 1}/${clips.length}] ${c.slug}`;
  try {
    if (s3 && !force && await exists(`demos/${c.slug}.mp4`) && await exists(`demos/${c.slug}.jpg`)) { console.log(`${tag}: already uploaded`); done.push({ slug: c.slug, title: c.title, key: c.key, kb: 0 }); continue; }
    const src = join(work, `${c.slug}.src`), mp4 = join(work, `${c.slug}.mp4`), jpg = join(work, `${c.slug}.jpg`);
    if (!existsSync(src)) await download(c, src);
    convert(src, mp4, jpg);
    const kb = Math.round(statSync(mp4).size / 1024);
    const mb = Math.round(statSync(src).size / 1048576);
    if (s3) {
      await put(`demos/${c.slug}.mp4`, mp4, 'video/mp4'); await put(`demos/${c.slug}.jpg`, jpg, 'image/jpeg');
      // Keep disk use to one clip at a time (the originals are 1.6 GB together).
      for (const f of [src, mp4, jpg]) rmSync(f, { force: true });
    }
    console.log(`${tag}: ${mb} MB -> ${kb} KB${s3 ? ', uploaded' : ''}`);
    done.push({ slug: c.slug, title: c.title, key: c.key, kb });
  } catch (e) {
    console.error(`${tag}: FAILED ${(e as Error).message}`);
    failed.push(c.slug);
  }
}
if (s3 && !only) {
  const index = join(work, 'index.json');
  writeFileSync(index, JSON.stringify(done, null, 1));
  await put('demos/index.json', index, 'application/json');
}
console.log(`\n${done.length} done, ${failed.length} failed${failed.length ? `: ${failed.join(', ')}` : ''}`);
if (failed.length) process.exitCode = 1;
