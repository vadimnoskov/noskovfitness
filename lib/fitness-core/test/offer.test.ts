import { describe, expect, it } from 'vitest';
import { cleanPhone, lastFreeDay, nyDate, nyHour, offerReminderDue, showPhone, toRussian } from '../src';

describe('no-card group link', () => {
  it('reads phone numbers the way people type them', () => {
    for (const p of ['561-555-0123', '(561) 555-0123', '5615550123', '1 561 555 0123', '+1 (561) 555-0123']) expect(cleanPhone(p)).toBe('+15615550123');
    expect(cleanPhone('+7 916 123-45-67')).toBe('+79161234567');
    for (const p of ['', '555-0123', '0000000000', 'call me', '79161234567', '+1 561', '561-555-0123 ext 4', '561+5550123']) expect(cleanPhone(p)).toBeNull();
    expect(showPhone('+15615550123')).toBe('(561) 555-0123');
    expect(showPhone('+79161234567')).toBe('+79161234567');
  });

  it('uses New York days: 11:30 PM on January 3 is still January 3', () => {
    expect(nyDate(new Date('2027-01-04T04:30:00Z'))).toBe('2027-01-03');
    expect(nyDate(new Date('2027-01-04T05:00:00Z'))).toBe('2027-01-04');
    expect(nyHour(new Date('2027-01-04T05:00:00Z'))).toBe(0);
  });

  it('reminds on January 17, 24 and 29, never twice at once, never after January 31', () => {
    const due = (today: string, joined = '2026-12-22') => offerReminderDue('2027-02-01', today, joined);
    expect([due('2027-01-16'), due('2027-01-17'), due('2027-01-23'), due('2027-01-24'), due('2027-01-29'), due('2027-01-31'), due('2027-02-01')]).toEqual([null, 1, 1, 2, 3, 3, null]);
    expect(due('2027-01-24', '2027-01-24')).toBeNull();
    expect(due('2027-01-25', '2027-01-20')).toBe(2);
    expect(lastFreeDay('2027-02-01')).toBe('2027-01-31');
  });

  it('says it in Russian', () => {
    expect(toRussian('Free until January 31')).toBe('Бесплатно до 31 января');
    expect(toRussian('No card needed. To keep training from February 1, add a card any time: $19 a month.'))
      .toBe('Карта не нужна. Чтобы продолжить с 1 февраля, добавь карту в любой момент: $19 в месяц.');
  });
});
