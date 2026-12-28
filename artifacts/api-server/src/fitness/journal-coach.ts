/**
 * The coach's side of the Food Journal (decision 0055): the journal itself with every estimate, the safety alerts, what
 * they send the client, the call sheet, and the Beta dashboard (use and running cost).
 */
import { sql } from '@workspace/fitness-db';
import { CLAUDE_PRICES, MISUSE, SWITCHED_OFF, addNutrition, foodNutrition, isMisuse, median, roundNutrition, roundRange, shownName, warningDraft, weightTrend, type Nutrition } from '@workspace/fitness-core';
import type { CoachCompanion, CoachJournal, CoachJournalActionInput, CoachJournalReading, CoachJournalSheet, CompanionClient, CompanionUsage, JournalWrap } from '@workspace/api-zod';
import type { User } from './accounts';
import { InputError } from './logging';
import { PHOTO_COUNT, photoAt, photosOf } from './journal-photos';
import { visibleAthleteIds } from './data';
import { emailEnabled } from './email';
import { logger } from '../lib/logger';
import { getClient } from './ai-notes';
import { foodDataOn } from './food-data';
import { GROWN, aiSettings, alertLabel, alertLevel, allSettings, coaches, foodOf, giveToChallenge, limitReached, log, modelNames, mustRead, owns, reads, spending, stateOf, testLimits, MODELS, type Health, type Settings } from './companion';
import { readWith, read, sheet, type Food, type Reading, type Sheet } from './journal-ai';
import { noteOut, replyShown } from './journal';
import { ideasOf } from './food-week';
import { forCoach } from './balance';

const DAY = 86400000;
const nyDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const back = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) - n * DAY).toISOString().slice(0, 10);
const cents = (n: number) => Math.round(n * 10000) / 10000;
const modelName = (id: string) => CLAUDE_PRICES[id]?.name ?? id;
const PURPOSE: Record<string, string> = { entry: 'Reading entries', sheet: 'Call sheets', compare: 'Comparing models', week: 'Your week' };

/** Settings as this coach may see them: the goal and the notes belong to the designated coach. */
const settingsOut = (s: Settings, user: User) => { const own = owns(user, s); return {
  companion: s.companion, workouts: s.workouts, coachId: s.coachId, weight: s.weight, numbers: s.numbers, showMacros: s.coachNumbers.macros, showCalories: s.coachNumbers.calories, showFiber: s.coachNumbers.fiber, checkIns: s.checkIns, checkInHour: s.checkInHour,
  goal: own ? s.goal : null, goalWeight: own ? s.goalWeight : null, guidance: own ? s.guidance : null, graph: s.graph, goalBand: own ? s.goalBand : null }; };

/** How one client uses it and what it costs, from the log. Counts only: this is what a head coach sees for everyone. */
export async function usageOf(s: Settings, days: number): Promise<CompanionUsage> {
  const id = s.athleteId, today = nyDay(), from = back(today, days - 1), began = s.startedOn && s.startedOn > from ? s.startedOn : s.startedOn ? from : null;
  const since = new Date(Date.parse(`${from}T05:00:00Z`));
  const [entries, events, runs, weights, notes, [size]] = await Promise.all([
    sql`SELECT date::text AS date, at, kind, mode, seconds, question, answer, rating, complete, foods, nutrition FROM journal_entries WHERE athlete_id = ${id} AND date >= ${from}`,
    sql`SELECT at, type, detail FROM journal_events WHERE athlete_id = ${id} AND at >= ${since}`,
    sql`SELECT purpose, model, cost_usd::float8 AS cost, ms, ok FROM ai_runs WHERE athlete_id = ${id} AND at >= ${since}`,
    sql`SELECT 1 FROM journal_weights WHERE athlete_id = ${id} AND date >= ${from}`,
    sql`SELECT reply, outcome FROM journal_notes WHERE athlete_id = ${id} AND kind = 'try' AND created_at >= ${since}`,
    sql`SELECT coalesce(sum(p.bytes), 0)::float8 AS b FROM (SELECT entry_id, bytes FROM journal_photos UNION ALL SELECT entry_id, bytes FROM journal_more_photos) p JOIN journal_entries e ON e.id = p.entry_id WHERE e.athlete_id = ${id}`,
  ]);
  const food = entries.filter((e) => e.kind === 'entry'), wraps = entries.filter((e) => e.kind === 'wrap'), type = (t: string) => events.filter((e) => e.type === t);
  const logged = new Set(food.map((e) => e.date as string)), possible = began ? Math.max(1, Math.round((Date.parse(today) - Date.parse(began)) / DAY) + 1) : 0;
  const foods = food.flatMap((e) => e.foods as Food[]), src = (k: string) => foods.filter((f) => f.source === k).length;
  const spread = food.map((e) => (e.nutrition as Nutrition | null)?.kcal).filter((r): r is { low: number; high: number } => !!r && r.high > 50).map((r) => ((r.high - r.low) / (r.high + r.low)) * 100);
  const emails = type('evening_email_sent'), cost = runs.reduce((a, r) => a + (r.cost as number), 0);
  const med = (xs: number[]) => (xs.length ? Math.round(median(xs)! * 10) / 10 : null);
  const last = food.map((e) => new Date(e.at as string).toISOString()).sort().at(-1) ?? null;
  return {
    possibleDays: possible, daysLogged: logged.size, entries: food.length, photos: food.filter((e) => e.mode === 'photo').length, texts: food.filter((e) => e.mode === 'text').length, usuals: food.filter((e) => e.mode === 'usual').length,
    wraps: wraps.length, completeDays: wraps.filter((w) => w.complete).length, weighIns: weights.length, opens: type('opened').length, medianSeconds: med(food.filter((e) => e.seconds !== null).map((e) => Number(e.seconds))),
    questions: entries.filter((e) => e.question).length, answered: entries.filter((e) => e.question && e.answer).length, corrections: type('corrected').length,
    emails: emails.length, emailsAnswered: emails.filter((m) => entries.some((e) => { const gap = Date.parse(String(new Date(e.at as string).toISOString())) - new Date(m.at as string).getTime(); return gap > 0 && gap < 5 * 3600000; })).length,
    helpful: entries.filter((e) => e.rating === 1).length, notHelpful: entries.filter((e) => e.rating === -1).length, lastEntry: last,
    runs: runs.length, failedRuns: runs.filter((r) => !r.ok).length, medianAiSeconds: med(runs.filter((r) => r.purpose === 'entry' && r.ok).map((r) => (r.ms as number) / 1000)),
    costUsd: cents(cost), monthCostUsd: possible >= 3 ? cents((cost / possible) * 30) : null, costBy: costBy(runs, (r) => PURPOSE[r.purpose as string] ?? (r.purpose as string)),
    sources: { own: src('own'), label: src('label'), usda: src('usda'), guess: src('guess') }, spreadPercent: spread.length ? Math.round(median(spread)!) : null,
    coachReads: type('coach_read').length, triesSent: notes.length, triesAccepted: notes.filter((n) => n.reply === 'yes').length, triesHelped: notes.filter((n) => n.outcome === 'helped').length, photoMb: Math.round(((size!.b as number) / 1048576) * 10) / 10,
  };
}
function costBy(runs: Record<string, any>[], key: (r: Record<string, any>) => string) {
  const m = new Map<string, { key: string; runs: number; costUsd: number }>();
  for (const r of runs) { const k = key(r), x = m.get(k) ?? { key: k, runs: 0, costUsd: 0 }; x.runs++; x.costUsd = cents(x.costUsd + (r.cost as number)); m.set(k, x); }
  return [...m.values()].sort((a, b) => b.costUsd - a.costUsd);
}

export async function aiState() {
  const ai = await aiSettings();
  return { ...ai, models: modelNames(), spending: await spending(false, ai.monthLimitUsd), aiOn: !!getClient(), foodDataOn: foodDataOn(), emailOn: emailEnabled() };
}

const names = async (ids: string[]) => new Map((ids.length ? await sql`SELECT id, name FROM athletes WHERE id IN ${sql(ids)}` : []).map((r) => [r.id as string, r.name as string]));
export async function client(user: User, s: Settings, days: number, name?: Map<string, string>): Promise<CompanionClient> {
  const n = name ?? await names([s.athleteId, ...(s.coachId ? [s.coachId] : [])]), mine = reads(user, s);
  const [open] = mine ? await sql`SELECT count(*)::int AS n FROM journal_alerts WHERE athlete_id = ${s.athleteId} AND handled_at IS NULL` : [];
  const [cost] = await sql`SELECT coalesce(sum(cost_usd), 0)::float8 AS usd FROM ai_runs WHERE athlete_id = ${s.athleteId} AND test = ${s.test} AND at >= date_trunc('month', now())`;
  return { spentUsd: cents(cost!.usd as number), id: s.athleteId, name: n.get(s.athleteId) ?? '', coachName: s.coachId ? n.get(s.coachId) ?? null : null, mine, state: stateOf(s), alerts: (open?.n as number | undefined) ?? 0, startedOn: s.startedOn,
    // That a journal is on hold says something about the client, so only their coach sees it.
    hold: mine && !!s.hold, settings: settingsOut(s, user), usage: await usageOf(s, days) };
}

export async function dashboard(user: User, asked = 30): Promise<CoachCompanion> {
  const days = Math.min(120, Math.max(7, Math.round(asked) || 30));
  await giveToChallenge();
  const [visible, all, team, ai, l] = await Promise.all([visibleAthleteIds(user), allSettings(), coaches(), aiState(), testLimits()]);
  const rows = all.filter((s) => !s.test).filter((s) => s.coachId === user.id || (visible.has(s.athleteId) && s.athleteId !== user.id) || (user.isCoach && s.athleteId === user.id)), ids = rows.map((s) => s.athleteId);
  const people = await sql`SELECT id, name, ${GROWN} AS grown FROM athletes ORDER BY name`;
  const n = new Map(people.map((p) => [p.id as string, p.name as string]));
  const from = back(nyDay(), days - 1), since = new Date(Date.parse(`${from}T05:00:00Z`));
  const runs = ids.length ? await sql`SELECT purpose, model, cost_usd::float8 AS cost, (at AT TIME ZONE 'America/New_York')::date::text AS day FROM ai_runs WHERE athlete_id IN ${sql(ids)} AND at >= ${since}` : [];
  const entries = ids.length ? await sql`SELECT date::text AS day, count(*)::int AS n FROM journal_entries WHERE athlete_id IN ${sql(ids)} AND kind = 'entry' AND date >= ${from} GROUP BY date` : [];
  return {
    clients: (await Promise.all(rows.map((s) => client(user, s, days, n)))).sort((a, b) => b.alerts - a.alerts || Number(b.state === 'on') - Number(a.state === 'on') || a.name.localeCompare(b.name)),
    people: people.filter((p) => visible.has(p.id as string) || user.id === p.id || all.some((s) => s.athleteId === p.id && owns(user, s))).map((p) => {
      const s = all.find((x) => x.athleteId === p.id) ?? null, state = stateOf(s);
      // That someone waits for a talk, or that a health answer closed it, is only for the people who read their journal.
      return { id: p.id as string, name: p.name as string, food: foodOf(s), workouts: s?.workouts ?? true, state: s?.test && !owns(user, s) ? (state === 'waiting' ? 'on' as const : state === 'closed' ? 'start' as const : state) : state,
        under18: p.grown === false ? 'known' as const : p.grown === null && s?.adult === false ? 'said' as const : null };
    }),
    readers: [l.coachId, l.backupId].filter((x): x is string => !!x).map((id) => ({ id, name: n.get(id) ?? '' })), coaches: team, canSetUp: user.isCoach, days, ai,
    daily: Array.from({ length: days }, (_, i) => back(nyDay(), days - 1 - i)).map((date) => ({ date, entries: (entries.find((e) => e.day === date)?.n as number | undefined) ?? 0, costUsd: cents(runs.filter((r) => r.day === date).reduce((a, r) => a + (r.cost as number), 0)) })),
    costBy: costBy(runs, (r) => PURPOSE[r.purpose as string] ?? (r.purpose as string)), costByModel: costBy(runs, (r) => modelName(r.model as string)),
  };
}

// ---------- one journal ----------

const foodOut = (f: Food) => { const n = foodNutrition(f); return { name: f.name, amount: f.amount, source: f.source, grams: roundRange({ low: f.gramsLow, high: f.gramsHigh }, 5), kcal: roundRange(n.kcal, 10), protein: roundRange(n.protein) }; };
const readingOut = (r: { model: string | null; title: string | null; foods: Food[]; nutrition: Nutrition | null; reply: string | null; question: string | null; noteForCoach: string | null; costUsd: number | null; seconds: number | null }): CoachJournalReading => ({
  model: r.model ? modelName(r.model) : '', title: r.title, foods: r.foods.map(foodOut), totals: r.nutrition ? roundNutrition(r.nutrition) : null, reply: r.reply, question: r.question, noteForCoach: r.noteForCoach, costUsd: r.costUsd === null ? null : cents(r.costUsd), seconds: r.seconds === null ? null : Math.round(r.seconds * 10) / 10 });

const HEALTH: [keyof Health, string][] = [['pregnant', 'Pregnant or breastfeeding'], ['eatingDisorder', 'Eating disorder, now or before'], ['diabetes', 'Diabetes, or medication for blood sugar or appetite'], ['kidney', 'Kidney disease']];
const sheetOut = (r: Record<string, any>): CoachJournalSheet => ({ id: r.id, createdAt: new Date(r.created_at).toISOString(), fromDay: r.from_day, toDay: r.to_day, model: modelName(r.model), ...(r.content as Sheet) });

/** The log in words. */
function said(type: string, d: Record<string, any>): string {
  const on = (v: unknown) => (v ? 'on' : 'off');
  switch (type) {
    case 'opened': return 'Opened the journal';
    case 'agreed': return 'Agreed to start';
    case 'entry': return `Added ${d.mode === 'photo' ? (d.photos ? `${d.photos} photos` : 'a photo') : d.mode === 'usual' ? 'a usual food' : 'an entry'}${d.seconds ? ` in ${Math.round(d.seconds)} s` : ''}`;
    case 'answered': return 'Answered the question';
    case 'skipped': return 'Skipped the question';
    case 'corrected': return 'Corrected an entry';
    case 'deleted': return 'Deleted an entry';
    case 'rated': return d.rating === 1 ? 'Marked a reply as helpful' : d.rating === -1 ? 'Marked a reply as not helpful' : 'Took back a rating';
    case 'wrapped': return `Evening wrap-up${d.complete ? ', day complete' : ''}`;
    case 'weighed': return 'Added a weight';
    case 'weight_removed': return 'Removed a weight';
    case 'numbers': return 'on' in d ? `Turned protein and fiber ${on(d.on)}` : Object.entries(d).map(([k, v], i) => `${i ? '' : 'Turned '}${k} ${on(v)}`).join(', ');
    case 'macros_in': return `Chose macros in ${d.in}`;
    case 'evening_email': return `Turned the evening email ${on(d.on)}`;
    case 'graph_colors': return `Chose the ${d.colors === 'cream' ? 'cream' : 'green'} middle for the graph`;
    case 'note_answered': return `Answered what you sent: ${d.answer}`;
    case 'outcome': return `Said how it went: ${String(d.answer).replace('_', ' ')}`;
    case 'food': return d.food === 'off' ? 'Turned Food off' : d.challenge ? 'Got Food Assistant with the challenge' : 'Food Assistant turned on';
    case 'not_yet': return 'Gave a health answer that is not for this version';
    case 'adult': return 'Said they are 18 or older';
    case 'under18': return 'Said they are under 18';
    case 'paused': return 'Paused the food assistant';
    case 'unpaused': return 'Started the food assistant again';
    case 'goal': return `${d.by ? 'Changed their goal' : 'Chose a goal'}: ${{ lose: 'lose body fat slowly', stay: 'stay', gain: 'gain slowly' }[String(d.goal)] ?? d.goal}`;
    case 'goal_moved': return 'Goal moved to "stay": weight is low for the height';
    case 'low_weight': return 'Weight is low for the height: the goal now means eating about even';
    case 'free_until': return d.until ? `Free until ${d.until}` : 'Free until the date for everyone';
    case 'week': return 'Wrote "Your week"';
    case 'week_failed': return `"Your week" could not be written: ${d.problem}`;
    case 'week_idea': return d.answer === 'no' ? 'Wanted neither idea of the week' : 'Will try an idea of the week';
    case 'avoid': return "Changed what they don't eat";
    case 'goal_weight': return 'Changed their goal weight';
    case 'goal_reached': return 'Reached their goal weight: the goal is now "stay"';
    case 'warned': return 'Sent a warning';
    case 'switched_off': return 'Switched the assistant off';
    case 'week_answer': return 'Said what got in the way this week';
    case 'week_switch': return `Turned "Your week" ${on(d.on)}`;
    case 'erased': return 'Deleted the whole journal';
    case 'read': return `Read an entry (${modelName(String(d.model))}, ${d.seconds} s)${d.asked ? ' and asked a question' : ''}`;
    case 'not_read': return `Couldn't read an entry: ${d.problem}`;
    case 'reply_held_back': return `A reply was held back (${d.why})`;
    case 'alert': return `Alert: ${alertLabel(String(d.kind))}`;
    case 'evening_email_sent': return 'Sent the evening email';
    case 'coach_read': return 'Opened this journal';
    case 'comment': return 'Wrote on an entry';
    case 'sent': return `Sent: ${d.kind === 'try' ? 'something to try' : d.kind === 'agreed' ? 'what you agreed' : 'a message'}`;
    case 'note_closed': return 'Closed something sent earlier';
    case 'sheet': return 'Prepared a call sheet';
    case 'sheet_failed': return 'The call sheet could not be written';
    case 'compared': return 'Compared two models on an entry';
    case 'alert_closed': return 'Closed an alert';
    case 'resumed': return 'Let the Companion answer again';
    case 'settings': return `Changed settings: ${Object.entries(d).filter(([k]) => k !== 'by').map(([k, v]) => `${k.replaceAll('_', ' ')} ${typeof v === 'boolean' ? on(v) : v}`).join(', ')}`;
    default: return type.replaceAll('_', ' ');
  }
}

const preparing = new Set<string>();
const sheetProblem = new Map<string, string>();

export async function journal(user: User, athleteId: string, asked = 14): Promise<CoachJournal> {
  const s = await mustRead(user, athleteId), days = Math.min(120, Math.max(1, Math.round(asked) || 14)), from = back(nyDay(), days - 1);
  // One line in the log per half hour of reading, not one per refresh.
  if (!(await sql`SELECT 1 FROM journal_events WHERE athlete_id = ${athleteId} AND type = 'coach_read' AND at > now() - interval '30 minutes'`).length) await log(athleteId, 'coach', 'coach_read');
  const [[a], entries, costs, weights, notes, sheets, alerts, events, usage, balance, weeks, readers] = await Promise.all([
    sql`SELECT id, name, units, language, (SELECT count(*)::int FROM journal_events WHERE athlete_id = ${athleteId} AND type = 'warned') AS warnings,
        (SELECT CASE WHEN status = 'failed' THEN 'failed' WHEN status = 'making' AND started_at > now() - interval '3 minutes' THEN 'now' END FROM journal_weeks WHERE athlete_id = ${athleteId} ORDER BY week DESC LIMIT 1) AS writing FROM athletes WHERE id = ${athleteId}`,
    sql`SELECT e.*, e.date::text AS day, ${PHOTO_COUNT} FROM journal_entries e WHERE e.athlete_id = ${athleteId} AND e.date >= ${from} ORDER BY e.date DESC, e.at`,
    sql`SELECT entry_id, sum(cost_usd)::float8 AS cost, max(ms) FILTER (WHERE ok) AS ms FROM ai_runs WHERE athlete_id = ${athleteId} AND purpose = 'entry' AND entry_id IS NOT NULL GROUP BY entry_id`,
    sql`SELECT date::text AS date, value::float8 AS value FROM journal_weights WHERE athlete_id = ${athleteId} AND unit = (SELECT units FROM athletes WHERE id = ${athleteId}) ORDER BY date`,
    sql`SELECT * FROM journal_notes WHERE athlete_id = ${athleteId} ORDER BY (closed_at IS NULL) DESC, created_at DESC LIMIT 30`,
    sql`SELECT id, created_at, from_day::text AS from_day, to_day::text AS to_day, content, model FROM journal_sheets WHERE athlete_id = ${athleteId} ORDER BY created_at DESC LIMIT 6`,
    sql`SELECT * FROM journal_alerts WHERE athlete_id = ${athleteId} ORDER BY (handled_at IS NULL) DESC, created_at DESC LIMIT 30`,
    sql`SELECT at, actor, type, detail FROM journal_events WHERE athlete_id = ${athleteId} ORDER BY at DESC LIMIT 300`,
    usageOf(s, days),
    forCoach(s),
    s.test ? sql`SELECT id, week::text AS week, well, stands_out, why, idea, idea2, idea_reply, blocker FROM journal_weeks WHERE athlete_id = ${athleteId} AND status = 'done' ORDER BY week DESC LIMIT 12` : [],
    s.test ? names([s.coachId, s.backupId].filter((x): x is string => !!x)) : null,
  ]);
  const cost = new Map(costs.map((c) => [c.entry_id as string, c]));
  const byDay = new Map<string, Record<string, any>[]>();
  for (const e of entries) byDay.set(e.day as string, [...(byDay.get(e.day as string) ?? []), e]);
  const ws = weights.map((w) => ({ date: w.date as string, value: w.value as number })), t = weightTrend(ws, nyDay());
  return {
    client: { id: a!.id as string, name: a!.name as string, units: a!.units as string }, settings: settingsOut(s, user), consentAt: s.consentAt, hold: !!s.hold, holdLabel: s.hold ? alertLabel(s.hold) : null,
    warnings: a!.warnings as number, draft: warningDraft(shownName(a!.name, a!.language === 'ru'), a!.language === 'ru' ? 'ru' : 'en'), assistantOff: s.hold === SWITCHED_OFF,
    health: s.health ? [...HEALTH.filter(([k]) => s.health![k]).map(([k, l]) => (k === 'diabetes' && s.test ? (s.health!.insulin ? 'Diabetes, with insulin or pills (or not sure)' : 'Diabetes, no insulin or pills') : l)), ...(s.health.allergies ? [`Doesn't eat: ${s.health.allergies}`] : [])] : [],
    days: [...byDay].map(([date, es]) => { const sum = addNutrition(es.map((e) => e.nutrition as Nutrition | null).filter((n): n is Nutrition => !!n)); return { date, complete: es.some((e) => e.complete), totals: sum ? roundNutrition(sum) : null,
      entries: es.map((e) => ({ id: e.id as string, kind: e.kind, at: new Date(e.at).toISOString(), body: e.body as string, photos: e.photos as number, status: e.status as string, isFood: !!e.is_food,
        reading: readingOut({ model: e.model ?? null, title: e.title ?? null, foods: e.foods as Food[], nutrition: e.nutrition as Nutrition | null, reply: replyShown(e), question: e.question ?? null, noteForCoach: e.note_for_coach ?? null, costUsd: (cost.get(e.id)?.cost as number | undefined) ?? null, seconds: cost.get(e.id)?.ms ? Number(cost.get(e.id)!.ms) / 1000 : null }),
        answer: e.answer ?? null, rating: e.rating ?? null, safety: e.safety ? alertLabel(e.safety as string) : null, coachNote: e.coach_note ?? null, wrap: (e.wrap as JournalWrap | null) ?? null, complete: !!e.complete,
        compare: e.compare ? readingOut({ ...(e.compare as Reading), ...(e.is_food ? { reply: null } : {}) }) : null })) }; }),
    weights: ws, trend: t ? { perWeek: t.perWeek, change: t.change, days: t.days, latest: t.latest } : null, notes: notes.map(noteOut), sheets: sheets.map(sheetOut), preparing: preparing.has(athleteId), sheetProblem: sheetProblem.get(athleteId) ?? null,
    alerts: alerts.map((x) => ({ id: x.id as string, misuse: isMisuse(x.kind), kind: x.kind as string, label: alertLabel(x.kind as string), level: alertLevel(x.kind as string), detail: (x.detail as string | null) ?? null, createdAt: new Date(x.created_at as string).toISOString(), emailed: !!x.emailed_at,
      handledAt: x.handled_at ? new Date(x.handled_at as string).toISOString() : null, handledNote: (x.handled_note as string | null) ?? null, entryId: (x.entry_id as string | null) ?? null })),
    log: events.map((e) => ({ at: new Date(e.at as string).toISOString(), actor: e.actor as string, text: said(e.type as string, e.detail as Record<string, any>) })), usage, balance,
    test: s.test ? { readers: [...readers!].map(([id, name]) => ({ id, name })), backup: s.backupId === user.id, state: stateOf(s), heightCm: s.heightCm, until: s.endsOn!, ownUntil: !!s.freeUntil, writing: (a!.writing as 'now' | 'failed' | null) ?? null,
      weeks: [...weeks].map((w) => ({ id: w.id as string, week: w.week as string, well: w.well as string, standsOut: (w.stands_out as string | null) ?? null, why: (w.why as string | null) ?? null, ideas: ideasOf(w), ideaReply: (w.idea_reply as string | null) ?? null, blocker: (w.blocker as string | null) ?? null })) } : null,
  };
}

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
export async function photo(user: User, id: string, n = 0): Promise<Buffer> {
  if (!UUID.test(id)) throw new InputError('Photo not found.', 404);
  const [e] = await sql`SELECT athlete_id FROM journal_entries WHERE id = ${id}`;
  if (!e) throw new InputError('Photo not found.', 404);
  await mustRead(user, e.athlete_id as string);
  const p = await photoAt(id, n);
  if (!p) throw new InputError('Photo not found.', 404);
  return Buffer.from(p, 'base64');
}

export async function action(user: User, i: CoachJournalActionInput): Promise<{ ok: true }> {
  const s = await mustRead(user, i.athleteId), text = (i.text ?? '').trim().slice(0, 1500), id = i.id && UUID.test(i.id) ? i.id : null;
  const need = () => { if (!id) throw new InputError('Choose an entry.'); return id; };
  switch (i.action) {
    case 'comment':
      await sql`UPDATE journal_entries SET coach_note = ${text || null}, coach_note_at = now() WHERE id = ${need()} AND athlete_id = ${i.athleteId}`;
      await log(i.athleteId, 'coach', 'comment'); break;
    case 'send':
      if (!text) throw new InputError('Write something first.');
      await sql`INSERT INTO journal_notes (athlete_id, kind, body, from_ai, created_by) VALUES (${i.athleteId}, ${i.kind ?? 'message'}, ${text}, ${!!i.fromAi}, ${user.id})`;
      await log(i.athleteId, 'coach', 'sent', { kind: i.kind ?? 'message', fromAi: !!i.fromAi }); break;
    case 'closeNote':
      await sql`UPDATE journal_notes SET closed_at = now() WHERE id = ${need()} AND athlete_id = ${i.athleteId}`;
      await log(i.athleteId, 'coach', 'note_closed'); break;
    case 'closeAlert':
      if (!text) throw new InputError('Write in a few words what you did.');
      await sql`UPDATE journal_alerts SET handled_at = now(), handled_by = ${user.id}, handled_note = ${text.slice(0, 500)} WHERE id = ${need()} AND athlete_id = ${i.athleteId} AND handled_at IS NULL`;
      await log(i.athleteId, 'coach', 'alert_closed'); break;
    case 'resume':
      if ((await sql`SELECT 1 FROM journal_alerts WHERE athlete_id = ${i.athleteId} AND handled_at IS NULL AND kind NOT IN ${sql(MISUSE)}`).length) throw new InputError('Close the open alerts first, with a note on what you did.');
      await sql`UPDATE companion_settings SET hold = NULL WHERE athlete_id = ${i.athleteId}`;
      await log(i.athleteId, 'coach', 'resumed'); break;
    case 'talked':
      // One button for the call: everything open is closed with the note, and the assistant answers again.
      await sql.begin(async (tx) => {
        await tx`UPDATE journal_alerts SET handled_at = now(), handled_by = ${user.id}, handled_note = ${text.slice(0, 500) || 'We talked'} WHERE athlete_id = ${i.athleteId} AND handled_at IS NULL AND kind NOT IN ${tx(MISUSE)}`;
        // An assistant that was switched off after a warning has its own way back.
        await tx`UPDATE companion_settings SET hold = NULL WHERE athlete_id = ${i.athleteId} AND hold IS DISTINCT FROM ${SWITCHED_OFF}`;
      });
      await log(i.athleteId, 'coach', 'alert_closed'); await log(i.athleteId, 'coach', 'resumed'); break;
    case 'warn':
    case 'switchOff': {
      // Messages that don't belong here (decision 0060): a warning in the coach's words, or the assistant off. Both close what is flagged.
      if (i.action === 'warn' && !text) throw new InputError('Write the warning first.');
      await sql.begin(async (tx) => {
        if (text) await tx`INSERT INTO journal_notes (athlete_id, kind, body, created_by) VALUES (${i.athleteId}, 'message', ${text}, ${user.id})`;
        await tx`UPDATE journal_alerts SET handled_at = now(), handled_by = ${user.id}, handled_note = ${i.action === 'warn' ? 'Sent a warning' : 'Switched the assistant off'} WHERE athlete_id = ${i.athleteId} AND handled_at IS NULL AND kind IN ${tx(MISUSE)}`;
        // A safety pause stays what it is: it already keeps the assistant quiet, and the coach should talk with them first.
        if (i.action === 'switchOff') await tx`UPDATE companion_settings SET hold = coalesce(hold, ${SWITCHED_OFF}) WHERE athlete_id = ${i.athleteId}`;
      });
      await log(i.athleteId, 'coach', i.action === 'warn' ? 'warned' : 'switched_off'); break;
    }
    case 'readAgain': {
      if (s.hold) throw new InputError('The Companion is paused for this client.');
      await sql`UPDATE journal_entries SET status = 'pending' WHERE id = ${need()} AND athlete_id = ${i.athleteId} AND status = 'failed'`;
      await read(need()); break;
    }
    case 'compare': {
      const [e] = await sql`SELECT e.*, e.date::text AS day FROM journal_entries e WHERE e.id = ${need()} AND e.athlete_id = ${i.athleteId}`;
      if (!e || !e.model) throw new InputError('This entry has not been read by the Companion.');
      const other = MODELS.find((m) => m !== e.model)!;
      const { reading, problem } = await readWith(other, 'compare', s, { id: e.id as string, date: e.day as string, at: e.at as string, body: e.body as string, question: e.question as string | null, answer: (e.answer as string | null) || null, photos: await photosOf(e.id as string), kind: e.kind as string });
      if (!reading) throw new InputError(`The other model didn't answer (${problem}). Try again.`, 502);
      await sql`UPDATE journal_entries SET compare = ${sql.json(reading as never)} WHERE id = ${e.id}`;
      await log(i.athleteId, 'coach', 'compared', { with: other }); break;
    }
    case 'sheet': {
      if (!getClient()) throw new InputError('Claude is not set up on the server (ANTHROPIC_API_KEY).', 503);
      if (await limitReached(s)) throw new InputError(`This month's spending limit is reached. Raise it in Food, Settings.`, 409);
      if (preparing.has(i.athleteId)) break;
      const to = nyDay(), from = back(to, Math.min(60, Math.max(3, i.days ?? 14)) - 1);
      preparing.add(i.athleteId); sheetProblem.delete(i.athleteId);
      // A minute or two: the page keeps asking until it's there.
      void sheet(s, from, to).then(async (r) => {
        if (!r) { sheetProblem.set(i.athleteId, "The call sheet couldn't be written. Try again in a minute."); await log(i.athleteId, 'companion', 'sheet_failed'); return; }
        await sql`INSERT INTO journal_sheets (athlete_id, from_day, to_day, content, model) VALUES (${i.athleteId}, ${from}, ${to}, ${sql.json(r.sheet as never)}, ${r.model})`;
        await log(i.athleteId, 'companion', 'sheet', { from, to });
      }).catch((err) => { sheetProblem.set(i.athleteId, "The call sheet couldn't be written. Try again in a minute."); logger.error({ err: String(err) }, 'call sheet failed'); }).finally(() => preparing.delete(i.athleteId));
      break;
    }
  }
  return { ok: true };
}
