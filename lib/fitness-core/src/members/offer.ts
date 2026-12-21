/**
 * The no-card group link (decision 0048): phone numbers as people type them, New York dates, and when the reminders to
 * add a card go out. Pure helpers; the API reads and writes the database.
 */

/** A date in New York (YYYY-MM-DD): the group's day, whatever the server's clock says. */
export const nyDate = (d: Date = new Date()): string => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
/** The hour in New York, 0 to 23. */
export const nyHour = (d: Date = new Date()): number => Number(d.toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }));

/**
 * A phone number as we keep it: "+" and digits. Ten digits (or 1 and ten) are a US number; anything else needs the
 * country code with a "+". Null when it can't be a phone number.
 */
export function cleanPhone(raw: string): string | null {
  const text = raw.trim();
  if (/[^\d\s().+\-–]/.test(text) || text.lastIndexOf('+') > 0) return null;
  const digits = text.replace(/\D/g, '');
  const us = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits.length === 10 && !text.startsWith('+') ? digits : null;
  if (us) return /^[2-9]\d\d[2-9]\d{6}$/.test(us) ? `+1${us}` : null;
  return text.startsWith('+') && !digits.startsWith('1') && /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}
/** (561) 555-0123 for US numbers; others as kept. */
export const showPhone = (phone: string): string => phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');

/** Days before billing starts that each reminder goes out: for February 1, that is January 17, 24 and 29. */
export const OFFER_REMINDER_DAYS = [15, 8, 3] as const;
const minusDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

/**
 * Which reminder (1 to 3) someone should have had last by `today`, or null. Only the latest one counts, so a missed day
 * never sends two at once; none on the day they joined; none from the day the free period is over.
 */
export function offerReminderDue(billingStarts: string, today: string, joined: string): number | null {
  if (today >= billingStarts) return null;
  let due: number | null = null;
  OFFER_REMINDER_DAYS.forEach((days, i) => {
    const on = minusDays(billingStarts, days);
    if (on <= today && on > joined) due = i + 1;
  });
  return due;
}
/** The last free day: the day before billing starts. */
export const lastFreeDay = (billingStarts: string): string => minusDays(billingStarts, 1);
