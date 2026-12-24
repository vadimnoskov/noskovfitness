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

/** The first draft of the ideas, all switched off: a coach turns on the ones they stand behind. */
export const FIRST_IDEAS: { en: string; ru: string }[] = [
  { en: 'Eat something before 2 PM on work days.', ru: 'В рабочие дни поешь до 14:00.' },
  { en: 'Add protein to breakfast three times this week.', ru: 'Три раза на этой неделе добавь белок к завтраку.' },
  { en: 'Put a vegetable you like next to dinner.', ru: 'Добавь к ужину овощ, который любишь.' },
  { en: 'Take a snack for the drive home.', ru: 'Возьми перекус на дорогу домой.' },
  { en: 'Add fruit or berries to one meal a day.', ru: 'Раз в день добавь к еде фрукт или ягоды.' },
  { en: 'Drink a glass of water with every meal.', ru: 'Выпивай стакан воды с каждой едой.' },
  { en: 'Have lunch without your phone twice this week.', ru: 'Два раза на этой неделе пообедай без телефона.' },
  { en: 'Write your food down right after you eat.', ru: 'Записывай еду сразу, как поешь.' },
];
