/** Who gets into the app and who seems stuck (decision 0075), from recorded visits. Pure, so the rules are tested. */
export interface GettingIn { joinedAt: Date; lastOpened: Date | null; /** Failed tries since they last got in. */ failed: number; signedInAgain: number; workouts: number }
export type Stuck = { kind: 'trouble' | 'gone' | 'quiet'; text: string };

const DAY = 86400000;
/** Tries that went wrong, or sign-ins again, in two weeks. The Home Screen icon asks for one sign-in of its own, so two is normal. */
export const TROUBLE = 3;
/** Days without opening the app: after signing up without a workout yet, and later on. */
export const GONE_DAYS = 3, QUIET_DAYS_OPEN = 5;

/**
 * Why someone may need a hand, or null. `since` is when recording began: before that nobody's visits were seen, so an
 * absence counts from then.
 */
export function gettingIn(p: GettingIn, since: Date | null, now: Date): Stuck | null {
  if (p.failed >= TROUBLE) return { kind: 'trouble', text: `${p.failed} failed tries to sign in` };
  if (p.signedInAgain >= TROUBLE) return { kind: 'trouble', text: `Had to sign in again ${p.signedInAgain} times` };
  if (!since) return null;
  const from = p.lastOpened ?? new Date(Math.max(p.joinedAt.getTime(), since.getTime()));
  const days = Math.floor((now.getTime() - from.getTime()) / DAY);
  if (!p.workouts && days >= GONE_DAYS) return { kind: 'gone', text: `Signed up, no workout, not opened for ${days} days` };
  if (days >= QUIET_DAYS_OPEN) return { kind: 'quiet', text: `Not opened for ${days} days` };
  return null;
}
const ORDER = { trouble: 0, gone: 1, quiet: 2 };
export const stuckOrder = (s: Stuck | null) => (s ? ORDER[s.kind] : 3);
