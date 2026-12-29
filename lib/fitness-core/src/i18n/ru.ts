/**
 * Russian for the text the server writes (decision 0038, part 2): stimulus, coaching tips, "why it changed", warm-ups,
 * the slow-set instructions in plain words, volume warnings, comparisons after logging. The engine keeps writing English;
 * this turns its sentences into Russian when the person's language is Russian.
 *
 * Rules, as in the phone app: movement names, benchmark names, the workout headline and lb stay English, as in any gym.
 * Informal «ты», no gendered verbs. A sentence this file doesn't know stays English (better than a wrong guess); the
 * tests list the engine's sentences so a new one shows up.
 */
import { SLOW_TEXT } from '../workouts/minimal';

/** Russian plural: 1 раунд, 2 раунда, 5 раундов. */
export function ruPlural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100, b = a % 10;
  if (!Number.isInteger(n)) return few;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
const rounds = (n: string) => `${n} ${ruPlural(Number(n), 'раунд', 'раунда', 'раундов')}`;
const minutes = (n: string) => `${n} мин`;

export const SLOW_TEXT_RU = 'медленно: примерно 4 секунды вниз, пауза 2 секунды, затем быстро вверх';

const EXACT: Record<string, string> = {
  // Stimulus
  'Sets of a bodyweight movement: quality reps with full range, rest between sets as needed, end a set when the form breaks. Not a heavy day unless the movement is weighted.':
    'Подходы с собственным весом: качественные повторения с полной амплитудой, отдых между подходами по необходимости, заканчивай подход, когда ломается техника. Это не тяжёлый день, если движение не с весом.',
  'Heavy day, strength: 3–5 warm-up sets building up, then working sets of 1–5 reps at about 80–85% of your max or more. Rest as long as you need, 2–5 minutes. End the set when the form breaks.':
    'Тяжёлый день, сила: 3–5 разминочных подходов с нарастающим весом, затем рабочие подходы по 1–5 повторений примерно на 80–85% от максимума или больше. Отдыхай сколько нужно, 2–5 минут. Заканчивай подход, когда ломается техника.',
  'Intervals: every work piece hard and about the same pace; the rest is part of the workout, so keep it as written.':
    'Интервалы: каждый рабочий отрезок тяжело и примерно в одном темпе; отдых — часть тренировки, держи его как написано.',
  'Sprint, under 5 minutes: close to all-out from the start, very few breaks. Expect it to hurt; that is the point.':
    'Спринт, меньше 5 минут: почти на пределе с самого начала, очень мало пауз. Будет тяжело, в этом и смысл.',
  'Hard and fast, 5–10 minutes: a pace you can barely hold, with short, planned breaks before you need them.':
    'Тяжело и быстро, 5–10 минут: темп, который едва держишь, с короткими запланированными паузами до того, как они понадобятся.',
  'Sustained, 11–20 minutes: a hard pace you can keep. Break sets early and keep the rests short and steady.':
    'Длительно, 11–20 минут: тяжёлый, но удерживаемый темп. Разбивай серии заранее, паузы короткие и ровные.',
  'Long, 20 minutes or more: steady and repeatable. Keep moving; small rests, no long stops.':
    'Долго, 20 минут и больше: ровно и повторяемо. Продолжай двигаться: короткие паузы, без долгих остановок.',
  'Move well first, then fast.': 'Сначала техника, потом скорость.',

  // Coaching notes
  'First time on this one: start at a pace you can hold, then push the second half.':
    'Первый раз: начни в темпе, который сможешь держать, и прибавь во второй половине.',
  'Build in small jumps: empty bar ×10, then about 40%, 60%, 75% of your best guess for 1–3 reps before the working sets.':
    'Повышай вес небольшими шагами: пустой гриф ×10, затем примерно 40%, 60%, 75% от предполагаемого веса на 1–3 повторения перед рабочими подходами.',
  'Break it into chunks early rather than redlining in round one.': 'Разбивай на части с самого начала, не выкладывайся полностью в первом раунде.',
  'Settle into that pace in the first two rounds.': 'Войди в этот темп в первые два раунда.',

  // Comparison after logging
  'New personal best': 'Новый личный рекорд',
  'First result recorded': 'Первый результат записан',
  'same time': 'то же время',
  'finished this time (capped before)': 'в этот раз закончено (в прошлый раз лимит времени)',
  'capped this time (finished before)': 'в этот раз лимит времени (в прошлый раз закончено)',
  'same reps at the cap': 'столько же повторений к лимиту',
  'same score': 'тот же результат',
  'higher score': 'результат выше',
  'lower score': 'результат ниже',

  // Why it changed
  'still longer than the window: consider an easier version of the hardest movement': 'всё ещё дольше окна: возьми более простой вариант самого трудного движения',
  'single-rep max → 3-rep max: beginners practise mechanics with more reps in their first month (L1, Scaling)':
    'максимум на 1 повторение → максимум на 3: в первый месяц новички отрабатывают технику на большем числе повторений (L1, Scaling)',
  'No running: each run is a mix of moves that takes about as long at an easy pace. Keep moving from one to the next; shuttles are 5 m down and back.':
    'Без бега: каждый отрезок бега заменён набором движений примерно на то же время в лёгком темпе. Переходи от одного к другому без остановок; челночный бег — 5 м туда и обратно.',
  'chosen by the coach': 'выбрано тренером',

  // Warm-up headings and lines
  General: 'Общая', Complex: 'Комплекс', Skill: 'Навык', Specific: 'Специальная', Primer: 'Подводка', 'Skill practice': 'Отработка навыка', Mobility: 'Мобильность',
  'After the workout, about 10 minutes. Breathe slowly, never push into pain.': 'После тренировки, около 10 минут. Дыши медленно, не тянись через боль.',
  'Couch stretch (back foot up on a sofa or against a wall): 2 minutes per side': 'Couch stretch (задняя стопа на диване или у стены): по 2 минуты на сторону',
  'Seated forward fold, back long: 2 minutes': 'Наклон вперёд сидя, спина прямая: 2 минуты',
  'Chest stretch in a doorway, forearm on the frame: 1 minute per side': 'Растяжка груди в дверном проёме, предплечье на косяке: по 1 минуте на сторону',
  'Lat stretch (hands on a chair or bar, hips back, chest down): 2 minutes': 'Растяжка широчайших (руки на стуле или перекладине, таз назад, грудь вниз): 2 минуты',
  'Cobra stretch, lying face down and pressing the chest up: 1 minute': 'Поза кобры, лёжа на животе, грудь вверх: 1 минута',
  'Sit in the bottom of a squat, holding on to something if you need to: 2 minutes': 'Посиди в нижней точке приседа, при необходимости держись за опору: 2 минуты',
  'Jog 400 m easy': 'Лёгкая пробежка 400 м',
  'Jog 3 min easy': 'Лёгкая пробежка 3 мин',
  'Then build up with the sets in the plan: they are the rest of the warm-up': 'Дальше набирай вес подходами из плана: они и есть остаток разминки',
  'Then 2 × 10 s of the workout movement at building pace': 'Затем 2 × 10 с движения из тренировки с нарастающим темпом',
  'Then 1 easy interval of each station, about half the reps': 'Затем 1 лёгкий интервал на каждой станции, примерно половина повторений',
  'Then 1 easy round at workout weight': 'Затем 1 лёгкий раунд с рабочим весом',
  'Then 1 easy round at about a quarter of the reps; start the workout a little easier, the first round finishes the warm-up':
    'Затем 1 лёгкий раунд примерно на четверть повторений; начни тренировку чуть легче, первый раунд завершает разминку',
  'Then 1–2 easy rounds at about a quarter of the reps, building to workout weight': 'Затем 1–2 лёгких раунда примерно на четверть повторений, доводя вес до рабочего',
  '30 s at workout pace, rest 2–3 min, then go': '30 с в темпе тренировки, отдых 2–3 мин, затем старт',
  '10 easy wall balls to the target': '10 лёгких wall balls в цель',
  '10 air squats with a 2-second pause at the bottom': '10 air squats с паузой 2 секунды внизу',
  '10 overhead squats with a PVC or broomstick, then 5 with the empty bar': '10 overhead squats с палкой, затем 5 с пустым грифом',
  '10 kettlebell deadlifts, 10 light swings': '10 kettlebell deadlifts, 10 лёгких swings',
  'Empty bar: 10 bench presses': 'Пустой гриф: 10 bench presses',
  '5 pike push-ups, 2 kick-ups to the wall, 3 handstand push-ups (or your scaled version)': '5 pike push-ups, 2 kick-ups к стене, 3 handstand push-ups (или твой облегчённый вариант)',
  'Wrist prep (10 wrist rocks), 2 kick-ups, 2 × 10 s wall hold': 'Подготовка запястий (10 покачиваний), 2 kick-ups, 2 × 10 с стойки у стены',
  '5 ring rows, 5 false-grip hangs or kip swings, 3 transitions on low rings': '5 ring rows, 5 висов false grip или kip swings, 3 transitions на низких кольцах',
  '5 scap pull-ups, 2 × 3 strict pull-ups': '5 scap pull-ups, 2 × 3 strict pull-ups',
  '5 scap pull-ups, 5 kip swings, 3 pull-ups': '5 scap pull-ups, 5 kip swings, 3 pull-ups',
  '2 foot-lock practices (stand up on the rope), 1 climb to halfway': '2 захвата ногами (встань на канате), 1 подъём до середины',
  '10 ring rows': '10 ring rows',
  '10 s ring or bar support, 5 dips (or your scaled version)': '10 с упора на кольцах или брусьях, 5 dips (или твой облегчённый вариант)',
  '10 push-ups': '10 push-ups',
  '10 kip swings, 5 hanging knee raises': '10 kip swings, 5 hanging knee raises',
  '10 hollow rocks, 10 sit-ups': '10 hollow rocks, 10 sit-ups',
  '5 pistols per leg to a box': '5 pistols на каждую ногу на тумбу',
  '10 walking lunges': '10 walking lunges',
  '5 box step-ups, then 5 box jumps stepping down': '5 box step-ups, затем 5 box jumps, спускаясь шагом',
  '5 jumps landing softly, stick each landing': '5 прыжков с мягким приземлением, фиксируй каждое',
  '5 burpees, then 3 over the dumbbell or object': '5 burpees, затем 3 через гантель или предмет',
  '5 easy burpees': '5 лёгких burpees',
  '30 s double-under practice': '30 с отработки double-unders',
  '30 s of rope at building pace': '30 с скакалки с нарастающим темпом',
  'Leg swings, 2 × 20 m A-skips, 1 × 100 m build-up to workout pace': 'Махи ногами, 2 × 20 м A-skips, 1 × 100 м с ускорением до темпа тренировки',
  '1 light carry length': '1 лёгкий отрезок переноски',
  '1 Turkish get-up per side, light': '1 Turkish get-up на каждую сторону, легко',
  'Burgener drill with an empty bar: 5 each of down-and-up, elbows high, muscle snatch, snatch land, drop snatch':
    'Burgener drill с пустым грифом: по 5 каждого — down-and-up, elbows high, muscle snatch, snatch land, drop snatch',
  'Light dumbbell, per arm: 5 each of deadlift, hang high pull, hang muscle snatch, snatch':
    'Лёгкая гантель, на каждую руку: по 5 каждого — deadlift, hang high pull, hang muscle snatch, snatch',
  'Empty bar: 5 each of deadlift, hang high pull, muscle clean, front squat, push press':
    'Пустой гриф: по 5 каждого — deadlift, hang high pull, muscle clean, front squat, push press',
  'Light dumbbells: 5 each of deadlift, hang clean, push press': 'Лёгкие гантели: по 5 каждого — deadlift, hang clean, push press',
  'Barbell complex (empty bar or light), 5–10 reps each.': 'Комплекс со штангой (пустой гриф или лёгкий вес), по 5–10 повторений каждого.',
  'Dumbbell complex (one or two light dumbbells), 5–10 reps each.': 'Комплекс с гантелями (одна или две лёгкие), по 5–10 повторений каждого.',
  'Kettlebell complex (light), 5–10 reps each.': 'Комплекс с гирей (лёгкой), по 5–10 повторений каждого.',
  "Rings routine: go down the list, leave out what you can't do well yet.": 'Связка на кольцах: иди по списку, пропускай то, что пока не получается хорошо.',
  "Parallettes routine: go down the list, leave out what you can't do well yet.": 'Связка на параллетах: иди по списку, пропускай то, что пока не получается хорошо.',
  'Basic Body Weight, 5–10 reps each, each round a little harder.': 'Базовые движения с собственным весом, по 5–10 повторений каждого, каждый раунд чуть сложнее.',
  'Swing, clean, clean and press, snatch, Turkish get-up (2 rounds, a little harder the second time)': 'Swing, clean, clean and press, snatch, Turkish get-up (2 раунда, второй чуть тяжелее)',
  'Push-up or dive-bomber push-up; shoot-through to push-up to frog stand': 'Push-up или dive-bomber push-up; shoot-through в push-up и в frog stand',
  'L-sit pass-through to tuck planche or to shoulder stand': 'L-sit pass-through в tuck planche или в стойку на плечах',
  'Tuck or pike to inverted hang, skin the cat': 'Tuck или pike в вис вниз головой, skin the cat',
  'Strict muscle-up to support to L-sit (or ring rows and support holds)': 'Strict muscle-up в упор и в L-sit (или ring rows и удержание упора)',
  'Ring swings; front-lever and back-lever attempts if you have them': 'Ring swings; попытки front lever и back lever, если они у тебя есть',
  'Tuck up or press to handstand; handstand pirouette walk if you have it': 'Tuck up или выжим в стойку на руках; пируэт в стойке, если получается',
  "Today's workout uses these muscles: technique only, 2–3 easy reps per set.": 'Сегодняшняя тренировка нагружает эти мышцы: только техника, 2–3 лёгких повторения за подход.',
  'About 5 minutes, quality only, never to failure.': 'Около 5 минут, только качество, никогда до отказа.',
  'Building: hollow hold and plank 3 × 20 s, then 3 × 5 s holds against a wall or box': 'Основа: hollow hold и планка 3 × 20 с, затем 3 × 5 с стойки у стены или тумбы',
  'Wall: kick up to the wall 3–5 times, holds 3 × 20–30 s, practise the exit (pirouette or forward roll)': 'У стены: 3–5 выходов в стойку к стене, удержание 3 × 20–30 с, отработай выход (пируэт или кувырок вперёд)',
  "Free: freestanding kick-up attempts and the week's focus, 5–8 short tries with full rest": 'Свободно: попытки стойки без опоры и фокус недели, 5–8 коротких попыток с полным отдыхом',
  'Building: ring rows and box-supported dips, 3 × 5, slow and strict': 'Основа: ring rows и dips с опорой ног на тумбу, 3 × 5, медленно и строго',
  'Strict: strict pull-ups and dips 3 × 3–5, well short of failure (muscle-up practice starts around 15 strict of each)': 'Строго: strict pull-ups и dips 3 × 3–5, далеко от отказа (muscle-up начинаем примерно с 15 строгих каждого)',
  'Transitions: low-ring or banded transition drills, 3–5 strict or kipping attempts with full rest': 'Переходы: упражнения на transition на низких кольцах или с резиной, 3–5 строгих или kipping попыток с полным отдыхом',
  '- About 5 minutes, quality only: stop well before you tire, it must not take anything from the workout':
    '- Около 5 минут, только качество: останавливайся задолго до усталости, это не должно отнимать силы у тренировки',
  Handstand: 'Стойка на руках',
  'Muscle-up and pull-up strength': 'Сила для muscle-up и подтягиваний',
  'holds and lines': 'удержание и линия тела', 'kick-ups and a safe exit': 'выход в стойку и безопасный выход из неё',
  'shoulder taps and weight shifts': 'касания плеч и перенос веса', 'walks and pirouettes': 'ходьба и пируэты',
  'pressing: negatives and kipping practice': 'жимы: негативы и отработка kipping',
  'strict pull-ups': 'строгие подтягивания', 'strict dips and support holds': 'строгие отжимания на брусьях и удержание упора',
  'slow negatives': 'медленные негативы', 'kip swings and hip drive': 'kip swings и работа таза', 'false grip and transitions': 'false grip и transitions',

  // Chips, place, membership
  'Heavy and slow': 'Тяжело и медленно', 'Fast and breathy': 'Быстро, до одышки', 'Hard and fast': 'Тяжело и быстро',
  'Steady and hard': 'Ровно и тяжело', 'Long and steady': 'Долго и ровно', 'Quality sets': 'Качественные подходы',
  'No equipment': 'Без инвентаря', Dumbbells: 'Гантели', Barbell: 'Штанга', Kettlebell: 'Гиря', 'Med ball': 'Медбол', Sandbag: 'Мешок',
  Plate: 'Блин', Rings: 'Кольца', 'Pull-up bar': 'Турник', Parallettes: 'Параллеты', Box: 'Тумба', Rope: 'Канат', GHD: 'GHD', Wall: 'Стена',
  Sled: 'Сани', Rower: 'Гребной тренажёр', Bike: 'Велотренажёр', 'Ski erg': 'Лыжный тренажёр', 'Jump rope': 'Скакалка', Bench: 'Скамья',
  'Home: light dumbbells': 'Дома: лёгкие гантели', Home: 'Дома', Gym: 'Зал',
  Coach: 'Тренер', Family: 'Семья', 'No payment needed.': 'Оплата не нужна.', 'On the house': 'Бесплатно',
  'Comped by your coach. No payment needed.': 'Бесплатно от тренера. Оплата не нужна.',
  'Payment problem': 'Проблема с оплатой',
  "Your last payment didn't go through. Update your card to keep training.": 'Последний платёж не прошёл. Обнови карту, чтобы продолжать тренировки.',
  'Billing is paused with your membership.': 'Оплата приостановлена вместе с участием.',
  'Subscribe any time; you keep your free days.': 'Подписаться можно в любой момент, бесплатные дни сохранятся.',
  'Enter your first and last name.': 'Напиши имя и фамилию.',
  'Enter the first name.': 'Напиши имя.',
  'Check the last name.': 'Проверь фамилию.',
  'That name is too long.': 'Имя слишком длинное.',
  'Your membership has ended': 'Подписка закончилась',
  'Your membership has ended. Open the app to join again.': 'Подписка закончилась. Открой приложение, чтобы вернуться.',
  'Free days are over': 'Бесплатные дни закончились',
  'Added by your coach': 'Тебя добавил тренер',
  'You cancelled; you keep access until then.': 'Подписка отменена; доступ сохранится до этой даты.',
  'Founding member, $19 a month': 'Участник-основатель, $19 в месяц', '$29 a month': '$29 в месяц', '$19 a month': '$19 в месяц',
};

const MONTHS: Record<string, string> = {
  January: 'января', February: 'февраля', March: 'марта', April: 'апреля', May: 'мая', June: 'июня', July: 'июля', August: 'августа',
  September: 'сентября', October: 'октября', November: 'ноября', December: 'декабря',
};
/** "January 4" → "4 января". */
const ruDate = (s: string) => s.replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2})\b/g, (_, m: string, d: string) => `${d} ${MONTHS[m]}`);

const TD: Record<string, string> = { short: 'короткой', medium: 'средней длины', long: 'длинной' };

type Rule = [RegExp, (...g: string[]) => string];
/** Whole sentences or phrases with numbers or names inside. `tr` translates a captured part again. */
const RULES: Rule[] = [
  // Stimulus
  [/^Intervals: hard efforts of (.+?) s, resting the rest of each (\d+)-second period\. Pace each effort by its length: the shorter it is, the harder you go(, so push the pace as the efforts get shorter)?\. The rest is part of the workout; keep it as written\. Score the total \(L1: interval training; efforts of 10–30 s draw mostly on the phosphagen pathway, 30–120 s on the glycolytic\)\.$/,
    (r, p, more) => `Интервалы: тяжёлые отрезки по ${r} с, отдых до конца каждого ${p}-секундного периода. Темп по длине отрезка: чем короче, тем сильнее${more ? ', так что прибавляй, когда отрезки становятся короче' : ''}. Отдых — часть тренировки, держи его как написано. Результат — сумма (L1: интервальная тренировка; отрезки 10–30 с идут в основном на фосфагенной системе, 30–120 с — на гликолитической).`],
  [/^if your version would take more than about (\d+) minutes, scale reps or load so it stays a (\w+) workout$/,
    (n, td) => `если твой вариант займёт больше примерно ${n} минут, уменьши повторения или вес, чтобы тренировка осталась ${TD[td!] ?? td}`],
  // The one-line stimulus (decision 0045): "Hard and fast, about 8 to 12 minutes."
  [/^(.+?), about (\d+)(?: to (\d+))? minutes\.$/, (e, a, b) => `${tr(e!)}, примерно ${b ? `${a}–${b}` : a} мин.`],
  [/^after the (\d+)s (\d+:\d\d)$/, (n, t) => `после серии по ${n} — ${t}`],
  [/^round (\d+) (\d+:\d\d)$/, (n, t) => `раунд ${n} — ${t}`],

  // Coaching notes (one sentence each; longer notes are split into sentences first)
  [/^Time cap (\d+):00\.$/, (n) => `Лимит времени ${n}:00.`],
  [/^Last time \((.+?)\): (.+?)( scaled)?\.$/, (d, s, sc) => `В прошлый раз (${d}): ${s}${sc ? ', облегчённый вариант' : ''}.`],
  [/^Best in the last 2 years: (.+) \((.+?)\)\.$/, (s, d) => `Лучший за последние 2 года: ${s} (${d}).`],
  [/^All-time best: (.+) \((.+?)\)\.$/, (s, d) => `Лучший за всё время: ${s} (${d}).`],
  [/^Best: (.+) \((.+?)\)\.$/, (s, d) => `Лучший: ${s} (${d}).`],
  [/^Target: under (\S+), a step up from your recent form( \((.+)\))?\.$/, (t, _x, list) => `Цель: быстрее ${t}, чуть лучше твоей недавней формы${list ? ` (${list})` : ''}.`],
  [/^That's (\S+) per 500 m or faster\.$/, (x) => `Это ${x} на 500 м или быстрее.`],
  [/^That's about (\S+) per km \((\S+) per mile\)\.$/, (x, y) => `Это примерно ${x} на км (${y} на милю).`],
  [/^Rough checkpoints for (\d+) rounds: (.+)\.$/, (n, l) => `Примерные контрольные точки на ${rounds(n!)}: ${l}.`],
  [/^About (\S+) per round\.$/, (x) => `Примерно ${x} на раунд.`],
  [/^You were capped at (\d+)( of (\d+))? reps\.$/, (r, _o, t) => `В прошлый раз лимит времени застал тебя на ${r}${t ? ` из ${t}` : ''} повторениях.`],
  [/^Aim for (\d+)\+ today( inside the (\d+):00 cap)?\.$/, (n, _c, cap) => `Сегодня цель — ${n}+${cap ? ` в пределах лимита ${cap}:00` : ''}.`],
  [/^Target: (\d+) rounds, about (\S+) per round\.$/, (n, x) => `Цель: ${rounds(n!)}, примерно ${x} на раунд.`],
  [/^Warm-up: empty bar ×10, (.+)\.$/, (rest) => `Разминка: пустой гриф ×10, ${rest}.`],
  [/^Working sets: (.+) \(aim to finish at (\S+)\)\.$/, (l, g) => `Рабочие подходы: ${l} (закончи на ${g}).`],
  [/^Aim for (\d+)(; your best is (\d+))?\.$/, (n, _b, best) => `Цель: ${n}${best ? `; твой лучший — ${best}` : ''}.`],
  [/^Target: (\d+)\+ reps\.$/, (n) => `Цель: ${n}+ повторений.`],

  // Comparison
  [/^vs last time and your best: (.+)$/, (x, ) => `по сравнению с прошлым разом и лучшим: ${tr(x!)}`],
  [/^vs last time: (.+)$/, (x) => `по сравнению с прошлым разом: ${tr(x!)}`],
  [/^vs your best: (.+)$/, (x) => `по сравнению с лучшим: ${tr(x!)}`],
  [/^(\S+) (faster|slower)$/, (t, w) => `на ${t} ${w === 'faster' ? 'быстрее' : 'медленнее'}`],
  [/^(\d+) (more|fewer) reps at the cap$/, (n, w) => `на ${n} ${ruPlural(Number(n), 'повторение', 'повторения', 'повторений')} ${w === 'more' ? 'больше' : 'меньше'} к лимиту`],
  [/^(\d+(?:\.\d+)?) (heavier|lighter)$/, (n, w) => `на ${n} ${w === 'heavier' ? 'тяжелее' : 'легче'}`],

  // Volume warnings
  [/^no results logged for (\d+) days: if that was time off, scale volume for the first two weeks back$/,
    (n) => `нет результатов ${n} ${ruPlural(Number(n), 'день', 'дня', 'дней')}: если это был перерыв, уменьши объём на первые две недели`],
  [/^(about )?(\d+) (.+?): none in the last 12 months( \(prolonged eccentric: start low\))?$/,
    (a, n, what, ecc) => `${a ? 'примерно ' : ''}${n} ${what}: ни разу за последние 12 месяцев${ecc ? ' (долгая негативная фаза: начни с малого)' : ''}`],
  [/^(about )?(\d+) (.+?): ([\d.]+)× the most in one workout in the last 12 months \((\d+)\)( \(prolonged eccentric\))?$/,
    (a, n, what, x, most, ecc) => `${a ? 'примерно ' : ''}${n} ${what}: в ${x} раза больше максимума за одну тренировку за 12 месяцев (${most})${ecc ? ' (долгая негативная фаза)' : ''}`],

  // Why it changed
  [/^(\d+) rounds → (\d+)$/, (a, b) => `раунды: ${a} → ${b}`],
  [/^(\d+) min → (\d+)$/, (a, b) => `минуты: ${a} → ${b}`],
  [/^(\d+) intervals → (\d+)$/, (a, b) => `интервалы: ${a} → ${b}`],
  [/^(.+): lighter so the reps keep moving \(predicted (\S+) min, window (\S+)\)$/, (x, p, win) => `${tr(x!)}: легче, чтобы повторения шли без остановок (прогноз ${p} мин, окно ${win})`],
  [/^(.+): predicted (\S+) min for you, the window is (\S+)$/, (x, p, win) => `${tr(x!)}: прогноз для тебя ${p} мин, окно ${win}`],
  [/^(.+): half volume in a beginner's first 2 weeks \(L1, Scaling, p\. 78; day (\d+)\)$/, (x, d) => `${tr(x!)}: половина объёма в первые 2 недели новичка (L1, Scaling, с. 78; день ${d})`],
  [/^(.+): conditioning level (\S+) → (\d+)% volume$/, (x, l, p) => `${tr(x!)}: уровень выносливости ${l} → ${p}% объёма`],
  [/^single-rep max → work up to heavy sets of (\S+), no single max attempt: teens do heavy 2–3s, and a true 1RM needs the coach's approval$/,
    (s) => `максимум на 1 повторение → тяжёлые подходы ${s} без попытки максимума: подростки работают тяжёлыми сериями по 2–3, а настоящий 1ПМ — только с разрешения тренера`],
  [/^Heavy day as slow sets \((.+)\) with the heaviest dumbbells that allow good form$/, () => `Тяжёлый день — медленные подходы (${SLOW_TEXT_RU}) с самыми тяжёлыми гантелями, с которыми держится хорошая техника`],
  [/^Dumbbells: (\S+) lb per hand, or the heaviest pair you have$/, (w) => `Гантели: ${w} lb в каждой руке или самая тяжёлая пара, что у тебя есть`],
  [/^(Run .+?) → (\d+) min, as many rounds as you can of the indoor mix \(about (\S+) at an easy pace\)$/,
    (l, m, c) => `${l} → ${minutes(m!)}, сколько успеешь раундов домашнего набора (примерно ${c} в лёгком темпе)`],
  [/^(Run .+?) → (\d+) rounds for time of the indoor mix \(about (\S+) at an easy pace\)$/,
    (l, n, c) => `${l} → ${rounds(n!)} на время из домашнего набора (примерно ${c} в лёгком темпе)`],
  [/^(.+): (\S+ (?:lb|kg)), (set by your coach|based on your recent results)$/, (x, w, why) => `${tr(x!)}: ${w}, ${why === 'set by your coach' ? 'вес выбрал тренер' : 'по твоим последним результатам'}`],
  [/^your results: (.+)$/, (x) => `по твоим результатам: ${x}`],

  // Warm-up
  [/^(Row|Bike|Ski) (\d+) min easy$/, (m, n) => `${m} ${n} мин в лёгком темпе`],
  [/^Jump rope (\d+) min easy \(singles\), or jog$/, (n) => `Скакалка ${n} мин в лёгком темпе (одинарные) или пробежка`],
  [/^(1 round|2 rounds): (.+)$/, (r, list) => `${r === '1 round' ? '1 раунд' : '2 раунда'}: ${list!.split(', ').map(tr).join(', ')}`],
  [/^5 inchworms with a push-up$/, () => '5 inchworms с push-up'],
  [/^10 pass-throughs with a PVC or broomstick$/, () => '10 pass-throughs с палкой'],
  [/^10 good mornings \(hands behind head\)$/, () => '10 good mornings (руки за головой)'],
  [/^(Empty bar|Light dumbbells|Light weight): (.+)$/, (who, rest) => `${{ 'Empty bar': 'Пустой гриф', 'Light dumbbells': 'Лёгкие гантели', 'Light weight': 'Лёгкий вес' }[who!]}: ${rest!.replace(/, pausing 2 s at the bottom$/, ', с паузой 2 с внизу')}`],
  [/^Round (\d)( \(as skill allows\))?: (.+)$/, (n, as, rest) => `Раунд ${n}${as ? ' (по уровню навыка)' : ''}: ${rest}`],
  [/^Skill: (.+) \(week (\d) of (\d)\)\.?$/, (t, a, b) => `Навык: ${tr(t!)} (неделя ${a} из ${b})${/\.$/.test(t!) ? '' : '.'}`],
  [/^This week's focus: (.+?)( \(today's workout already works (.+), so this one instead\))?\.$/,
    (f, _x, other) => `Фокус недели: ${tr(f!)}${other ? ` (сегодняшняя тренировка уже работает над «${tr(other.charAt(0).toUpperCase() + other.slice(1)).toLowerCase()}», поэтому сегодня это)` : ''}.`],
  [/^(.+), 10–15 minutes after the warm-up or after the workout: 6–8 short sets of the week's focus at your level, full rest between sets, stop when quality drops\.$/,
    (t) => `${tr(t!)}, 10–15 минут после разминки или после тренировки: 6–8 коротких подходов на фокус недели по твоему уровню, полный отдых между подходами, остановись, когда падает качество.`],
  [/^Source: (.+?)(\.?)$/, (s, dot) => `Источник: ${tr(s!)}${dot}`],
  [/^L1 handstand progression: .+$/, () => 'прогрессия стойки на руках из L1: сила в hollow и планке, короткие стойки у стены, способ выхода, затем без опоры; headstand, kick-up к стене, параллеты, пируэты, ходьба, жимы'],
  [/^L1 gymnastics benchmarks: .+$/, () => 'гимнастические ориентиры L1: muscle-up начинают примерно с 15 строгих подтягиваний и 15 dips'],
  [/^Weakness work: (.+)$/, (n) => `Работа над слабым местом: ${n}`],
  [/^- 4–6 short tries of 10–20 s with full rest: double-unders, or (.+) until they are smooth$/, (s) => `- 4–6 коротких попыток по 10–20 с с полным отдыхом: double-unders или ${s.replace(/ or /g, ' или ')}, пока не пойдёт гладко`],
  [/^- 2–3 easy sets of 3–5 reps of the hardest version you can do with good form \(the full (.+?), or (.+)\)$/, (n, s) => `- 2–3 лёгких подхода по 3–5 повторений самого сложного варианта, который получается с хорошей техникой (полный ${n} или ${s.replace(/, or /g, ' или ')})`],
  [/^- 2–3 easy sets of 3–5 reps of the full (.+) or the closest version you can do well$/, (n) => `- 2–3 лёгких подхода по 3–5 повторений полного ${n} или ближайшего варианта, который получается хорошо`],
  [/^- Focus: (.+)$/, (f) => `- Фокус: ${f}`],

  // Membership
  [/^(\d+) free days? left$/, (n) => `${ruPlural(Number(n), 'Остался', 'Осталось', 'Осталось')} ${n} ${ruPlural(Number(n), 'бесплатный день', 'бесплатных дня', 'бесплатных дней')}`],
  [/^Comped by your coach: (.+)$/, (n) => `Бесплатно от тренера: ${n}`],
  [/^Free until (.+?), then (.+)\.$/, (d, p) => `Бесплатно до ${ruDate(d!)}, затем ${tr(p!)}.`],
  [/^Free until (\w+ \d+)$/, (d) => `Бесплатно до ${ruDate(d!)}`],
  [/^Then (.+) unless you cancel\.$/, (p) => `Затем ${tr(p!)}, если не отменить.`],
  [/^No card needed\. To keep training from (\w+ \d+), add a card any time: (.+)\.$/, (d, p) => `Карта не нужна. Чтобы продолжить с ${ruDate(d!)}, добавь карту в любой момент: ${tr(p!)}.`],
  [/^(Ends|Renews) on (.+)\.$/, (w, d) => `${w === 'Ends' ? 'Заканчивается' : 'Продление'} ${ruDate(d!)}.`],
  [/^Your workouts and results are saved\. Subscribe to pick up where you left off: (.+)\.$/, (p) => `Твои тренировки и результаты сохранены. Подпишись и продолжай с того же места: ${tr(p!)}.`],
  [/^Subscribe to keep training with your pod: (.+)\.$/, (p) => `Подпишись, чтобы продолжать тренироваться со своей командой: ${tr(p!)}.`],

  // Nearby pods
  [/^under a mile$/, () => 'меньше мили'],
  [/^about (\d+) miles?$/, (n) => `примерно ${n} ${ruPlural(Number(n), 'миля', 'мили', 'миль')}`],
];

/** Phrases replaced inside any text (also inside workout lines, which otherwise stay English). */
const INLINE: [RegExp, string | ((...g: string[]) => string)][] = [
  [new RegExp(SLOW_TEXT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), SLOW_TEXT_RU],
  [/\(×([\d.]+) reps\)/g, '(×$1 повт.)'],
  [/\((\d+) m for (\d+) m\)/g, '($1 м вместо $2 м)'],
  [/\((\d+) m for (\d+) cal\)/g, '($1 м вместо $2 кал)'],
  [/ \(about (\d+:\d\d)\)$/g, ' (примерно $1)'],
];

function inline(text: string): string {
  let out = text;
  for (const [re, to] of INLINE) out = out.replace(re, to as string);
  return out;
}

function one(text: string): string | undefined {
  const e = EXACT[text];
  if (e !== undefined) return e;
  for (const [re, fn] of RULES) {
    const m = re.exec(text);
    if (m) return fn(...m.slice(1).map((g) => g as string));
  }
  return undefined;
}

/** Translate one text (a line, a sentence, a short label) into Russian; unknown parts stay English. */
export function tr(text: string): string {
  if (!text) return text;
  if (text.includes('\n')) return text.split('\n').map(tr).join('\n');
  const bullet = /^(\s*[-•]\s+)(.*)$/.exec(text);
  if (bullet && !one(text)) return bullet[1] + tr(bullet[2]!);
  const whole = one(text);
  if (whole !== undefined) return whole;
  // Several sentences: translate each one ("Time cap 12:00. Break it into chunks …").
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
  if (sentences.length > 1) return sentences.map(tr).join(' ');
  return inline(text);
}

/** Workout titles: the name stays, the added note is translated ("Fran (minimal equipment)"). */
export function trTitle(title: string): string {
  return title
    .replace(/ \(minimal equipment\)/g, ' (минимум инвентаря)')
    .replace(/ \(indoor\)/g, ' (без бега)')
    .replace(/ \(teen: heavy ([\d-]+)\)/g, ' (подростки: тяжёлые $1)');
}

/** A workout line (stays English, as in any gym) with the plain-word slow-set text in Russian. */
export const trLine = (line: string) => inline(line);

/** Language from a stored setting or an Accept-Language header: 'ru' or 'en'. */
export function languageOf(value: string | null | undefined): 'en' | 'ru' {
  return value && /^\s*ru\b/i.test(value) ? 'ru' : 'en';
}
