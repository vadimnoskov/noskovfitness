/**
 * Where this month's AI spending is heading (decision 0063), so a coach can raise a limit before anyone's assistant
 * stops answering. The pace is the last seven days (or as many as there are), so a busy new week counts at once,
 * and the first days of a month borrow the end of the last one. Months are counted in UTC, like the limits themselves.
 */
const DAY = 86400000;
/** From this share of the limit on, it is time to look. */
export const SPENDING_NEAR = 0.8;
/** So many days ahead a coach hears that the limit is coming. */
export const SPENDING_AHEAD_DAYS = 7;

export type SpendingLevel = 'ok' | 'soon' | 'near' | 'reached';
export interface Spending {
  /** Dollars a day at this pace. */
  perDay: number;
  /** At this pace, the whole month. */
  monthEnd: number;
  /** When the limit would be reached, if that is still this month. */
  reachedAt: Date | null;
  level: SpendingLevel;
  /** A limit with room for the rest of the month, in steps of $25; null while the limit now is enough. */
  suggested: number | null;
}

export function spendingAhead(i: { spent: number; limit: number; lastWeek: number; firstAt: Date | null; now: Date }): Spending {
  const { spent, limit, now } = i;
  // At least one whole day, so the first busy hour doesn't look like a month of them.
  const days = i.firstAt ? Math.min(7, Math.max(1, (now.getTime() - i.firstAt.getTime()) / DAY)) : 7, perDay = i.lastWeek / days;
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)), left = (end.getTime() - now.getTime()) / DAY;
  const monthEnd = spent + perDay * left, room = limit - spent, until = perDay > 0 ? Math.max(0, room) / perDay : Infinity;
  const level = room <= 0 ? 'reached' : spent >= limit * SPENDING_NEAR ? 'near' : until < left && until <= SPENDING_AHEAD_DAYS ? 'soon' : 'ok';
  return {
    perDay, monthEnd, reachedAt: room > 0 && until < left ? new Date(now.getTime() + until * DAY) : null, level,
    suggested: level !== 'reached' && monthEnd <= limit ? null : Math.max(Math.ceil((monthEnd * 1.25) / 25), Math.floor(limit / 25) + 1) * 25,
  };
}
