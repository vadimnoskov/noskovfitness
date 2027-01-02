/**
 * Amazon tells us when an address doesn't exist or someone pressed "spam" (decision 0082). Both end our emails to that
 * address for good; Amazon stops senders who keep writing to them. The notices are signed, and only those from our own
 * topic (Replit Secret MARKETING_NOTICES_TOPIC, its ARN) count.
 */
import { createVerify } from 'node:crypto';
import { sql } from '@workspace/fitness-db';
import { InputError } from './logging';
import { logger } from '../lib/logger';

type Notice = Record<string, string | undefined>;
const AWS = /^https:\/\/sns\.[a-z0-9-]+\.amazonaws\.com\//;
const certs = new Map<string, string>();
async function certificate(url: string): Promise<string> {
  if (!AWS.test(url) || !/\.pem$/.test(new URL(url).pathname)) throw new InputError('Not from Amazon.', 403);
  if (!certs.has(url)) { const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(`Amazon certificate: ${r.status}`); certs.set(url, await r.text()); }
  return certs.get(url)!;
}
export function signedText(n: Notice): string {
  const keys = n.Type === 'Notification' ? ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type'] : ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'];
  return keys.filter((k) => n[k] !== undefined).map((k) => `${k}\n${n[k]}\n`).join('');
}
export const signedBy = (n: Notice, key: string) => createVerify(n.SignatureVersion === '2' ? 'RSA-SHA256' : 'RSA-SHA1').update(signedText(n)).verify(key, n.Signature ?? '', 'base64');

export async function notice(body: string, getKey = certificate): Promise<void> {
  const topic = process.env.MARKETING_NOTICES_TOPIC;
  let n: Notice;
  try { n = JSON.parse(body); } catch { throw new InputError('Not readable.'); }
  if (!topic || !n || n.TopicArn !== topic || !n.SigningCertURL || !signedBy(n, await getKey(n.SigningCertURL))) throw new InputError('Not from our topic.', 403);
  if (n.Type === 'SubscriptionConfirmation') {
    if (AWS.test(n.SubscribeURL ?? '')) await fetch(n.SubscribeURL!, { signal: AbortSignal.timeout(10000) });
    logger.info('Amazon email notices are connected');
    return;
  }
  if (n.Type !== 'Notification') return;
  let m: any;
  // Amazon's first message on a new topic is a sentence, not JSON.
  try { m = JSON.parse(n.Message ?? ''); } catch { return; }
  const kind = m.notificationType ?? m.eventType;
  const bad: { emailAddress?: string }[] = kind === 'Bounce' && m.bounce?.bounceType === 'Permanent' ? m.bounce.bouncedRecipients : kind === 'Complaint' ? m.complaint?.complainedRecipients ?? [] : [];
  const reason = kind === 'Bounce' ? 'bounced' : 'complained';
  for (const { emailAddress } of bad ?? []) {
    const address = emailAddress?.replace(/^.*<([^>]+)>.*$/, '$1').trim().toLowerCase();
    if (!address) continue;
    await sql`INSERT INTO email_stops (address, reason) VALUES (${address}, ${reason}) ON CONFLICT (address) DO UPDATE SET reason = EXCLUDED.reason`;
    if (kind === 'Bounce') await sql`UPDATE email_sends SET status = 'failed', tries = 3, problem = 'This address does not exist.' WHERE id = (SELECT id FROM email_sends WHERE lower(address) = ${address} AND at > now() - interval '7 days' ORDER BY at DESC LIMIT 1)`;
  }
  if (bad?.length) logger.info({ n: bad.length, reason }, 'addresses stopped after a notice from Amazon');
}
