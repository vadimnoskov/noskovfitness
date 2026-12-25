/**
 * Rules of the food assistant for the challenge's WhatsApp group (decision 0057). They set themselves up, so what a
 * coach decides for a private client is decided here by a rule.
 */
import { mondayOf } from '../engine/outline';
import type { GoalBand } from './balance';

/**
 * Many thin women have little muscle and still want to lose body fat. Below BMI 19 they keep that goal, but it comes from
 * strength training and protein, so on the graph the goal is eating about even. Below 17.5 the goal isn't offered.
 */
export const LOW_BMI = 19, LOSE_MIN_BMI = 17.5;
const KG_PER_LB = 0.45359237;
export const toKg = (value: number, unit: string) => (unit === 'kg' ? value : value * KG_PER_LB);
export const bmi = (kg: number, cm: number) => kg / (cm / 100) ** 2;
export const mayLose = (kg: number, cm: number) => bmi(kg, cm) >= LOSE_MIN_BMI;
export const isLow = (kg: number, cm: number) => bmi(kg, cm) < LOW_BMI;
/** Where the goal is on the graph. */
export const bandFor = (goal: GoalBand, low: boolean): GoalBand => (goal === 'lose' && low ? 'stay' : goal);
/** The middle of the last three weigh-ins, so one mistyped morning doesn't change anyone's goal. Oldest first. */
export function weightNow(kgs: number[]): number | null {
  const last = kgs.slice(-3).sort((a, b) => a - b);
  return last.length ? last.length === 2 ? (last[0]! + last[1]!) / 2 : last[last.length >> 1]! : null;
}

/** A coach's first name as the app writes it. The two names every member knows are in Cyrillic in the Russian app. */
export function shownName(name: unknown, ru: boolean): string {
  const first = String(name ?? '').trim().split(' ')[0]!;
  return ru ? { Olga: 'Ольга', Vadim: 'Вадим' }[first] ?? first : first;
}

/** Fewer days written than this and there is nothing honest to say about a week. */
export const WEEK_MIN_DAYS = 3;
/** "Your week" comes Monday from 6 AM. If the server slept through it, up to Wednesday; after that the week is skipped. */
export function weekDue(f: { on: boolean; hold: boolean; date: string; hour: number; daysWritten: number }): boolean {
  if (!f.on || f.hold || f.daysWritten < WEEK_MIN_DAYS) return false;
  const day = Math.round((Date.parse(`${f.date}T12:00:00Z`) - Date.parse(`${mondayOf(f.date)}T12:00:00Z`)) / 86400000);
  return day <= 2 && (day > 0 || f.hour >= 6);
}

/**
 * The first draft of the patterns "Your week" looks for (decision 0060), all switched off: a coach turns on the ones they
 * stand behind. The order is the priority. `sees` is only for the assistant; `why` and the ideas are what people read.
 */
export interface Pattern { name: string; sees: string; why: { en: string; ru: string }; ideas: { en: string; ru: string }[] }
export const FIRST_PATTERNS: Pattern[] = [
  { name: 'No protein until evening',
    sees: 'On 3 or more days, breakfast and lunch had almost no protein, and dinner or the evening was the largest part of the day.',
    why: { en: 'Protein earlier in the day often makes evenings calmer.', ru: 'Белок в первой половине дня часто делает вечер спокойнее.' },
    ideas: [
      { en: 'Eat eggs at breakfast, three times this week.', ru: 'Три раза на этой неделе съешь на завтрак яйца.' },
      { en: 'Add chicken or fish to lunch, three times this week.', ru: 'Три раза на этой неделе добавь к обеду курицу или рыбу.' },
      { en: 'Have cottage cheese or yogurt at breakfast, three times this week.', ru: 'Три раза на этой неделе съешь на завтрак творог или йогурт.' },
      { en: 'Add beans or lentils to lunch, three times this week.', ru: 'Три раза на этой неделе добавь к обеду фасоль или чечевицу.' },
    ] },
  { name: 'Little protein overall',
    sees: 'Protein was under 20% of the energy for the week. Use the share given under "Facts our app counted"; when it says not enough days, this pattern does not apply.',
    why: { en: 'Protein keeps you full longer and helps your muscles after a workout.', ru: 'Белок дольше сохраняет сытость и помогает мышцам после тренировки.' },
    ideas: [
      { en: 'Add protein to the one meal that usually has none.', ru: 'Добавь белок туда, где его обычно нет.' },
      { en: 'Start lunch and dinner with the protein on your plate.', ru: 'Начинай обед и ужин с белка на тарелке.' },
      { en: 'Keep one easy protein ready in the fridge: boiled eggs, chicken, or cooked beans.', ru: 'Держи в холодильнике готовый белок: варёные яйца, курицу или фасоль.' },
    ] },
  { name: 'No vegetables for three days',
    sees: 'Three days in a row with no vegetables in anything written. Does not apply to someone whose journal shows they eat almost only meat, fish and eggs.',
    why: { en: 'Vegetables make a plate fuller and keep you satisfied longer.', ru: 'С овощами тарелка полнее, и сытость держится дольше.' },
    ideas: [
      { en: 'Fill half of your dinner plate with vegetables you like, three times this week.', ru: 'Три раза на этой неделе положи на половину тарелки за ужином овощи, которые любишь.' },
      { en: 'Add a tomato, a cucumber or a handful of salad to lunch.', ru: 'Добавь к обеду помидор, огурец или горсть салата.' },
      { en: 'Buy frozen vegetables, so there is always something ready in ten minutes.', ru: 'Купи замороженные овощи: гарнир всегда будет готов за десять минут.' },
    ] },
  { name: 'Snacking all day',
    sees: 'On 3 or more days there were many small bites and snacks through the day and few real meals.',
    why: { en: 'A real meal on a plate usually satisfies more than many small bites.', ru: 'Полноценная еда на тарелке обычно насыщает лучше, чем много маленьких перекусов.' },
    ideas: [
      { en: 'Put your snacks on one plate and have them as a planned meal.', ru: 'Собери перекусы на одну тарелку и съешь их как полноценную еду.' },
      { en: 'Make lunch a real meal, sitting down, three times this week.', ru: 'Три раза на этой неделе пообедай по-настоящему, за столом.' },
    ] },
  { name: 'Often eats out',
    sees: 'Four or more meals in the week came from a restaurant, a café, takeout or delivery.',
    why: { en: 'We know better what is in a home-cooked meal, so your picture gets more accurate.', ru: 'В домашней еде мы точнее знаем состав, поэтому и картина становится точнее.' },
    ideas: [
      { en: 'Swap one restaurant meal this week for something simple at home.', ru: 'Замени на этой неделе одну еду вне дома на что-то простое домашнее.' },
      { en: 'Cook a double portion once, and take the rest for lunch.', ru: 'Приготовь один раз двойную порцию и возьми остаток на обед.' },
    ] },
  { name: 'It is working',
    sees: 'The facts say their balance is where their goal is, and breakfast or lunch was much the same on 4 or more days. Never when the facts say it is not known yet.',
    why: { en: 'What you do now fits your goal. Repeating it is easier than inventing something new.', ru: 'То, что ты делаешь сейчас, подходит к твоей цели. Повторять проще, чем придумывать новое.' },
    ideas: [
      { en: 'Keep the same breakfast this week.', ru: 'Оставь на этой неделе тот же завтрак.' },
      { en: 'Keep the same lunch on work days.', ru: 'Оставь в рабочие дни тот же обед.' },
    ] },
];

/** An idea isn't shown again for this many weeks, and longer when they wanted neither. */
export const IDEA_REST_WEEKS = 3, IDEA_NO_WEEKS = 8;
/** How many ideas a person chooses from. */
export const IDEA_CHOICES = 2;

export interface Offered { id: string; ideas: { id: string }[] }
/** What Claude picked, checked: one pattern from the list and up to two of that pattern's own ideas. Anything else is nothing. */
export function pickIdeas<P extends Offered>(patterns: P[], pattern: unknown, ideas: unknown): { pattern: P; ideas: P['ideas'] } | null {
  const p = patterns[Math.round(Number(pattern)) - 1];
  if (!p || !Array.isArray(ideas)) return null;
  const numbered = patterns.flatMap((x) => x.ideas), chosen = [...new Set(ideas.map((n) => numbered[Math.round(Number(n)) - 1]))].filter((x): x is P['ideas'][number] => !!x && p.ideas.includes(x)).slice(0, IDEA_CHOICES);
  return chosen.length ? { pattern: p, ideas: chosen } : null;
}

/** Protein's share of the energy in what was written, in percent. Null under three days with food. */
export function proteinShare(days: { kcal: number; protein: number }[]): number | null {
  const d = days.filter((x) => x.kcal > 0), kcal = d.reduce((a, x) => a + x.kcal, 0);
  return d.length < WEEK_MIN_DAYS ? null : Math.round((d.reduce((a, x) => a + x.protein * 4, 0) / kcal) * 100);
}

/** Foods they said they don't eat, in their words: added to what we know, never twice. */
export function addAvoided(known: string, said: string): string {
  const clean = said.replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '').slice(0, 120);
  if (!clean || known.toLowerCase().includes(clean.toLowerCase())) return known;
  return (known ? `${known}; ${clean}` : clean).slice(0, 300);
}

/** Is the goal weight reached, by the middle of the last weigh-ins? */
export const goalReached = (goal: GoalBand | null, nowKg: number | null, goalKg: number | null) =>
  nowKg !== null && goalKg !== null && (goal === 'lose' ? nowKg <= goalKg : goal === 'gain' && nowKg >= goalKg);
