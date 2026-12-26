/**
 * The phone app's server texts in the person's language (decision 0038, part 2). The engine writes English; for a person
 * whose language is Russian these turn what the app endpoints send into Russian (fitness-core i18n/ru.ts). Movement
 * names, benchmark names, workout lines and lb stay English, as in any gym; the plain-word slow-set text is translated.
 */
import { toRussian as tr, toRussianTitle as trTitle, toRussianLine as trLine, languageOf } from '@workspace/fitness-core';
import type { AppHistory, AppPlanned, AppProgress, AppResult, AppToday, AppWorkout } from '@workspace/api-zod';
import type { Membership } from './billing';

export type Lang = 'en' | 'ru';
export { languageOf };

const result = (r: AppResult): AppResult => ({ ...r, title: trTitle(r.title) });
const all = (xs: string[]) => xs.map(tr);

function planned(p: AppPlanned): AppPlanned {
  return {
    ...p,
    title: trTitle(p.title), lines: p.lines.map(trLine), location: p.location ? tr(p.location) : p.location,
    changes: all(p.changes), suggestions: all(p.suggestions),
    stimulus: p.stimulus ? { ...p.stimulus, intent: tr(p.stimulus.intent), checkpoints: all(p.stimulus.checkpoints), scaleIf: p.stimulus.scaleIf ? tr(p.stimulus.scaleIf) : p.stimulus.scaleIf } : p.stimulus,
    warmUp: { ...p.warmUp, text: tr(p.warmUp.text) },
    weaknessWork: p.weaknessWork ? { title: tr(p.weaknessWork.title), lines: all(p.weaknessWork.lines), why: tr(p.weaknessWork.why) } : p.weaknessWork,
    tips: all(p.tips), volumeWarnings: all(p.volumeWarnings),
    previous: p.previous.map(result), best: p.best ? result(p.best) : p.best,
    summary: { ...p.summary, effort: p.summary.effort ? tr(p.summary.effort) : p.summary.effort, equipment: all(p.summary.equipment) },
    indoor: p.indoor ? { ...p.indoor, title: trTitle(p.indoor.title), lines: p.indoor.lines.map(trLine), changes: all(p.indoor.changes) } : p.indoor,
  };
}

export const todayIn = (t: AppToday, lang: Lang): AppToday => lang === 'ru' ? { ...t, workouts: t.workouts.map(planned), results: t.results.map(result) } : t;
export const workoutIn = (w: AppWorkout, lang: Lang): AppWorkout => lang === 'ru'
  ? { ...w, title: trTitle(w.title), lines: w.lines.map(trLine), results: w.results.map(result), best: w.best ? result(w.best) : w.best } : w;
export const historyIn = (h: AppHistory, lang: Lang): AppHistory => lang === 'ru' ? { ...h, results: h.results.map(result) } : h;
export const progressIn = (p: AppProgress, lang: Lang): AppProgress => lang === 'ru'
  ? { ...p, better: p.better.map((b) => ({ ...b, title: trTitle(b.title) })), benchmarks: p.benchmarks.map((b) => ({ ...b, title: trTitle(b.title) })) } : p;
export const linesIn = (xs: string[], lang: Lang) => lang === 'ru' ? all(xs) : xs;
export const membershipIn = <M extends Pick<Membership, 'label' | 'detail' | 'price'>>(m: M, lang: Lang): M => lang === 'ru'
  ? { ...m, label: tr(m.label), detail: tr(m.detail), price: tr(m.price) } : m;
/** Nearby pods and asks: the distance words ("about 5 miles"). */
export function distancesIn<T extends { pods?: { distance: string }[] }>(v: T, lang: Lang): T {
  return lang === 'ru' && v.pods ? { ...v, pods: v.pods.map((p) => ({ ...p, distance: tr(p.distance) })) } : v;
}

/** Errors a member can see in the phone app. Unknown ones stay English. */
const ERRORS: Record<string, string> = {
  'Enter your name and password.': 'Введи имя и пароль.',
  'Too many attempts. Try again in 15 minutes.': 'Слишком много попыток. Попробуй через 15 минут.',
  "Name or password didn't match.": 'Имя или пароль не подходят.',
  'Set your own password in the web app first (Account), then sign in here.': 'Сначала задай свой пароль в веб-приложении (Account), потом входи здесь.',
  'Something went wrong. Please try again.': 'Что-то пошло не так. Попробуй ещё раз.',
  'Sign-in required.': 'Нужно войти.',
  "Email sign-in isn't switched on yet. Sign in with your name and password.": 'Вход по почте пока не включён. Войди по имени и паролю.',
  'Enter your email.': 'Введи почту.',
  'Check the email address.': 'Проверь адрес почты.',
  'Enter the code from the email.': 'Введи код из письма.',
  "That code didn't match. Check the latest email and try again.": 'Код не подошёл. Проверь последнее письмо и попробуй ещё раз.',
  'That code has expired. Ask for a new one.': 'Срок кода истёк. Запроси новый.',
  'Too many codes. Wait a little and try again.': 'Слишком много кодов. Подожди немного и попробуй снова.',
  'Too many tries. Ask for a new code.': 'Слишком много попыток. Запроси новый код.',
  'That is a lot of questions for one day. Your coach will answer these first.': 'На сегодня вопросов уже много. Сначала тренер ответит на эти.',
  "We don't have that email yet. If you were invited, open the invite link first; or ask Olga or Vadim to add your email.":
    'Такой почты у нас пока нет. Если тебя пригласили, сначала открой ссылку-приглашение или попроси Ольгу или Вадима добавить твою почту.',
  'Invite not found.': 'Приглашение не найдено.',
  'That invite link has expired. Ask the person who sent it for a new one.': 'Срок ссылки-приглашения истёк. Попроси новую у того, кто её прислал.',
  'That invite link has just been used up. Ask for a new one.': 'Эта ссылка-приглашение уже использована. Попроси новую.',
  'Enter your name.': 'Введи имя.',
  'Enter your mobile phone number, like 561-555-0123. Outside the US, start with + and the country code.':
    'Введи номер мобильного, например 561-555-0123. Если номер не из США, начни с + и кода страны.',
  'Check your answers.': 'Проверь ответы.',
  'Choose English or Russian.': 'Выбери английский или русский.',
  'Choose a date.': 'Выбери дату.',
  'Choose a valid date.': 'Выбери правильную дату.',
  'Choose how long.': 'Выбери, на сколько.',
  'A pause is at least a week.': 'Пауза — минимум неделя.',
  "You're not on a pause.": 'У тебя нет паузы.',
  'Type DELETE to confirm.': 'Напечатай DELETE для подтверждения.',
  "A coach account can't be deleted from the app. Ask the other coach to remove it in the console.": 'Аккаунт тренера нельзя удалить из приложения. Попроси другого тренера удалить его в консоли.',
  "We couldn't cancel your subscription just now, so nothing was deleted. Try again in a minute.": 'Не получилось отменить подписку, поэтому ничего не удалено. Попробуй через минуту.',
  'That photo could not be read. Try another one (JPEG, up to 3 MB).': 'Не получилось прочитать фото. Попробуй другое (JPEG, до 3 МБ).',
  "Photos aren't set up on the server yet.": 'Фото на сервере пока не настроены.',
  "Payments aren't set up yet.": 'Оплата пока не настроена.',
  "You don't have a subscription yet.": 'У тебя пока нет подписки.',
  'Check the result form.': 'Проверь форму результата.',
  "You can't log a result in the future.": 'Нельзя записать результат в будущем.',
  'Invalid workout.': 'Неверная тренировка.',
  'Invalid result.': 'Неверный результат.',
  'Invalid result id.': 'Неверный результат.',
  'Invalid request.': 'Неверный запрос.',
  'Invalid history filter.': 'Неверный фильтр истории.',
  'You can only see your own results.': 'Можно смотреть только свои результаты.',
  'You can only share your own results.': 'Делиться можно только своими результатами.',
  "You're not in a pod yet. Olga or Vadim will place you.": 'Ты пока не в команде. Ольга или Вадим тебя добавят.',
  'Write something first.': 'Сначала напиши что-нибудь.',
  'Write something first (up to 1,000 characters).': 'Сначала напиши что-нибудь (до 1000 знаков).',
  'Write something first (up to 1,000 characters; photos up to 3 MB).': 'Сначала напиши что-нибудь (до 1000 знаков; фото до 3 МБ).',
  'Post not found.': 'Запись не найдена.',
  'Comment not found.': 'Комментарий не найден.',
  'You can only delete your own posts.': 'Удалять можно только свои записи.',
  'You can only delete your own comments.': 'Удалять можно только свои комментарии.',
  'Only a coach can pin posts.': 'Закреплять записи может только тренер.',
  'Check the ZIP code.': 'Проверь ZIP-код.',
  'Type a 5-digit US ZIP code, like 33431.': 'Введи 5-значный ZIP-код США, например 33431.',
  'Type a 5-digit US ZIP code we know, like 33431.': 'Введи 5-значный ZIP-код США, например 33431.',
  "That pod isn't near you any more. Pull down to refresh.": 'Эта команда больше не рядом с тобой. Потяни вниз, чтобы обновить.',
  'That ask was already answered or taken back.': 'На эту просьбу уже ответили или её отозвали.',
  'Pod not found.': 'Команда не найдена.',
  'Write your question first.': 'Сначала напиши вопрос.',
  'Write your question first (up to 2,000 characters).': 'Сначала напиши вопрос (до 2000 знаков).',
  "That's a lot for one day. Add the rest to one of the entries.": 'Для одного дня это много записей. Добавь остальное в одну из них.',
  "You can't write in a day that hasn't come yet.": 'Этот день ещё не наступил.',
  "Your journal isn't open right now. Pull down to refresh.": 'Дневник сейчас закрыт. Потяни вниз, чтобы обновить.',
  'Check the number.': 'Проверь число.',
  'That entry is not here any more.': 'Этой записи уже нет.',
  'Tick the box to start.': 'Поставь галочку, чтобы начать.',
  'Weight is off in your journal.': 'Вес в твоём дневнике выключен.',
  'Write what you had, or add a photo.': 'Напиши, что кушали, или добавь фото.',
  'You can add to the last two weeks.': 'Добавлять можно за последние две недели.',
  'Your coach keeps this setting for now.': 'Эту настройку пока ведёт тренер.',
  'Photo not found.': 'Фото не найдено.',
};
const ERROR_RULES: [RegExp, (...g: string[]) => string][] = [
  [/^You have (\d+) days of pause left in the last 12 months\.$/, (n) => `За последние 12 месяцев у тебя осталось дней паузы: ${n}.`],
  [/^You're already on a pause until (.+)\.$/, (d) => `У тебя уже пауза до ${d}.`],
  [/^Pick up to (\d+) goals\.$/, (n) => `Выбери не больше ${n} целей.`],
  [/^We don't know ZIP (.+)\. Check it and try again\.$/, (z) => `Мы не знаем ZIP ${z}. Проверь и попробуй ещё раз.`],
];

export function errorIn(message: string, lang: Lang): string {
  if (lang !== 'ru') return message;
  if (ERRORS[message]) return ERRORS[message]!;
  for (const [re, fn] of ERROR_RULES) { const m = re.exec(message); if (m) return fn(...m.slice(1).map(String)); }
  return message;
}
