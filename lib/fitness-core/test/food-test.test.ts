import { describe, expect, it } from 'vitest';
import { FIRST_IDEAS, bandFor, bmi, isLow, mayLose, replyProblem, shownName, toKg, weekDue, weightNow } from '../src';

describe('Food assistant for the WhatsApp group (decision 0057)', () => {
  it('offers "Lose body fat slowly" from BMI 17.5 on, and below 19 as eating about even', () => {
    expect(bmi(60, 165)).toBeCloseTo(22.04, 2);
    expect(mayLose(17.6 * 1.65 ** 2, 165)).toBe(true);
    expect(mayLose(17.4 * 1.65 ** 2, 165)).toBe(false);
    expect(isLow(18.3 * 1.65 ** 2, 165)).toBe(true);
    expect(isLow(19 * 1.65 ** 2, 165)).toBe(false);
    expect(bandFor('lose', true)).toBe('stay');
    expect(bandFor('lose', false)).toBe('lose');
    expect(bandFor('gain', true)).toBe('gain');
    // 5'5": 114.2 lb is BMI 19.
    expect(isLow(toKg(115, 'lb'), 165.1)).toBe(false);
    expect(isLow(toKg(113, 'lb'), 165.1)).toBe(true);
  });
  it('goes by the middle of the last three weigh-ins, so one typing mistake changes nothing', () => {
    expect(weightNow([])).toBeNull();
    expect(weightNow([60])).toBe(60);
    expect(weightNow([60, 58])).toBe(59);
    expect(weightNow([70, 60, 6, 61])).toBe(60);
  });
  it('makes "Your week" Monday from 6 AM, up to Wednesday, after three written days', () => {
    const f = { on: true, hold: false, date: '2027-01-11', hour: 6, daysWritten: 3 };
    expect(weekDue(f)).toBe(true);
    expect(weekDue({ ...f, hour: 5 })).toBe(false);
    expect(weekDue({ ...f, daysWritten: 2 })).toBe(false);
    expect(weekDue({ ...f, hold: true })).toBe(false);
    expect(weekDue({ ...f, on: false })).toBe(false);
    expect(weekDue({ ...f, date: '2027-01-13', hour: 1 })).toBe(true);
    expect(weekDue({ ...f, date: '2027-01-14' })).toBe(false);
    expect(weekDue({ ...f, date: '2027-01-10', hour: 20 })).toBe(false);
  });
  it('starts with ideas that pass the same check as every reply, in both languages', () => {
    for (const i of FIRST_IDEAS) { expect(replyProblem(i.en, { calories: false, numbers: false })).toBeNull(); expect(replyProblem(i.ru, { calories: false, numbers: false })).toBeNull(); expect(i.ru).toMatch(/[а-я]/); }
  });
  it('writes the coaches in Cyrillic in the Russian app', () => {
    expect(shownName('Olga Noskova', true)).toBe('Ольга'); expect(shownName('Vadim', true)).toBe('Вадим');
    expect(shownName('Pat Trainer', true)).toBe('Pat'); expect(shownName('Olga Noskova', false)).toBe('Olga');
  });
});
