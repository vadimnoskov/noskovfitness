/**
 * Photos people post (pod chat) go where the demo clips are: Cloudflare R2 (decision 0024), served from
 * MEDIA_BASE_URL. Uses the same Replit Secrets as the clip script (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY, R2_BUCKET). For local development, MEDIA_LOCAL_DIR writes the file to a folder instead.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { S3Client, PutObjectCommand, DeleteObjectsCommand } from '@aws-sdk/client-s3';

const env = process.env;
const r2 = () => (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET ? env.R2_BUCKET : null);
let client: S3Client | null = null;

/** Photo posts work when there's somewhere to keep the file and a public URL to show it from. */
export const photosEnabled = () => !!env.MEDIA_BASE_URL && (!!r2() || !!env.MEDIA_LOCAL_DIR);

export const mediaUrl = (key: string | null | undefined) => (key && env.MEDIA_BASE_URL ? `${env.MEDIA_BASE_URL.replace(/\/$/, '')}/${key}` : null);

const s3 = () => (client ??= new S3Client({ region: 'auto', endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY! } }));

/** Stores a JPEG under `key` (e.g. pods/<uuid>.jpg), without the location and camera details a phone writes into it. */
export async function putJpeg(key: string, bytes: Buffer): Promise<void> {
  const bucket = r2(), photo = plainJpeg(bytes);
  if (bucket) {
    await s3().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: photo, ContentType: 'image/jpeg', CacheControl: 'public, max-age=31536000, immutable' }));
    return;
  }
  if (env.MEDIA_LOCAL_DIR) {
    const file = path.join(env.MEDIA_LOCAL_DIR, key);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, photo);
    return;
  }
  throw new Error('No media storage configured.');
}

/** Removes stored files (a deleted account's photos). Never removes demo clips: only avatars/, pods/ and challenges/ keys. */
export async function removeMedia(keys: string[]): Promise<void> {
  const mine = keys.filter((k) => /^(avatars|pods|challenges)\/[\w.-]+$/.test(k));
  if (!mine.length) return;
  const bucket = r2();
  if (bucket) {
    for (let i = 0; i < mine.length; i += 1000) {
      await s3().send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: mine.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true } }));
    }
    return;
  }
  if (env.MEDIA_LOCAL_DIR) for (const k of mine) rmSync(path.join(env.MEDIA_LOCAL_DIR, k), { force: true });
}

/** A real JPEG (starts FF D8 FF), up to 3 MB. */
export function jpegFrom(base64: string): Buffer | null {
  const b = Buffer.from(base64.replace(/^data:image\/jpeg;base64,/, ''), 'base64');
  return b.length > 100 && b.length <= 3 * 1024 * 1024 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null;
}

/** Without the location, camera and time details phones write into a photo: drops the APP1–15 and comment parts of a JPEG. */
export function plainJpeg(b: Buffer): Buffer {
  const keep: Buffer[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1]!, len = b.readUInt16BE(i + 2);
    if (m === 0xda) break;
    if (!((m >= 0xe1 && m <= 0xef) || m === 0xfe)) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  keep.push(b.subarray(Math.min(i, b.length)));
  return Buffer.concat(keep);
}
