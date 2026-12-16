/**
 * Delete my account (decision 0036; Apple App Review 5.1.1(v): an app with sign-up must offer deletion inside the app).
 * The person removes themselves from Profile: their Stripe subscription is cancelled at once, their photos are removed
 * from storage, and their athlete row goes, which cascades to results, check-ins, pod posts and comments, coach
 * messages, sessions, intake answers and memberships. Coaches can't delete themselves here (it would orphan programs).
 */
import { sql } from '@workspace/fitness-db';
import { InputError } from './logging';
import { cancelNow } from './billing';
import { removeMedia } from './media';
import { logger } from '../lib/logger';
import type { User } from './accounts';

export async function deleteMyAccount(user: User, confirm: string): Promise<{ ok: true }> {
  if (confirm.trim().toUpperCase() !== 'DELETE') throw new InputError('Type DELETE to confirm.');
  if (user.isCoach) throw new InputError("A coach account can't be deleted from the app. Ask the other coach to remove it in the console.", 403);
  const [a] = await sql`SELECT photo, email FROM athletes WHERE id = ${user.id}`;
  if (!a) throw new InputError('Account not found.', 404);
  // Billing first: if Stripe can't be reached, nothing is deleted and they can try again.
  await cancelNow(user.id);
  const posts = await sql`SELECT photo FROM pod_posts WHERE athlete_id = ${user.id} AND photo IS NOT NULL`;
  const keys = [a.photo as string | null, ...posts.map((p) => p.photo as string)].filter((k): k is string => !!k);
  await sql.begin(async (tx) => {
    // Results they entered for someone else stay with that person; only the "entered by" link goes.
    await tx`UPDATE results SET entered_by = NULL WHERE entered_by = ${user.id} AND athlete_id <> ${user.id}`;
    if (a.email) await tx`DELETE FROM login_codes WHERE email = ${a.email as string}`;
    await tx`DELETE FROM athletes WHERE id = ${user.id}`;
  });
  try { await removeMedia(keys); } catch (err) { logger.warn({ err: (err as Error).message, n: keys.length }, 'deleted account: photos not removed'); }
  logger.info('account deleted by its owner');
  return { ok: true };
}
