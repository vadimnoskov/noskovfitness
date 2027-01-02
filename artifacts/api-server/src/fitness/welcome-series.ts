/**
 * The welcome emails for the January 2027 challenge (decision 0081), added once as drafts. From then on the console is
 * where they live: nothing here changes them again, and none goes out until a coach schedules it.
 */
import { sql } from '@workspace/fitness-db';

const APP = 'https://app.noskovfitness.com/app/';
const SERIES = 'Welcome: January challenge', DONE = 'welcome_series_2027_01';
type Who = 'all' | 'in' | 'out' | 'card' | 'nocard';
/** 9 AM in New York. */
const at9 = (day: string) => `${day}T14:00:00Z`;

const EMAILS: { day: string; who: Who; subject: string; body: string; subjectRu: string; bodyRu: string }[] = [
  { day: '2027-01-04', who: 'in', subject: 'You have a starting number', body: `Hi {name}!

Sunday was workout number one. Whatever result you wrote down, that's your starting number.

On Sunday, January 31, we'll do the same workout again. Then you'll see what one month did for you.

Didn't save your result? Open the app, tap Sunday's workout and add it. Missed Sunday? Do that workout today.

You have until Saturday for the next two. Any days you like.

[[Open my workout]](${APP})

Olga

P.S. What was the hardest part? Reply and tell me.`,
    subjectRu: 'У вас есть первый результат', bodyRu: `Привет, {name}!

В воскресенье была первая тренировка. Результат, который вы записали, и есть ваша точка отсчёта.

В воскресенье, 31 января, повторим ту же тренировку, и вы увидите, что изменилось за месяц.

Не записали результат? Откройте приложение, нажмите на воскресную тренировку и добавьте его. Пропустили воскресенье? Сделайте эту тренировку сегодня.

На следующие две есть время до субботы, в любые дни.

[[Открыть тренировку]](${APP})

Ольга

P.S. Что было тяжелее всего? Ответьте мне на это письмо.` },

  { day: '2027-01-04', who: 'out', subject: "Let's get you in", body: `Hi {name}!

You signed up for the January challenge, but it looks like you haven't been inside yet. If something got in the way, let's fix it.

1. Open [this link](${APP}home-icon?l=en) on your phone. It shows how to put Noskov Fitness on your screen, step by step.
2. Open it from your screen and enter the email you signed up with.
3. We'll email you a code. Type it in, and you're in. If you don't see the email, check spam.

Still stuck? Reply with a screenshot and we'll help you.

You haven't missed the start. Pick any three days this week and begin today.

Olga`,
    subjectRu: 'Давайте поможем войти', bodyRu: `Привет, {name}!

Вы записались на январский челлендж, но, похоже, ещё не заходили в приложение. Если что-то помешало, давайте исправим.

1. Откройте [эту ссылку](${APP}home-icon?l=ru) на телефоне. Там по шагам показано, как добавить Noskov Fitness на экран.
2. Откройте приложение с экрана и введите почту, с которой вы записались.
3. Мы пришлём код на почту. Введите его, и всё готово. Не видите письмо? Проверьте папку «Спам».

Не получается? Ответьте на это письмо и приложите скриншот, поможем.

Вы ничего не пропустили. Выберите любые три дня на этой неделе и начните сегодня.

Ольга` },

  { day: '2027-01-07', who: 'all', subject: 'Why is it different every time?', body: `Hi {name}!

You may have noticed that no two workouts are the same. That's on purpose.

Life doesn't ask you to do three sets of ten on a machine. It asks you to lift a suitcase, get off the floor, run for the train, and then carry the groceries.

So we mix it up. Some days you lift. Some days you breathe hard. Often you do both. Your body learns to handle more than one thing, and you don't get bored.

Vadim and I have trained this way for years, and so have our kids.

[[See today's workout]](${APP})

Olga`,
    subjectRu: 'Почему каждый раз по-другому?', bodyRu: `Привет, {name}!

Вы, наверное, заметили: одинаковых тренировок у нас нет. Так и задумано.

Жизнь не просит сделать три подхода по десять на тренажёре. Она просит поднять чемодан, встать с пола, добежать до поезда, а потом ещё донести сумки с продуктами.

Поэтому мы всё время меняем нагрузку. В один день вы поднимаете вес. В другой сбивается дыхание. Часто и то и другое сразу. Тело учится справляться с разным, и вам не скучно.

Мы с Вадимом тренируемся так уже много лет, и наши дети тоже.

[[Открыть сегодняшнюю тренировку]](${APP})

Ольга` },

  { day: '2027-01-12', who: 'all', subject: 'Is a short workout enough?', body: `Hi {name}!

"That's it?" People often say that when they see the workout. Nobody says it when they finish.

A short workout works when you push. So pick a weight that makes the last few reps hard, but lets you keep good form.

- **You never had to slow down?** Go heavier next time, or move faster.
- **You had to stop many times?** Go lighter, or choose an easier version of the movement.

Changing a workout to fit you is how it's meant to be done. I do it too.

Not sure what to pick? Reply with the movement, and I'll help you choose.

[[Open my workout]](${APP})

Olga`,
    subjectRu: 'Короткой тренировки хватит?', bodyRu: `Привет, {name}!

«И это всё?» Так часто говорят, когда видят тренировку. Когда заканчивают, так не говорит никто.

Короткая тренировка работает, если выложиться. Поэтому берите вес, с которым последние повторения даются тяжело, но техника остаётся хорошей.

- **Ни разу не пришлось замедлиться?** В следующий раз возьмите вес побольше или двигайтесь быстрее.
- **Много раз останавливались?** Возьмите вес поменьше или вариант движения попроще.

Подстраивать тренировку под себя правильно, так и задумано. Я тоже так делаю.

Не знаете, что выбрать? Напишите мне, какое движение, и я помогу.

[[Открыть тренировку]](${APP})

Ольга` },

  { day: '2027-01-19', who: 'all', subject: 'Same breakfast, every day?', body: `Hi {name}!

You're halfway. Let's talk about food for a minute. No lecture.

Most of us don't really know how we eat. We remember dinner. We forget the handful of nuts, the kids' leftovers and the second coffee with milk.

So try this for seven days: take a photo of what you eat, or type it in. Don't change anything yet. The Food Assistant keeps the notes and won't tell you off.

After a week you'll see your pattern. Then change one thing, and watch what happens. One thing is easier to keep than ten.

[[Start my seven days]](${APP}journal)

Olga`,
    subjectRu: 'Каждый день один и тот же завтрак?', bodyRu: `Привет, {name}!

Половина пути позади. Давайте минуту поговорим о еде. Без лекций.

Большинство из нас толком не знает, как мы едим. Ужин помним. А горсть орехов, то, что не доели дети, и второй кофе с молоком забываем.

Попробуйте семь дней: фотографируйте, что едите, или записывайте. Пока ничего не меняйте. Помощник по питанию всё запишет и ругать не будет.

Через неделю вы увидите, как едите на самом деле. Тогда измените что-то одно и посмотрите, что будет. Одну привычку удержать легче, чем десять.

[[Начать мои семь дней]](${APP}journal)

Ольга` },

  { day: '2027-01-27', who: 'all', subject: 'Remember the first workout?', body: `Hi {name}!

Four weeks ago you did our first workout and wrote down a number. This Sunday, January 31, we do it again.

Same movements. Same rules. Look at your first result before you start, and try to beat it.

More reps, a better time, a heavier dumbbell, or the same result with less huffing: all of that is you getting stronger.

Still have workouts left to reach 12? You have until Sunday.

[[See my first result]](${APP}history)

Olga

P.S. Tell me your before and after. I want to know.`,
    subjectRu: 'Помните первую тренировку?', bodyRu: `Привет, {name}!

Четыре недели назад вы сделали нашу первую тренировку и записали результат. В это воскресенье, 31 января, повторяем её.

Те же движения. Те же правила. Перед началом посмотрите на свой первый результат и попробуйте его побить.

Больше повторений, лучше время, тяжелее гантель или тот же результат, но дышать легче: всё это значит, что вы стали сильнее.

Не хватает тренировок до 12? Время есть до воскресенья.

[[Посмотреть первый результат]](${APP}history)

Ольга

P.S. Напишите мне, что было и что стало. Мне очень интересно.` },

  { day: '2027-02-02', who: 'card', subject: 'What should we train for next?', body: `Hi {name}!

You did it. A month ago this was a plan. Now it's something you do.

So what's next? A first push-up from the floor? A pull-up? Getting up without your hands?

Pick one thing you'd love to be able to do by summer, and reply with it. Vadim and I read every answer, and we'll help you work toward it.

Your next workout is ready.

[[Open my workout]](${APP})

Olga`,
    subjectRu: 'К чему готовимся дальше?', bodyRu: `Привет, {name}!

У вас получилось. Месяц назад это был план. Теперь это часть вашей жизни.

Что дальше? Первое отжимание от пола? Подтягивание? Встать с пола без рук?

Выберите одно, что вам хотелось бы уметь к лету, и напишите мне. Мы с Вадимом читаем каждый ответ и поможем к этому прийти.

Следующая тренировка уже ждёт.

[[Открыть тренировку]](${APP})

Ольга` },

  { day: '2027-02-02', who: 'nocard', subject: 'Your results are still here', body: `Hi {name}!

January is over, and your free month ended with it. Your workouts and results are saved.

If you liked training with us, come back and keep going. It's $19 a month, and you can cancel anytime.

[[Keep training]](${APP}membership)

If you decided not to, would you tell me why? One line is enough. It helps us make this better.

Olga`,
    subjectRu: 'Ваши результаты сохранены', bodyRu: `Привет, {name}!

Январь закончился, и бесплатный месяц тоже. Ваши тренировки и результаты сохранены.

Если вам понравилось с нами тренироваться, возвращайтесь и продолжайте. Это $19 в месяц, отменить можно в любой момент.

[[Продолжить тренировки]](${APP}membership)

Если решили не продолжать, напишите, пожалуйста, почему. Одной строчки достаточно. Так мы станем лучше.

Ольга` },
];

/** Once, when the January challenge is in this database. Deleting a draft in the console doesn't bring it back. */
export async function addWelcomeSeries(): Promise<number> {
  // The one with the group link, if there are several (a test challenge can have the same dates).
  const [c] = await sql`SELECT c.id FROM challenges c WHERE c.starts = '2027-01-03' ORDER BY (SELECT count(*) FROM challenge_members m WHERE m.challenge_id = c.id) DESC LIMIT 1`;
  if (!c) return 0;
  return sql.begin(async (tx) => {
    const [first] = await tx`INSERT INTO app_meta (key, value) VALUES (${DONE}, 'done') ON CONFLICT (key) DO NOTHING RETURNING key`;
    if (!first) return 0;
    for (const e of EMAILS) await tx`INSERT INTO emails (series, subject, body, subject_ru, body_ru, list, challenge_id, who, send_at)
      VALUES (${SERIES}, ${e.subject}, ${e.body}, ${e.subjectRu}, ${e.bodyRu}, 'challenge', ${c.id}, ${e.who}, ${at9(e.day)})`;
    return EMAILS.length;
  });
}
