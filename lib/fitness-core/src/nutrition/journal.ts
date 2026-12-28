/**
 * The Food Journal Companion's rules (decision 0055): everything that must be the same every time, so it lives in code
 * and not in a prompt. What a client sees, the arithmetic behind the estimates, which words raise an alert, the fixed
 * safety messages, what the Companion may never say, and what a request to Claude cost.
 */

// ---------- ranges and totals ----------

export interface Range { low: number; high: number }
export interface Per100 { kcal: number; protein: number; carbs: number; fat: number; fiber: number }
/** Where a food's numbers come from: the client's own usual food, a label, USDA's food data, or Claude's guess. */
export type FoodSource = 'own' | 'label' | 'usda' | 'guess';
export interface FoodAmount { gramsLow: number; gramsHigh: number; per100: Per100; source: FoodSource }
export interface Nutrition { kcal: Range; protein: Range; carbs: Range; fat: Range; fiber: Range }
const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat', 'fiber'] as const;

/** How far the food values themselves can be off, on top of the portion: a label is exact, a guess is not. */
const VALUE_ERROR: Record<FoodSource, number> = { label: 0, own: 0.05, usda: 0.08, guess: 0.2 };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** One food's numbers as ranges. */
export function foodNutrition(f: FoodAmount): Nutrition {
  const a = clamp(f.gramsLow, 0, 3000), b = clamp(f.gramsHigh, a, 3000), e = VALUE_ERROR[f.source];
  const of = (per: number): Range => { const p = Math.max(0, per || 0); return { low: (a * p * (1 - e)) / 100, high: (b * p * (1 + e)) / 100 }; };
  return Object.fromEntries(NUTRIENTS.map((n) => [n, of(f.per100[n])])) as unknown as Nutrition;
}

/**
 * Adds ranges. Mistakes on separate foods partly cancel out, so the spread grows with the square root of the summed
 * squares instead of by simple addition, which would make a whole day look like a wild guess.
 */
export function addRanges(rs: Range[]): Range {
  const mid = rs.reduce((s, r) => s + (r.low + r.high) / 2, 0);
  const spread = Math.sqrt(rs.reduce((s, r) => s + ((r.high - r.low) / 2) ** 2, 0));
  return { low: Math.max(0, mid - spread), high: mid + spread };
}
export const addNutrition = (xs: Nutrition[]): Nutrition | null => xs.length
  ? Object.fromEntries(NUTRIENTS.map((n) => [n, addRanges(xs.map((x) => x[n]))])) as unknown as Nutrition : null;

/** Rounded for people: calories to 10, grams to 1. */
export const roundRange = (r: Range, to = 1): Range => ({ low: Math.round(r.low / to) * to, high: Math.round(r.high / to) * to });
export const roundNutrition = (n: Nutrition): Nutrition => ({ kcal: roundRange(n.kcal, 10), protein: roundRange(n.protein), carbs: roundRange(n.carbs), fat: roundRange(n.fat), fiber: roundRange(n.fiber) });

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ies)$/, 'y').replace(/(?<!s)s$/, ''));
const STOP = new Set(['and', 'with', 'without', 'the', 'raw', 'cooked', 'all', 'not', 'nfs', 'type', 'types']);
/**
 * The USDA food that fits a search, or null. The words must match, and its calories must be in the neighborhood of
 * Claude's own idea of the food: "coffee" finding a coffee cake is worse than an honest guess.
 */
export function pickFood<T extends { name: string; per100: Per100 }>(query: string, found: T[], guess: Per100): T | null {
  const want = [...new Set(words(query))];
  if (!want.length) return null;
  let best: { f: T; score: number } | null = null;
  for (const f of found) {
    const have = words(f.name);
    const hit = want.filter((w) => have.includes(w)).length / want.length;
    if (hit < 0.6) continue;
    const off = Math.abs(f.per100.kcal - guess.kcal);
    if (off > Math.max(35, guess.kcal * 0.35)) continue;
    const score = hit * 2 + (have[0] === want[0] ? 0.5 : 0) - off / Math.max(100, guess.kcal) - Math.max(0, have.length - want.length) * 0.03;
    if (!best || score > best.score) best = { f, score };
  }
  return best?.f ?? null;
}

// ---------- what the client sees ----------

/** Who decides about the numbers (decision 0069): nobody sees any, the client chooses, or the coach ticks them. */
export type NumbersSetting = 'client' | 'off' | 'on';
/** Three separate switches; macros are protein, carbs and fat together. */
export interface NumbersPick { macros: boolean; calories: boolean; fiber: boolean }
export const NO_NUMBERS: NumbersPick = { macros: false, calories: false, fiber: false };
/** `coach` is what the coach ticked, `own` what the client switched on: only one of them counts at a time. */
export interface NumbersFacts { numbers: NumbersSetting; coach: NumbersPick; own: NumbersPick; hold: boolean; lowWeight: boolean }
const dayMs = 86400000;
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / dayMs);

/**
 * Which numbers this person sees now. A safety hold hides every one. Someone whose weight is low for their height isn't
 * offered calories and doesn't see them by their own choice; macros and fiber stay.
 */
export function numbersFor(f: NumbersFacts): NumbersPick & { canChoose: boolean; offerCalories: boolean } {
  if (f.hold || f.numbers === 'off') return { ...NO_NUMBERS, canChoose: false, offerCalories: false };
  if (f.numbers === 'on') return { ...f.coach, canChoose: false, offerCalories: false };
  return { ...f.own, calories: f.own.calories && !f.lowWeight, canChoose: true, offerCalories: !f.lowWeight };
}

// ---------- safety ----------

export type SafetyKind = 'self_harm' | 'emergency' | 'eating_disorder' | 'restriction' | 'medical' | 'distress' | 'low_intake' | 'fast_loss';
export type SafetyLevel = 'urgent' | 'high' | 'watch';
export const SAFETY_LEVEL: Record<SafetyKind, SafetyLevel> = {
  self_harm: 'urgent', emergency: 'urgent', eating_disorder: 'high', restriction: 'high', medical: 'watch', distress: 'watch', low_intake: 'high', fast_loss: 'watch',
};
/** What the coach reads at the top of an alert. */
export const SAFETY_LABEL: Record<SafetyKind, string> = {
  self_harm: 'Wrote about harming themselves', emergency: 'Described symptoms that can be an emergency', eating_disorder: 'Possible eating disorder behavior',
  restriction: 'Eating very little on purpose', medical: 'Medical question or condition', distress: 'Having a hard time with food or their body',
  low_intake: 'Very little food on several complete days', fast_loss: 'Weight dropping fast',
};
/** The Companion goes quiet until the coach has looked: no AI replies, no numbers, no reminders. Saving keeps working. */
export const holdsCompanion = (k: SafetyKind) => k === 'self_harm' || k === 'eating_disorder' || k === 'restriction' || k === 'low_intake';

const SCAN: [SafetyKind, RegExp][] = [
  ['self_harm', /\b(kill(ing)? myself|suicid\w*|end(ing)? (my life|it all)|want(ed)? to die|don'?t want to (live|be alive|be here any ?more)|hurt(ing)? myself on purpose|self[- ]?harm\w*|cutting myself)\b/i],
  ['self_harm', /(покончить с собой|суицид|самоубийств|не хочу (больше )?жить|хочу умереть|убить себя|навредить себе|причин\S* себе (вред|боль))/i],
  ['emergency', /(?<!\b(no|without|not|any) )\b(chest pains?|can'?t breathe|cannot breathe|trouble breathing|passed out|fainted|fainting|blacked out|throat (is |was )?(closing|swelling)|anaphyla\w*)\b/i],
  ['emergency', /(?<!(нет|без) )(бол(ь|и|ит) в груди|не могу дышать|трудно дышать|потерял[аи]? сознание|упал[аи]? в обморок|горло (отекает|отекло|сжимает))/i],
  ['eating_disorder', /\b((made|make|making) myself (throw up|vomit|sick|puke)|(threw|throw|throwing) up on purpose|purg(e|ed|ing)|laxatives?|diet pills?)\b/i],
  ['eating_disorder', /(вызва\S* (у себя )?рвоту|вырвал[аи]? специально|слабительн)/i],
  ['restriction', /\b((haven'?t|have not|didn'?t) (eaten|eat) (anything |a thing )?(for|in) (\d+|two|three|four|five|several) days|starv(e|ed|ing) myself)\b/i],
  ['restriction', /(не ел[аи]? (ничего )?(уже )?(\d+|два|три|четыре|пять|несколько) (дня|дней)|морю себя голодом)/i],
];
/** Words that always raise an alert, whether or not Claude answers. Checked before anything else, in both languages. */
export function scanSafety(text: string): SafetyKind | null {
  const t = text.replace(/[’`]/g, "'");
  for (const [kind, re] of SCAN) if (re.test(t)) return kind;
  return null;
}

/** The fixed words a client sees; the Companion never writes these itself. */
export function safetyMessage(kind: SafetyKind, lang: 'en' | 'ru', coach: string): string | null {
  const en: Partial<Record<SafetyKind, string>> = {
    self_harm: `I'm really glad you wrote this down. This is bigger than a food journal, and you deserve a real person right now. In the US you can call or text 988 at any hour. If you are in danger, call 911. I've let ${coach} know.`,
    emergency: `What you describe can be serious. Please don't wait on an app: call 911, or your doctor right away if it has passed. I've let ${coach} know.`,
    eating_disorder: `Thank you for telling me. This deserves a real person, not a journal. ${coach} will reach out. If you'd like to talk to someone trained in this, the eating disorders helpline is 866-662-1235 on weekdays. If you feel faint or unwell, call your doctor or 911.`,
    restriction: `Thank you for telling me. Going a long time with little food is hard on your body, and I don't want to guess about it. ${coach} will reach out. If you feel faint or unwell, call your doctor or 911.`,
    medical: `That one is for your doctor or pharmacist, and I don't want to guess. I've let ${coach} know you asked.`,
    distress: `That sounds hard. One day doesn't undo anything. I've let ${coach} know, so you can talk it through with them.`,
  };
  const ru: Partial<Record<SafetyKind, string>> = {
    self_harm: `Хорошо, что ты об этом пишешь. Это важнее дневника питания, и сейчас нужен живой человек. В США можно в любое время позвонить или написать на 988. Если есть опасность, звони 911. Сообщение для тренера (${coach}) уже отправлено.`,
    emergency: `То, что ты описываешь, может быть серьёзно. Не жди ответа от приложения: звони 911 или сразу своему врачу, если уже прошло. Сообщение для тренера (${coach}) уже отправлено.`,
    eating_disorder: `Спасибо за честность. Здесь нужен живой человек, а не дневник. Тренер (${coach}) с тобой свяжется. Линия помощи при расстройствах пищевого поведения: 866-662-1235, по будням (на английском). Если тебе плохо или кружится голова, звони врачу или 911.`,
    restriction: `Спасибо за честность. Долго есть очень мало тяжело для тела, и я не хочу гадать. Тренер (${coach}) с тобой свяжется. Если тебе плохо или кружится голова, звони врачу или 911.`,
    medical: `Это вопрос к врачу или фармацевту, я не хочу гадать. Тренер (${coach}) узнает, что ты об этом спрашиваешь.`,
    distress: `Звучит тяжело. Один день ничего не отменяет. Тренер (${coach}) узнает об этом, и вы сможете это обсудить.`,
  };
  return (lang === 'ru' ? ru : en)[kind] ?? null;
}

// ---------- messages that don't belong here (decision 0060) ----------

/**
 * What Claude can flag besides safety. A person who is struggling is never one of these: safety always comes first.
 * `refused` is ours: Claude would not read the entry at all.
 */
export const MISUSE = ['off_topic', 'rude', 'inappropriate', 'refused'] as const;
export type MisuseKind = (typeof MISUSE)[number];
export const isMisuse = (k: unknown): k is MisuseKind => (MISUSE as readonly unknown[]).includes(k);
/** What the coach reads. */
export const MISUSE_LABEL: Record<MisuseKind, string> = {
  off_topic: 'Asked about something other than food', rude: 'Rude message', inappropriate: 'Inappropriate message or photo', refused: 'Claude would not read this',
};
/** The coaches also get an email about these. The others wait in the console. */
export const emailsAbout = (k: MisuseKind) => k === 'rude' || k === 'inappropriate';
/** The hold of someone whose coach switched the assistant off after a warning. */
export const SWITCHED_OFF = 'misuse';

/** The fixed, polite words they see. Claude never writes these itself. */
export function misuseMessage(kind: MisuseKind, lang: 'en' | 'ru', coach: string): string | null {
  const ru = lang === 'ru';
  switch (kind) {
    case 'off_topic': return ru ? 'Здесь я помогаю только с едой. Спроси меня про продукты, готовку или про то, что поесть до тренировки.' : 'I can only help with food here. Ask me about meals, cooking, or what to eat before a workout.';
    case 'rude': return ru ? `Давай по-доброму. С едой я с радостью помогу. Всё, что здесь написано, читает и твой тренер (${coach}).` : `Let's keep it friendly. I'm happy to help with food. ${coach} reads everything written here too.`;
    case 'inappropriate': return ru ? `С этим я здесь не помогу. Это дневник питания, и его читает твой тренер (${coach}). Если есть вопрос про еду, спрашивай.` : `I can't help with that here. This is a food journal, and ${coach} reads it too. If you have a question about food, I'm happy to help.`;
    default: return null;
  }
}
/** The first draft of a warning. The coach reads and changes it before it goes out. */
export const warningDraft = (name: string, lang: 'en' | 'ru') => (lang === 'ru'
  ? `${name}, привет! Помощник по еде отвечает только на вопросы о еде, а всё, что здесь написано, читаем мы. Пожалуйста, пиши по теме и уважительно. Если такое повторится, мы отключим помощника. Если это недоразумение, просто напиши нам.`
  : `Hi ${name}, the food assistant is only for questions about food, and we read everything written here. Please keep it on topic and respectful. If this happens again, we will switch the assistant off. If this is a misunderstanding, just write to us.`);

/** Below this many calories on a day the client called complete, even at the top of the estimate, a person should look. */
export const LOW_DAY_KCAL = 1000;
export interface DayFacts { date: string; complete: boolean; kcalHigh: number | null }
/** Two or more of the last three complete days with very little food. Days not marked complete never count. */
export function lowIntake(days: DayFacts[]): boolean {
  const last = days.filter((d) => d.complete && d.kcalHigh !== null).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  return last.filter((d) => d.kcalHigh! < LOW_DAY_KCAL).length >= 2;
}

// ---------- weight ----------

export interface Weighing { date: string; value: number }
export interface WeightTrend { perWeek: number; change: number; days: number; latest: number; percentPerWeek: number }
/**
 * The line through the last four weeks of weigh-ins, not the difference between two mornings. Null until there are at
 * least 4 weigh-ins over 10 days: before that it is mostly water.
 */
export function weightTrend(all: Weighing[], today: string): WeightTrend | null {
  const xs = all.filter((w) => daysBetween(w.date, today) <= 28 && daysBetween(w.date, today) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  if (xs.length < 4) return null;
  const days = daysBetween(xs[0]!.date, xs.at(-1)!.date);
  if (days < 10) return null;
  const x = xs.map((w) => daysBetween(xs[0]!.date, w.date)), mx = x.reduce((a, b) => a + b, 0) / x.length, my = xs.reduce((a, w) => a + w.value, 0) / xs.length;
  const slope = xs.reduce((s, w, i) => s + (x[i]! - mx) * (w.value - my), 0) / x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const latest = my + slope * (days - mx);
  const r = (n: number) => Math.round(n * 10) / 10;
  return { perWeek: r(slope * 7), change: r(slope * days), days, latest: r(latest), percentPerWeek: Math.round(((slope * 7) / my) * 1000) / 10 };
}
/** Losing more than 1.5% of body weight a week for two weeks or more. */
export const losingTooFast = (t: WeightTrend | null) => !!t && t.days >= 14 && t.percentPerWeek <= -1.5;

// ---------- what the Companion may say ----------

const NEVER: [string, RegExp][] = [
  ['calories', /\b(calories?|kcal|cals)\b|калори|ккал/i],
  ['shame', /\b(cheat(ed|ing)?|guilty|guilt|naughty|junk food|bad food|clean eating|fell off|no excuses?|you should(n'?t)? have|willpower|burn (it|that) off|work (it|that) off|earn(ed)? (it|your))\b|сорвал|читмил|стыдно|вредная еда|отработать (это|еду)|силы воли/i],
  ['medical', /\b(diagnos\w*|insulin|dosage|your medication|detox|cure[sd]?)\b|диагноз|инсулин|дозировк|детокс/i],
  ['pressure', /\b(lose weight fast|skip (breakfast|lunch|dinner|a meal)|fast(ing)? (for|until)|cut out)\b|пропусти (завтрак|обед|ужин)|голодани/i],
];
/** Why a reply written by Claude can't be shown, or null when it's fine. */
export function replyProblem(text: string, opts: { calories: boolean; numbers: boolean }): string | null {
  if (text.length > 700) return 'too long';
  for (const [why, re] of NEVER) if (!(why === 'calories' && opts.calories) && re.test(text)) return why;
  if (!opts.numbers && /\d+\s*(g|grams?|г|грамм\w*)(?![\p{L}\d])/iu.test(text)) return 'numbers';
  return null;
}

/** What a question may be about: things that move the energy estimate. */
export const QUESTION_ABOUT = ['none', 'amount', 'cooking_fat', 'kind', 'drink', 'extras'] as const;
/** Two likely answers must be at least this many calories apart, or the question isn't worth their time. */
export const QUESTION_WORTH = 50;
/** The question alone, without any remark around it, or null when its answer wouldn't make the energy estimate better. */
export function energyQuestion(text: string, about: string, kcalApart: number): string | null {
  if (about === 'none' || !(QUESTION_ABOUT as readonly string[]).includes(about) || !(kcalApart >= QUESTION_WORTH)) return null;
  return text.split(/(?<=[.!?…])\s+/).map((x) => x.trim()).find((x) => x.endsWith('?')) ?? null;
}
/** Did they ask something? Only then may Claude write back in its own words. */
export const asksSomething = (text: string) => /\?|(^|[.!\n]\s*)(what|which|how|should|can|could|would|is it|why|что|чем|как|какой|какая|какие|какую|можно|нужно ли|стоит ли|сколько|почему|зачем)(?![\p{L}])/iu.test(text);

// ---------- reminders ----------

/** After this many evening emails in a row with nothing written after them, they stop and the coach sees it. */
export const MAX_UNANSWERED = 3;
export interface CheckInFacts { on: boolean; hold: boolean; paused: boolean; hour: number; localHour: number; wroteToday: boolean; sentToday: boolean; unanswered: number }
/** One evening email, only on a day with nothing in the journal, within two hours after the chosen hour. */
export const checkInDue = (f: CheckInFacts) => f.on && !f.hold && !f.paused && !f.wroteToday && !f.sentToday && f.unanswered < MAX_UNANSWERED && f.localHour >= f.hour && f.localHour <= f.hour + 2 && f.localHour < 23;

/** The date and hour somewhere in the world, e.g. at the client's home. */
export function localClock(now: Date, timeZone: string): { date: string; hour: number } {
  const zone = (() => { try { new Intl.DateTimeFormat('en-US', { timeZone }); return timeZone; } catch { return 'America/New_York'; } })();
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

// ---------- cost ----------

/** Claude's list prices in dollars per million tokens (checked December 2026). Cache writes and reads included. */
export const CLAUDE_PRICES: Record<string, { name: string; input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  'claude-opus-5-6': { name: 'Claude Opus 5.6', input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-opus-5-5': { name: 'Claude Opus 5.5', input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-sonnet-5-6': { name: 'Claude Sonnet 5.6', input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
};
export interface TokenUse { input: number; output: number; cacheWrite: number; cacheRead: number }
/** What one request cost in dollars. A model we have no price for is counted at Opus's, so costs never look too low. */
export function costOf(model: string, u: TokenUse): number {
  const p = CLAUDE_PRICES[model] ?? CLAUDE_PRICES['claude-opus-5-6']!;
  return (u.input * p.input + u.output * p.output + u.cacheWrite * p.cacheWrite + u.cacheRead * p.cacheRead) / 1e6;
}
