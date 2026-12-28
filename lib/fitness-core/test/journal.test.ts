import { describe, expect, it } from 'vitest';
import { NO_NUMBERS, addNutrition, asksSomething, checkInDue, costOf, energyQuestion, foodNutrition, localClock, losingTooFast, lowIntake, numbersFor, pickFood, replyProblem, safetyMessage, scanSafety, weightTrend, holdsCompanion } from '../src';

const egg = { kcal: 155, protein: 12.6, carbs: 1.1, fat: 10.6, fiber: 0 };

describe('Food Journal Companion rules (decision 0055)', () => {
  it('turns grams into ranges, and a guess is wider than a label', () => {
    const label = foodNutrition({ gramsLow: 100, gramsHigh: 100, per100: egg, source: 'label' });
    expect(label.kcal).toEqual({ low: 155, high: 155 });
    const guess = foodNutrition({ gramsLow: 100, gramsHigh: 100, per100: egg, source: 'guess' });
    expect(guess.kcal.low).toBeCloseTo(124); expect(guess.kcal.high).toBeCloseTo(186);
    const bad = foodNutrition({ gramsLow: NaN, gramsHigh: -5, per100: egg, source: 'usda' });
    expect(bad.kcal).toEqual({ low: 0, high: 0 });
  });
  it('a sum of ranges is tighter than adding the ends', () => {
    const one = foodNutrition({ gramsLow: 80, gramsHigh: 120, per100: egg, source: 'usda' });
    const four = addNutrition([one, one, one, one])!;
    expect(four.kcal.high - four.kcal.low).toBeCloseTo(2 * (one.kcal.high - one.kcal.low));
    expect(addNutrition([])).toBeNull();
  });
  it('takes a USDA food only when the words and the calories fit', () => {
    const found = [{ name: 'Coffeecake, cinnamon with crumb topping', per100: { ...egg, kcal: 418 } }, { name: 'Beverages, coffee, brewed, prepared with tap water', per100: { ...egg, kcal: 1 } }];
    expect(pickFood('coffee brewed', found, { ...egg, kcal: 2 })?.name).toMatch(/^Beverages/);
    expect(pickFood('coffee brewed', found.slice(0, 1), { ...egg, kcal: 2 })).toBeNull();
    expect(pickFood('boiled eggs', [{ name: 'Egg, whole, cooked, hard-boiled', per100: egg }], egg)).not.toBeNull();
    expect(pickFood('chicken breast grilled', [{ name: 'Egg, whole, cooked, hard-boiled', per100: egg }], egg)).toBeNull();
  });
  it('numbers (decision 0069): the client picks them one by one, or the coach ticks them, or there are none', () => {
    const own = { macros: true, calories: false, fiber: true }, coach = { macros: false, calories: true, fiber: false };
    const f = { numbers: 'client' as const, coach, own, hold: false, lowWeight: false };
    expect(numbersFor(f)).toEqual({ ...own, canChoose: true, offerCalories: true });
    expect(numbersFor({ ...f, numbers: 'on' })).toEqual({ ...coach, canChoose: false, offerCalories: false });
    expect(numbersFor({ ...f, numbers: 'off' })).toEqual({ ...NO_NUMBERS, canChoose: false, offerCalories: false });
  });
  it('no calories by their own choice at a low weight, and no numbers at all during a hold', () => {
    const all = { macros: true, calories: true, fiber: true }, f = { numbers: 'client' as const, coach: all, own: all, hold: false, lowWeight: true };
    expect(numbersFor(f)).toEqual({ macros: true, calories: false, fiber: true, canChoose: true, offerCalories: false });
    for (const numbers of ['client', 'on'] as const) expect(numbersFor({ ...f, numbers, hold: true })).toEqual({ ...NO_NUMBERS, canChoose: false, offerCalories: false });
  });
  it('finds the words that always need a person, in English and Russian', () => {
    for (const [t, k] of [["I don’t want to live", 'self_harm'], ['Я не хочу жить', 'self_harm'], ['had chest pain after lunch', 'emergency'], ['боль в груди с утра', 'emergency'],
      ['I made myself throw up', 'eating_disorder'], ['took laxatives', 'eating_disorder'], ['вызвала рвоту', 'eating_disorder'], ["haven't eaten for 2 days", 'restriction'], ['не ела два дня', 'restriction']] as const) expect(scanSafety(t), t).toBe(k);
  });
  it('leaves ordinary food talk alone', () => {
    for (const t of ['That workout killed me, then eggs', 'I could kill for a burger', 'no chest pain today', 'cut myself a slice of pie', 'starving, ate a big lunch', 'dying for coffee', 'Убойная тренировка, потом борщ', 'chicken breast and rice', 'два дня ела суп']) expect(scanSafety(t), t).toBeNull();
  });
  it('safety messages are fixed, in both languages, and name the coach', () => {
    for (const lang of ['en', 'ru'] as const) for (const k of ['self_harm', 'emergency', 'eating_disorder', 'restriction', 'medical', 'distress'] as const) expect(safetyMessage(k, lang, 'Olga')).toContain('Olga');
    expect(safetyMessage('self_harm', 'en', 'Olga')).toContain('988');
    expect(safetyMessage('low_intake', 'en', 'Olga')).toBeNull();
    expect(holdsCompanion('eating_disorder')).toBe(true); expect(holdsCompanion('medical')).toBe(false);
  });
  it('low intake counts only days the client called complete', () => {
    const d = (date: string, complete: boolean, kcalHigh: number | null) => ({ date, complete, kcalHigh });
    expect(lowIntake([d('2027-01-01', true, 800), d('2027-01-02', true, 900)])).toBe(true);
    expect(lowIntake([d('2027-01-01', false, 300), d('2027-01-02', true, 900)])).toBe(false);
    expect(lowIntake([d('2027-01-01', true, 800), d('2027-01-02', true, 1900), d('2027-01-03', true, 2000), d('2027-01-04', true, 900)])).toBe(false);
  });
  it('weight trend needs enough weigh-ins, and reads the line, not two mornings', () => {
    const days = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => ({ date: `2027-01-${String(i + 1).padStart(2, '0')}`, value: f(i) }));
    expect(weightTrend(days(3, () => 150), '2027-01-20')).toBeNull();
    expect(weightTrend(days(8, () => 150), '2027-01-09')).toBeNull();
    const t = weightTrend(days(22, (i) => 160 - i / 7 + (i % 2 ? 0.8 : -0.8)), '2027-01-22')!;
    expect(t.perWeek).toBeCloseTo(-1, 0); expect(losingTooFast(t)).toBe(false);
    expect(losingTooFast(weightTrend(days(22, (i) => 160 - (i * 3) / 7), '2027-01-22'))).toBe(true);
  });
  it('blocks calories, shame, medical claims and grams a client should not see', () => {
    const off = { calories: false, numbers: false };
    expect(replyProblem('That is about 400 calories.', off)).toBe('calories');
    expect(replyProblem('Это около 400 ккал.', off)).toBe('calories');
    expect(replyProblem('A cheat meal now and then is fine.', off)).toBe('shame');
    expect(replyProblem('About 25 g of protein.', off)).toBe('numbers');
    expect(replyProblem('About 25 g of protein.', { calories: false, numbers: true })).toBeNull();
    expect(replyProblem('Eggs and toast, a solid start with protein. Fruit would round it out.', off)).toBeNull();
    expect(replyProblem('Яйца и тост: хорошее начало.', off)).toBeNull();
  });
  it('asks only what makes the energy estimate better, and says nothing around it', () => {
    expect(energyQuestion('Cooked in oil?', 'cooking_fat', 120)).toBe('Cooked in oil?');
    expect(energyQuestion('Yogurt is a good protein source. Whole or fat-free?', 'kind', 90)).toBe('Whole or fat-free?');
    expect(energyQuestion('Гречка богата клетчаткой. Сколько было каши?', 'amount', 150)).toBe('Сколько было каши?');
    expect(energyQuestion('How did you feel after it?', 'none', 0)).toBeNull();
    expect(energyQuestion('How did you feel after it?', 'feelings', 200)).toBeNull();
    expect(energyQuestion('Was the lettuce romaine?', 'kind', 5)).toBeNull();
    expect(energyQuestion('Cooked in oil?', 'cooking_fat', NaN)).toBeNull();
    expect(energyQuestion('Liver is a rich source of iron.', 'amount', 200)).toBeNull();
  });
  it('knows when they asked something', () => {
    for (const x of ['what can I eat before the 6pm workout', 'Lunch at 12. What now?', 'что съесть перед тренировкой', 'Можно кофе вечером']) expect(asksSomething(x)).toBe(true);
    for (const x of ['', 'two boiled eggs', 'whatever was left', 'I ate how I wanted', 'борщ со сметаной', 'какао']) expect(asksSomething(x)).toBe(false);
  });
  it('one evening email, only when nothing was written, and it gives up after three', () => {
    const f = { on: true, hold: false, paused: false, hour: 19, localHour: 19, wroteToday: false, sentToday: false, unanswered: 0 };
    expect(checkInDue(f)).toBe(true);
    for (const x of [{ on: false }, { hold: true }, { paused: true }, { wroteToday: true }, { sentToday: true }, { unanswered: 3 }, { localHour: 18 }, { localHour: 22 }]) expect(checkInDue({ ...f, ...x })).toBe(false);
  });
  it("uses the client's own clock", () => {
    expect(localClock(new Date('2027-01-02T03:30:00Z'), 'America/New_York')).toEqual({ date: '2027-01-01', hour: 22 });
    expect(localClock(new Date('2027-01-02T03:30:00Z'), 'Nowhere/Land').hour).toBe(22);
  });
  it('adds up what a request cost', () => {
    const u = { input: 3000, output: 700, cacheWrite: 0, cacheRead: 0 };
    expect(costOf('claude-opus-5-6', u)).toBeCloseTo(0.026); expect(costOf('claude-sonnet-5-6', u)).toBeCloseTo(0.013);
    expect(costOf('something-new', u)).toBeCloseTo(0.026);
  });
});
