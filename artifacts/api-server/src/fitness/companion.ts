/**
 * Food Journal Companion: who has it, who reads it, and what is switched on (decision 0055).
 *
 * - No row in companion_settings = the app exactly as before: workouts on, no Journal. Nothing here touches anyone else.
 * - Only the designated coach reads a journal, and only after the client agreed to that coach by name. A head coach can
 *   set the switches and see usage and cost for everyone, never the words, photos, numbers or alerts of a journal.
 * - Everyone has one Food choice (decision 0063): off, Food Assistant (`test`) or 1:1 coaching. Food Assistant has two
 *   readers, the coach and the backup, both agreed to by name, and its own spending limit. Its rules are in food-test.ts.
 * - Food Assistant is for adults (decision 0065): someone known to be under 18 can't have it, someone we don't know is asked.
 * - All of this is checked here, on the server, not on the screens.
 */
import { consoleUrl } from './console-url';
import { sql } from '@workspace/fitness-db';
import { NO_NUMBERS, CLAUDE_PRICES, MISUSE_LABEL, SAFETY_LABEL, SAFETY_LEVEL, SWITCHED_OFF, emailsAbout, holdsCompanion, isMisuse, localClock, spendingAhead, type GoalBand, type MisuseKind, type NumbersPick, type NumbersSetting, type SafetyKind, type SafetyLevel, type SpendingLevel } from '@workspace/fitness-core';
import type { User } from './accounts';
import { InputError } from './logging';
import { coachesAthlete } from './data';
import { sendEmail } from './email';
import { logger } from '../lib/logger';

/** 2 (December 2026): the first screen also names the weight that Claude gets. Whoever agreed to an earlier text is asked again. */
export const CONSENT_VERSION = 2;
/** The wording of the members' version, counted on its own. 2: keep it about food and friendly, or a coach can switch the assistant off. */
export const TEST_CONSENT_VERSION = 2;
export const DEFAULT_MODEL = 'claude-opus-5-6';
export const MODELS = ['claude-opus-5-6', 'claude-sonnet-5-6'];
export const DEFAULT_MONTH_LIMIT = 75;

export interface Settings {
  athleteId: string; companion: boolean; workouts: boolean; coachId: string | null; weight: boolean; numbers: NumbersSetting;
  /** What the coach ticked, what the person switched on, grams or percent, and whether they have read that these are estimates. */
  coachNumbers: NumbersPick; ownNumbers: NumbersPick; macrosIn: 'grams' | 'percent'; numbersNoted: boolean;
  checkIns: boolean; checkInHour: number; checkInsChoice: boolean; goal: string | null; goalWeight: number | null; guidance: string | null; timeZone: string;
  graph: 'client' | 'coach'; goalBand: GoalBand | null; graphColors: 'green' | 'cream';
  consentAt: string | null; consentVersion: number | null; consentCoachId: string | null; health: Health | null; startedOn: string | null; hold: string | null;
  /** Food Assistant: the second reader, the last free day (their own or everyone's), height, and their own pause. */
  test: boolean; backupId: string | null; consentBackupId: string | null; freeUntil: string | null; endsOn: string | null; heightCm: number | null; weekOn: boolean; paused: boolean;
  /** 18 or older: from the birth date when we have one, otherwise their own answer. Null = not known, so Food Assistant asks. */
  adult: boolean | null;
  /** The birth date itself says it, so their answer doesn't count. */
  ageKnown: boolean;
}
export interface Health { pregnant: boolean; eatingDisorder: boolean; diabetes: boolean; kidney: boolean; allergies: string; insulin?: boolean }
/** Only Food Assistant can be closed (a health answer that isn't for this version), paused by the person, or ended. */
export type State = 'off' | 'start' | 'waiting' | 'on' | 'closed' | 'paused' | 'ended';
/** The hold of someone whose health answer isn't for Food Assistant. Which answer it was is not kept. */
export const NOT_YET = 'not_yet';
export const DEFAULT_TEST_UNTIL = '2027-01-31';
/** From a row of athletes: 18 or older, or null when that isn't certain. With only a birth year, the year of the 18th birthday isn't certain. */
export const GROWN = sql`CASE WHEN birth_date IS NOT NULL THEN birth_date <= (now() AT TIME ZONE 'America/New_York')::date - interval '18 years'
  WHEN extract(year FROM now() AT TIME ZONE 'America/New_York') - birth_year > 18 THEN true WHEN extract(year FROM now() AT TIME ZONE 'America/New_York') - birth_year < 18 THEN false END`;

/**
 * The numbers as saved, or, for someone last saved before decision 0069, what they saw then: 'on' and their own yes stood
 * for protein (now macros) and fiber, and calories were a separate switch of the coach.
 */
function numbersOf(r: Record<string, any>): Pick<Settings, 'numbers' | 'coachNumbers' | 'ownNumbers'> {
  const old = r.show_macros === null, calories = !!r.show_calories, on = r.numbers === 'on';
  return {
    numbers: old && r.numbers === 'off' && calories ? 'on' : r.numbers,
    coachNumbers: old ? { macros: on, calories, fiber: on } : { macros: !!r.show_macros, calories, fiber: !!r.show_fiber },
    ownNumbers: r.my_macros === null ? { macros: !!r.numbers_choice, calories: old && r.numbers === 'client' && calories, fiber: !!r.numbers_choice } : { macros: !!r.my_macros, calories: !!r.my_calories, fiber: !!r.my_fiber },
  };
}
/** All of it is saved together, so that nothing is read the older way afterwards. */
export const numbersCols = (n: Pick<Settings, 'numbers' | 'coachNumbers' | 'ownNumbers'>) => ({
  numbers: n.numbers, show_macros: n.coachNumbers.macros, show_calories: n.coachNumbers.calories, show_fiber: n.coachNumbers.fiber,
  my_macros: n.ownNumbers.macros, my_calories: n.ownNumbers.calories, my_fiber: n.ownNumbers.fiber, numbers_choice: n.ownNumbers.macros || n.ownNumbers.fiber,
});

const toSettings = (r: Record<string, any>): Settings => ({
  athleteId: r.athlete_id, companion: r.companion, workouts: r.workouts, coachId: r.coach_id ?? null, weight: r.weight, ...numbersOf(r), macrosIn: r.macros_in, numbersNoted: r.numbers_noted,
  checkIns: r.check_ins, checkInHour: r.check_in_hour, checkInsChoice: r.check_ins_choice, goal: r.goal ?? null, goalWeight: r.goal_weight ?? null, guidance: r.guidance ?? null, timeZone: r.time_zone,
  graph: r.graph, goalBand: r.goal_band ?? null, graphColors: r.graph_colors,
  consentAt: r.consent_at ? new Date(r.consent_at).toISOString() : null, consentVersion: r.consent_version ?? null, consentCoachId: r.consent_coach_id ?? null, health: r.health ?? null, startedOn: r.started_on ?? null, hold: r.hold ?? null,
  test: r.test, backupId: r.backup_id ?? null, consentBackupId: r.consent_backup_id ?? null, freeUntil: r.free_until ?? null, endsOn: r.ends_on ?? null, heightCm: r.height_cm ?? null, weekOn: r.week_on, paused: !!r.paused_at,
  adult: r.grown ?? r.adult ?? null, ageKnown: r.grown !== null,
});
const COLS = sql`athlete_id, companion, workouts, coach_id, weight, numbers, numbers_choice, show_macros, show_calories, show_fiber, my_macros, my_calories, my_fiber, macros_in, numbers_noted, check_ins, check_in_hour, check_ins_choice, goal, goal_weight::float8 AS goal_weight, guidance,
  graph, goal_band, graph_colors, time_zone, consent_at, consent_version, consent_coach_id, health, started_on::text AS started_on, hold,
  test, backup_id, consent_backup_id, free_until::text AS free_until, height_cm::float8 AS height_cm, week_on, paused_at, adult, (SELECT ${GROWN} FROM athletes WHERE athletes.id = companion_settings.athlete_id) AS grown,
  CASE WHEN test THEN coalesce(free_until::text, (SELECT value FROM app_meta WHERE key = 'food_test_until'), ${DEFAULT_TEST_UNTIL}) END AS ends_on`;

export async function settingsOf(athleteId: string): Promise<Settings | null> {
  const [r] = await sql`SELECT ${COLS} FROM companion_settings WHERE athlete_id = ${athleteId}`;
  return r ? toSettings(r) : null;
}
/** Everyone's, without the archived: no emails, no cost, not in the coach's lists. */
export const allSettings = async () => (await sql`SELECT ${COLS} FROM companion_settings WHERE athlete_id NOT IN (SELECT id FROM athletes WHERE archived_at IS NOT NULL)`).map(toSettings);

const agreed = (s: Settings) => !!s.consentAt && s.consentCoachId === s.coachId && s.consentBackupId === s.backupId && (s.consentVersion ?? 0) >= TEST_CONSENT_VERSION;
/** They started before we asked for the age: that one question, and then they go on where they were. */
export const onlyAge = (s: Settings) => s.test && s.adult === null && agreed(s);
export function stateOf(s: Settings | null, now = new Date()): State {
  if (!s?.companion || !s.coachId) return 'off';
  if (s.test) {
    // Someone who never started has nothing to come back to, so for them it is simply gone.
    if (s.endsOn && localClock(now, s.timeZone).date > s.endsOn) return s.startedOn ? 'ended' : 'off';
    // Known to be under 18: no Food at all. Said so themselves: a word on why first, and a way back after a slip.
    if (s.adult === false) return s.ageKnown ? 'off' : 'closed';
    if (s.hold === NOT_YET) return 'closed';
    if (!agreed(s) || s.adult === null) return 'start';
    return s.hold === 'start' ? 'waiting' : s.paused ? 'paused' : 'on';
  }
  if (!s.consentAt || s.consentCoachId !== s.coachId || (s.consentVersion ?? 0) < CONSENT_VERSION) return 'start';
  return s.hold === 'start' ? 'waiting' : 'on';
}
/** What the phone needs to know. Never fails the sign-in: without the tables, everyone has the app as before. */
export async function featuresOf(athleteId: string): Promise<{ journal: boolean; workouts: boolean; foodOffer: 'card' | null }> {
  const s = await settingsOf(athleteId).then(async (x) => (neverChosen(x) && (await giveToChallenge(athleteId)) ? settingsOf(athleteId) : x)).catch((e) => { logger.error({ err: String(e) }, 'Companion settings not readable'); return null; });
  const state = stateOf(s);
  return { journal: state !== 'off', workouts: s?.workouts ?? true, foodOffer: s?.test && state === 'start' && !onlyAge(s) && !(await cardClosed(athleteId)) ? 'card' : null };
}
/** The card on Today that says Food Assistant is there. "Not now" closes the card; the Food tab stays. */
const cardClosed = async (athleteId: string) => !!(await sql`SELECT 1 FROM companion_offers WHERE athlete_id = ${athleteId} AND dismissed_at IS NOT NULL`).length;

// ---------- a whole challenge at once ----------

/** No coach ever chose anything about Food for them. Someone turned off keeps their coach, so a challenge doesn't turn them on again. */
export const neverChosen = (s: Settings | null) => !s || (!s.companion && !s.coachId);
const nyDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
export async function foodChallenges(): Promise<string[]> {
  return ((await sql`SELECT value FROM app_meta WHERE key = 'food_challenges'`)[0]?.value as string | undefined)?.split(',').filter(Boolean) ?? [];
}
/** Gives Food Assistant to everyone in the challenges that have it, or to one of them who just joined. Nothing is collected or spent until they agree. */
export async function giveToChallenge(athleteId?: string): Promise<number> {
  const ids = await foodChallenges();
  if (!ids.length) return 0;
  const l = await testLimits();
  if (!l.coachId || nyDay() > l.until) return 0;
  const given = await sql`INSERT INTO companion_settings (athlete_id, companion, test, coach_id, backup_id)
    SELECT DISTINCT a.id, true, true, ${l.coachId}, CASE WHEN a.id = ${l.backupId} THEN NULL ELSE ${l.backupId} END
      FROM challenge_members m JOIN challenges c ON c.id = m.challenge_id JOIN athletes a ON a.id = m.athlete_id
      WHERE c.id::text IN ${sql(ids)} AND c.ends >= ${nyDay()} AND NOT a.is_coach AND a.id <> ${l.coachId} AND (${GROWN}) IS NOT FALSE ${athleteId ? sql`AND a.id = ${athleteId}` : sql``}
    ON CONFLICT (athlete_id) DO UPDATE SET companion = true, test = true, coach_id = EXCLUDED.coach_id, backup_id = EXCLUDED.backup_id, updated_at = now() WHERE NOT companion_settings.companion AND companion_settings.coach_id IS NULL AND companion_settings.adult IS NOT FALSE
    RETURNING athlete_id`;
  for (const g of given) await log(g.athlete_id as string, 'system', 'food', { food: 'assistant', challenge: true });
  return given.length;
}
/** On: everyone in it has Food Assistant, and whoever joins later. Off: it goes away again for those who have not started; whoever started goes on. */
export async function setFoodChallenge(challengeId: string, on: boolean) {
  const ids = (await foodChallenges()).filter((x) => x !== challengeId);
  await sql`INSERT INTO app_meta (key, value) VALUES ('food_challenges', ${[...ids, ...(on ? [challengeId] : [])].join(',')}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  if (on) { await giveToChallenge(); return; }
  const back = await sql`UPDATE companion_settings s SET companion = false, test = false, coach_id = NULL, backup_id = NULL, updated_at = now()
    WHERE s.test AND s.companion AND s.started_on IS NULL AND EXISTS (SELECT 1 FROM challenge_members m WHERE m.athlete_id = s.athlete_id AND m.challenge_id::text = ${challengeId})
      AND NOT EXISTS (SELECT 1 FROM companion_offers o WHERE o.athlete_id = s.athlete_id AND o.invited) ${ids.length ? sql`AND NOT EXISTS (SELECT 1 FROM challenge_members m WHERE m.athlete_id = s.athlete_id AND m.challenge_id::text IN ${sql(ids)})` : sql``} RETURNING athlete_id`;
  for (const b of back) await log(b.athlete_id as string, 'system', 'food', { food: 'off', challenge: true });
}

/** People whose coach turned the workouts off. */
export async function withoutWorkouts(): Promise<Set<string>> {
  return new Set((await sql`SELECT athlete_id FROM companion_settings WHERE NOT workouts`.catch(() => [])).map((r) => r.athlete_id as string));
}

/** The designated coach the client agreed to: the only person who may read the journal. In Food Assistant also the backup, agreed to as well. */
export const reads = (coach: { id: string }, s: Settings | null) => !!s && ((s.coachId === coach.id && s.consentCoachId === coach.id) || (s.test && s.backupId === coach.id && s.consentBackupId === coach.id));
/** Whose client this is, agreed or not yet: they write the goal and the notes. */
export const owns = (user: { id: string }, s: Settings | null) => !!s && (s.coachId === user.id || (s.test && s.backupId === user.id));
export async function mustRead(coach: User, athleteId: string): Promise<Settings> {
  const s = await settingsOf(athleteId);
  if (!s || !reads(coach, s)) throw new InputError("Only this client's own coach can open their food journal, after the client has agreed.", 403);
  return s;
}

/** The log. Never the words of an entry, only what happened. */
export async function log(athleteId: string, actor: 'client' | 'coach' | 'companion' | 'system', type: string, detail: Record<string, unknown> = {}) {
  await sql`INSERT INTO journal_events (athlete_id, actor, type, detail) VALUES (${athleteId}, ${actor}, ${type}, ${sql.json(detail as never)})`;
}

// ---------- the coach's switches ----------

/** The one Food choice of a person. */
export type Food = 'off' | 'assistant' | 'coaching';
/** Someone under 18 counts as off, so that a coach can choose again after a slip. */
export const foodOf = (s: Settings | null): Food => (!s?.companion || (s.test && s.adult === false) ? 'off' : s.test ? 'assistant' : 'coaching');

export interface SettingsInput {
  athleteId: string; food?: Food; workouts?: boolean; coachId?: string; weight?: boolean; numbers?: NumbersSetting; showMacros?: boolean; showCalories?: boolean; showFiber?: boolean; checkIns?: boolean; checkInHour?: number;
  goal?: string | null; goalWeight?: number | null; guidance?: string | null; graph?: 'client' | 'coach'; goalBand?: GoalBand | null;
}
/** Everyone who can be someone's designated coach: the head coaches and whoever coaches a program. */
export async function coaches(): Promise<{ id: string; name: string; hasEmail: boolean }[]> {
  const rows = await sql`SELECT a.id, a.name, a.email IS NOT NULL AS has_email FROM athletes a WHERE a.is_coach OR EXISTS (SELECT 1 FROM groups g WHERE g.coach_id = a.id) ORDER BY a.name`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, hasEmail: !!r.has_email }));
}

export async function change(user: User, i: SettingsInput): Promise<void> {
  const before = await settingsOf(i.athleteId);
  const mine = owns(user, before);
  if (i.food === 'assistant') return giveAssistant(user, i.athleteId, before);
  const toCoaching = i.food === 'coaching' && (!before?.companion || before.test);
  if (before?.test && !toCoaching && i.coachId !== undefined && i.coachId !== before.coachId) throw new InputError('This person has Food Assistant, which has its own two readers.');
  if (!mine && !(await coachesAthlete(user, i.athleteId))) throw new InputError('You can only change people you coach.', 403);
  if (!(await sql`SELECT 1 FROM athletes WHERE id = ${i.athleteId}`).length) throw new InputError('Unknown person.', 404);
  if (i.coachId !== undefined) {
    if (!user.isCoach && i.coachId !== user.id) throw new InputError('Only the head coach can choose another coach.', 403);
    if (i.coachId === i.athleteId) throw new InputError("Someone can't be their own coach here. Choose another coach.");
    if (!(await coaches()).some((c) => c.id === i.coachId)) throw new InputError('Choose someone who coaches.');
  }
  const coachId = i.coachId ?? (toCoaching && before?.test ? null : before?.coachId) ?? null;
  if (i.food === 'coaching' && !coachId) throw new InputError('Choose their coach first: only that coach reads the journal.');
  // What the coach writes about someone is the designated coach's, like the journal itself.
  if ((i.goal !== undefined || i.goalWeight !== undefined || i.guidance !== undefined || i.goalBand !== undefined) && !(coachId === user.id || mine)) throw new InputError('Only their own coach writes the goal and the notes for the Companion.', 403);
  if (i.checkInHour !== undefined && !(Number.isInteger(i.checkInHour) && i.checkInHour >= 17 && i.checkInHour <= 21)) throw new InputError('Choose an hour from 5 PM to 9 PM.');
  if (i.goalWeight != null && !(i.goalWeight >= 50 && i.goalWeight <= 700)) throw new InputError('Check the goal weight.');
  const text = (v: string | null | undefined, max: number) => (v === undefined ? undefined : v?.trim().slice(0, max) || null);
  const set: Record<string, unknown> = {
    companion: i.food === undefined ? undefined : i.food !== 'off', workouts: i.workouts, coach_id: i.coachId, weight: i.weight, check_ins: i.checkIns, check_in_hour: i.checkInHour,
    goal: text(i.goal, 500), goal_weight: i.goalWeight, guidance: text(i.guidance, 1500), graph: i.graph, goal_band: i.goalBand,
  };
  for (const k of Object.keys(set)) if (set[k] === undefined) delete set[k];
  // A 1:1 client starts without numbers: writing things down comes first.
  const fresh = toCoaching && (!before || before.test || !before.startedOn);
  if (fresh || [i.numbers, i.showMacros, i.showCalories, i.showFiber].some((v) => v !== undefined)) {
    const now = fresh || !before ? { numbers: 'off' as const, coachNumbers: NO_NUMBERS, ownNumbers: NO_NUMBERS } : before, c = now.coachNumbers;
    Object.assign(set, numbersCols({ numbers: i.numbers ?? now.numbers, ownNumbers: now.ownNumbers, coachNumbers: { macros: i.showMacros ?? c.macros, calories: i.showCalories ?? c.calories, fiber: i.showFiber ?? c.fiber } }), fresh ? { macros_in: 'grams', numbers_noted: false } : {});
  }
  // A different coach starts without the last coach's private notes.
  if (before && i.coachId !== undefined && i.coachId !== before.coachId) Object.assign(set, { goal: null, guidance: null, goal_band: null, ...(set.goal_band !== undefined ? { goal_band: set.goal_band } : {}), ...(set.goal !== undefined ? { goal: set.goal } : {}), ...(set.guidance !== undefined ? { guidance: set.guidance } : {}) });
  // From Food Assistant to a coach of their own: other people will read it, so everything waits for a new OK.
  if (toCoaching && before?.test) Object.assign(set, otherReaders(before), { test: false, backup_id: null, goal: set.goal ?? null, guidance: set.guidance ?? null });
  if (!Object.keys(set).length) return;
  await put(i.athleteId, set);
  // The log says which settings changed; the goal and the notes themselves stay out of it.
  const shown = Object.fromEntries(Object.entries(set).map(([k, v]) => [k, ['goal', 'guidance', 'goal_weight', 'goal_band'].includes(k) ? 'changed' : v]));
  await log(i.athleteId, 'coach', 'settings', { by: user.id, ...shown });
}

const put = (athleteId: string, set: Record<string, unknown>) => sql`INSERT INTO companion_settings ${sql({ athlete_id: athleteId, ...set } as never)} ON CONFLICT (athlete_id) DO UPDATE SET ${sql(set as never)}, updated_at = now()`;
/**
 * Moving between Food Assistant and 1:1 coaching. What was written stays, but the old OK and everything the last coach
 * wrote about them is gone, so the new readers see nothing until the person agrees. A safety hold, or an assistant that
 * a coach switched off, stays as it is.
 */
const otherReaders = (s: Settings) => ({ consent_at: null, consent_version: null, consent_coach_id: null, consent_backup_id: null, goal: null, guidance: null, goal_band: null, goal_weight: null, paused_at: null, hold: s.hold === 'start' || s.hold === NOT_YET ? null : s.hold });

/** Food Assistant for one person, by hand: the Food tab is there at once, with the card on Today. */
async function giveAssistant(user: User, athleteId: string, before: Settings | null): Promise<void> {
  const l = await testLimits();
  if (!user.isCoach && user.id !== l.coachId && user.id !== l.backupId) throw new InputError('Only the people who run Food Assistant can turn it on.', 403);
  const [a] = await sql`SELECT ${GROWN} AS grown FROM athletes WHERE id = ${athleteId}`;
  if (!a) throw new InputError('Unknown person.', 404);
  if (a.grown === false) throw new InputError('Under 18: Food Assistant is only for adults.');
  if (before?.companion && before.test && before.adult !== false) return;
  if (!l.coachId) throw new InputError('First choose who talks with people: Food, Settings.');
  if (athleteId === l.coachId) throw new InputError("Someone can't read and answer their own journal. Choose 1:1 coaching with another coach.");
  if (nyDay() > (before?.test && before.freeUntil ? before.freeUntil : l.until)) throw new InputError('Food Assistant ended on the "Free until" date. Choose a later one first: Food, Settings.');
  const readers = { coach_id: l.coachId, backup_id: l.backupId === athleteId || l.backupId === l.coachId ? null : l.backupId };
  // Turned off and on again: their OK still counts, as long as the same people read it.
  const set = before?.test ? { companion: true, ...readers, paused_at: null, hold: before.hold === NOT_YET ? null : before.hold }
    : { companion: true, test: true, ...readers, ...(before ? { ...otherReaders(before), ...numbersCols({ numbers: 'client', coachNumbers: NO_NUMBERS, ownNumbers: NO_NUMBERS }), macros_in: 'grams', numbers_noted: false, weight: true, graph: 'client' } : {}) };
  // After "No, I'm under 18" they are asked again.
  await put(athleteId, before?.adult === false ? { ...set, adult: null } : set);
  await sql`INSERT INTO companion_offers (athlete_id, invited) VALUES (${athleteId}, true) ON CONFLICT (athlete_id) DO UPDATE SET invited = true, dismissed_at = NULL`;
  await log(athleteId, 'coach', 'food', { by: user.id, food: 'assistant' });
}

// ---------- model and spending limit ----------

export async function aiSettings(): Promise<{ model: string; monthLimitUsd: number }> {
  const rows = await sql`SELECT key, value FROM app_meta WHERE key IN ('companion_model', 'companion_month_limit')`;
  const v = Object.fromEntries(rows.map((r) => [r.key as string, r.value as string]));
  const limit = Number(v.companion_month_limit);
  return { model: MODELS.includes(v.companion_model ?? '') ? v.companion_model! : DEFAULT_MODEL, monthLimitUsd: v.companion_month_limit && Number.isFinite(limit) ? limit : DEFAULT_MONTH_LIMIT };
}
export async function setAi(user: User, i: { model?: string; monthLimitUsd?: number }) {
  if (!user.isCoach) throw new InputError('Only the head coach can change this.', 403);
  if (i.model !== undefined && !MODELS.includes(i.model)) throw new InputError('Choose one of the models in the list.');
  if (i.monthLimitUsd !== undefined && !(i.monthLimitUsd >= 0 && i.monthLimitUsd <= 2000)) throw new InputError('Use a limit from $0 to $2,000 a month.');
  const put = (key: string, value: string) => sql`INSERT INTO app_meta (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  if (i.model !== undefined) await put('companion_model', i.model);
  if (i.monthLimitUsd !== undefined) await put('companion_month_limit', String(i.monthLimitUsd));
}
/** 1:1 coaching and Food Assistant are counted apart: neither can use up the other's limit. */
export const monthSpent = async (test = false) => Number((await sql`SELECT coalesce(sum(cost_usd), 0)::float8 AS usd FROM ai_runs WHERE test = ${test} AND at >= date_trunc('month', now())`)[0]!.usd);

/** Spent, and where it is heading, for 1:1 coaching or for Food Assistant. */
export async function spending(test: boolean, limitUsd: number, now = new Date()): Promise<{ spentUsd: number; limitUsd: number; perDayUsd: number; monthEndUsd: number; reachedOn: string | null; level: SpendingLevel; suggestedUsd: number | null }> {
  const [r] = await sql`SELECT coalesce(sum(cost_usd) FILTER (WHERE at >= date_trunc('month', now())), 0)::float8 AS spent, coalesce(sum(cost_usd) FILTER (WHERE at > now() - interval '7 days'), 0)::float8 AS week, min(at) AS first FROM ai_runs WHERE test = ${test}`;
  const x = spendingAhead({ spent: r!.spent as number, limit: limitUsd, lastWeek: r!.week as number, firstAt: r!.first ? new Date(r!.first as string) : null, now }), cents = (n: number) => Math.round(n * 100) / 100;
  return { spentUsd: cents(r!.spent as number), limitUsd, perDayUsd: cents(x.perDay), monthEndUsd: cents(x.monthEnd), reachedOn: x.reachedAt?.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) ?? null, level: x.level, suggestedUsd: x.suggested };
}

// ---------- Food Assistant: limits, changed in the console at any time ----------

export interface TestLimits { coachId: string | null; backupId: string | null; monthLimitUsd: number; personLimitUsd: number; until: string }
const TEST_KEYS = { coachId: 'food_test_coach', backupId: 'food_test_backup', monthLimitUsd: 'food_test_month_limit', personLimitUsd: 'food_test_person_limit', until: 'food_test_until' } as const;
export async function testLimits(): Promise<TestLimits> {
  const rows = await sql`SELECT key, value FROM app_meta WHERE key IN ${sql(Object.values(TEST_KEYS))}`;
  const v = new Map(rows.map((r) => [r.key as string, r.value as string]));
  const n = (k: keyof typeof TEST_KEYS, d: number) => { const x = v.get(TEST_KEYS[k]); return x !== undefined && x !== '' && Number.isFinite(Number(x)) ? Number(x) : d; };
  // Someone who no longer coaches can't be a reader.
  const team = new Set((v.get(TEST_KEYS.coachId) || v.get(TEST_KEYS.backupId) ? await coaches() : []).map((c) => c.id)), who = (k: 'coachId' | 'backupId') => { const id = v.get(TEST_KEYS[k]); return id && team.has(id) ? id : null; };
  return { coachId: who('coachId'), backupId: who('backupId'), monthLimitUsd: n('monthLimitUsd', 75), personLimitUsd: n('personLimitUsd', 8), until: v.get(TEST_KEYS.until) ?? DEFAULT_TEST_UNTIL };
}
export async function setTestLimits(i: Partial<TestLimits>) {
  for (const [k, key] of Object.entries(TEST_KEYS) as [keyof TestLimits, string][]) {
    const x = i[k];
    if (x !== undefined) await sql`INSERT INTO app_meta (key, value) VALUES (${key}, ${String(x ?? '')}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  }
}

/** Is this month's money for this person's Claude spent? */
export async function limitReached(s: Pick<Settings, 'athleteId' | 'test'>): Promise<boolean> {
  if (!s.test) return await monthSpent() >= (await aiSettings()).monthLimitUsd;
  const [limits, all, [own]] = await Promise.all([testLimits(), monthSpent(true), sql`SELECT coalesce(sum(cost_usd), 0)::float8 AS usd FROM ai_runs WHERE test AND athlete_id = ${s.athleteId} AND at >= date_trunc('month', now())`]);
  return all >= limits.monthLimitUsd || (own!.usd as number) >= limits.personLimitUsd;
}
export const modelNames = () => MODELS.map((id) => ({ id, name: CLAUDE_PRICES[id]!.name }));

// ---------- safety alerts ----------

const MISUSE_KINDS = Object.keys(MISUSE_LABEL);
export type AlertKind = SafetyKind | MisuseKind | 'start';
export const alertLabel = (k: string) => (k === 'start' ? 'Answered yes to a safety question before starting' : isMisuse(k) ? MISUSE_LABEL[k] : k === SWITCHED_OFF ? 'Switched off after a warning' : SAFETY_LABEL[k as SafetyKind] ?? k);
export const alertLevel = (k: string): SafetyLevel => (k === 'start' ? 'high' : SAFETY_LEVEL[k as SafetyKind] ?? 'watch');

/** Opens an alert for the designated coach and emails them. Patterns over days (little food, fast loss) are said once a week at most. */
export async function raise(athleteId: string, kind: AlertKind, o: { entryId?: string | null; detail?: string | null } = {}): Promise<void> {
  const again = kind === 'low_intake' || kind === 'fast_loss';
  const [dup] = again
    ? await sql`SELECT 1 FROM journal_alerts WHERE athlete_id = ${athleteId} AND kind = ${kind} AND (handled_at IS NULL OR created_at > now() - interval '7 days')`
    : o.entryId ? await sql`SELECT 1 FROM journal_alerts WHERE entry_id = ${o.entryId} AND kind = ${kind} AND handled_at IS NULL` : [];
  if (dup) return;
  const [a] = await sql`INSERT INTO journal_alerts (athlete_id, entry_id, kind, detail) VALUES (${athleteId}, ${o.entryId ?? null}, ${kind}, ${o.detail?.slice(0, 300) || null}) RETURNING id`;
  // Someone whose assistant is switched off stays switched off; the alert itself reaches the coach all the same.
  if (kind === 'start' || (!isMisuse(kind) && holdsCompanion(kind))) await sql`UPDATE companion_settings SET hold = ${kind} WHERE athlete_id = ${athleteId} AND hold IS DISTINCT FROM ${SWITCHED_OFF}`;
  await log(athleteId, 'system', 'alert', { kind });
  await emailAlert(a!.id as string);
}

/** The email says who and how soon, not why: health details stay behind the sign-in. Tried again by the tick if it fails. */
export async function emailAlert(id: string): Promise<boolean> {
  const [a] = await sql`SELECT x.kind, x.athlete_id, a.name, c.email, c.name AS coach, b.email AS backup FROM journal_alerts x JOIN athletes a ON a.id = x.athlete_id JOIN companion_settings s ON s.athlete_id = x.athlete_id JOIN athletes c ON c.id = s.coach_id LEFT JOIN athletes b ON s.test AND b.id = s.backup_id AND b.id <> s.coach_id
    WHERE x.id = ${id} AND x.emailed_at IS NULL AND x.handled_at IS NULL`;
  if (!a?.email && !a?.backup) return false;
  // Messages that don't belong here: one email a day about a person at most, and none about a question that is only off topic.
  if (isMisuse(a.kind) && (!emailsAbout(a.kind) || (await sql`SELECT 1 FROM journal_alerts WHERE athlete_id = ${a.athlete_id as string} AND kind IN ${sql(MISUSE_KINDS)} AND emailed_at > now() - interval '24 hours'`).length)) return false;
  const name = String(a.name).split(' ')[0]!, urgent = alertLevel(a.kind as string) === 'urgent';
  // Written down first, so two servers don't send it twice; taken back when sending fails.
  if (!(await sql`UPDATE journal_alerts SET emailed_at = now() WHERE id = ${id} AND emailed_at IS NULL RETURNING id`).length) return false;
  const coach = String(a.coach).split(' ')[0]!;
  const write = (to: string, why: string) => sendEmail(to, urgent ? `Urgent: please look at ${name}'s food journal now` : `Please look at ${name}'s food journal`,
      `${urgent ? `Something ${name} wrote needs a person right away. If you can, call them.` : `Something in ${name}'s journal needs your eyes, today if you can.`}

Open it here (sign in as yourself):
${consoleUrl()}/journals?a=${encodeURIComponent(a.athlete_id as string)}

${why} The details are not in this email on purpose.

Noskov Fitness`);
  // Each on its own: a mistake with one address must not keep the other from hearing it.
  const sent = await Promise.allSettled([
    ...(a.email ? [write(a.email as string, `You get this because you are ${name}'s coach for the food journal.`)] : []),
    ...(a.backup ? [write(a.backup as string, a.email ? `You get this as the backup: ${coach} got it too and talks with ${name} first.` : `You get this as the backup. ${coach} has no email in the app, so please tell ${coach}.`)] : []),
  ]);
  for (const r of sent) if (r.status === 'rejected') logger.error({ err: String(r.reason), alert: id }, 'journal alert email not sent');
  // Nobody got it (or email isn't set up on this server): it stays in Needs you, must not say it was emailed, and is tried again.
  const ok = sent.some((r) => r.status === 'fulfilled' && r.value.sent);
  if (!ok) await sql`UPDATE journal_alerts SET emailed_at = NULL WHERE id = ${id}`;
  return ok;
}

/** Open alerts of the journals this person reads, for Needs you. */
export async function openAlerts(user: User) {
  const rows = await sql`SELECT x.id, x.kind, x.created_at, a.id AS athlete_id, a.name FROM journal_alerts x JOIN companion_settings s ON s.athlete_id = x.athlete_id JOIN athletes a ON a.id = x.athlete_id
    WHERE x.handled_at IS NULL AND a.archived_at IS NULL AND ((s.coach_id = ${user.id} AND s.consent_coach_id = ${user.id}) OR (s.test AND s.backup_id = ${user.id} AND s.consent_backup_id = ${user.id})) ORDER BY x.created_at`;
  const rank = { urgent: 0, high: 1, watch: 2 };
  return rows.map((r) => ({ id: r.id as string, athlete: { id: r.athlete_id as string, name: r.name as string }, label: alertLabel(r.kind as string), level: alertLevel(r.kind as string), createdAt: new Date(r.created_at as string).toISOString() }))
    .sort((a, b) => rank[a.level] - rank[b.level]);
}
