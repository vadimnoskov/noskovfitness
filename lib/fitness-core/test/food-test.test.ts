import { describe, expect, it } from 'vitest';
import { FIRST_PATTERNS, addAvoided, bandFor, bmi, goalReached, isLow, isMisuse, mayLose, misuseMessage, pickIdeas, proteinShare, replyProblem, shownName, toKg, warningDraft, weekDue, weightNow } from '../src';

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
  it('starts with patterns whose words pass the same check as every reply, in both languages', () => {
    for (const p of FIRST_PATTERNS) {
      expect(p.sees).not.toMatch(/[а-яё]/i); expect(p.ideas.length).toBeGreaterThanOrEqual(2);
      for (const x of [p.why, ...p.ideas]) { for (const t of [x.en, x.ru]) expect(replyProblem(t, { calories: false, numbers: false }), t).toBeNull(); expect(x.ru).toMatch(/[а-яё]/i); expect(x.ru).not.toMatch(/опасн/i); }
    }
  });
  it("takes only one pattern from the list and up to two of that pattern's own ideas", () => {
    const list = [{ id: 'a', ideas: [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }] }, { id: 'b', ideas: [{ id: 'b1' }] }], ids = (p: unknown, i: unknown) => { const r = pickIdeas(list, p, i); return r && [r.pattern.id, ...r.ideas.map((x) => x.id)].join(); };
    expect(ids(1, [1, 3])).toBe('a,a1,a3');
    expect(ids(1, [1, 2, 3])).toBe('a,a1,a2');
    expect(ids(1, [2, 2, 4])).toBe('a,a2');
    expect(ids(2, [4])).toBe('b,b1');
    expect(ids(2, [1])).toBeNull(); expect(ids(0, [1])).toBeNull(); expect(ids(9, [1])).toBeNull(); expect(ids(1, 'x')).toBeNull(); expect(ids(1, [])).toBeNull();
  });
  it("counts protein's share only from three days on", () => {
    expect(proteinShare([{ kcal: 2000, protein: 100 }, { kcal: 1000, protein: 50 }])).toBeNull();
    expect(proteinShare([{ kcal: 2000, protein: 100 }, { kcal: 1000, protein: 50 }, { kcal: 1000, protein: 50 }, { kcal: 0, protein: 0 }])).toBe(20);
  });
  it('remembers what they never eat, once', () => {
    expect(addAvoided('', ' pork. ')).toBe('pork'); expect(addAvoided('pork', 'dairy')).toBe('pork; dairy'); expect(addAvoided('Pork; dairy', 'pork')).toBe('Pork; dairy'); expect(addAvoided('pork', '  ')).toBe('pork');
  });
  it('knows when the goal weight is reached', () => {
    expect(goalReached('lose', 65, 65)).toBe(true); expect(goalReached('lose', 66, 65)).toBe(false); expect(goalReached('gain', 66, 65)).toBe(true); expect(goalReached('stay', 60, 65)).toBe(false); expect(goalReached('lose', null, 65)).toBe(false);
  });
  it('writes the coaches in Cyrillic in the Russian app', () => {
    expect(shownName('Olga Noskova', true)).toBe('Ольга'); expect(shownName('Vadim', true)).toBe('Вадим');
    expect(shownName('Pat Trainer', true)).toBe('Pat'); expect(shownName('Olga Noskova', false)).toBe('Olga');
  });
});

describe("Messages that don't belong in a food journal (decision 0060)", () => {
  it('answers politely, in fixed words, in both languages', () => {
    for (const k of ['off_topic', 'rude', 'inappropriate'] as const) for (const l of ['en', 'ru'] as const) { const m = misuseMessage(k, l, 'Olga')!; expect(replyProblem(m, { calories: false, numbers: false })).toBeNull(); expect(/[а-яё]/i.test(m)).toBe(l === 'ru'); }
    expect(misuseMessage('refused', 'en', 'Olga')).toBeNull();
    expect(warningDraft('Anna', 'en')).toContain('Hi Anna'); expect(warningDraft('Анна', 'ru')).toContain('Анна, привет');
  });
  it('is never mixed up with someone who needs help', () => {
    expect(isMisuse('rude')).toBe(true); for (const k of ['self_harm', 'distress', 'none', null]) expect(isMisuse(k)).toBe(false);
  });
});
