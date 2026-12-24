/**
 * Food Journal Companion: who has it, who reads it, and what is switched on (decision 0055).
 *
 * - No row in companion_settings = the app exactly as before: workouts on, no Journal. Nothing here touches anyone else.
 * - Only the designated coach reads a journal, and only after the client agreed to that coach by name. A head coach can
 *   set the switches and see usage and cost for everyone, never the words, photos, numbers or alerts of a journal.
 * - All of this is checked here, on the server, not on the screens.
 */
import { sql } from '@workspace/fitness-db';
import { CLAUDE_PRICES, SAFETY_LABEL, SAFETY_LEVEL, holdsCompanion, type GoalBand, type NumbersSetting, type SafetyKind, type SafetyLevel } from '@workspace/fitness-core';
import type { User } from './accounts';
import { InputError } from './logging';
import { coachesAthlete } from './data';
import { sendEmail } from './email';
import { logger } from '../lib/logger';

/** 2 (December 2026): the first screen also names the weight that Claude gets. Whoever agreed to an earlier text is asked again. */
export const CONSENT_VERSION = 2;
export const DEFAULT_MODEL = 'claude-opus-5-6';
export const MODELS = ['claude-opus-5-6', 'claude-sonnet-5-6'];
export const DEFAULT_MONTH_LIMIT = 75;

export interface Settings {
  athleteId: string; companion: boolean; workouts: boolean; coachId: string | null; weight: boolean; numbers: NumbersSetting; numbersChoice: boolean; showCalories: boolean;
  checkIns: boolean; checkInHour: number; checkInsChoice: boolean; goal: string | null; goalWeight: number | null; guidance: string | null; timeZone: string;
  graph: 'client' | 'coach'; goalBand: GoalBand | null; graphColors: 'green' | 'cream';
  consentAt: string | null; consentVersion: number | null; consentCoachId: string | null; health: Health | null; startedOn: string | null; hold: string | null;
}
export interface Health { pregnant: boolean; eatingDisorder: boolean; diabetes: boolean; kidney: boolean; allergies: string }
export type State = 'off' | 'start' | 'waiting' | 'on';

const toSettings = (r: Record<string, any>): Settings => ({
  athleteId: r.athlete_id, companion: r.companion, workouts: r.workouts, coachId: r.coach_id ?? null, weight: r.weight, numbers: r.numbers, numbersChoice: r.numbers_choice, showCalories: r.show_calories,
  checkIns: r.check_ins, checkInHour: r.check_in_hour, checkInsChoice: r.check_ins_choice, goal: r.goal ?? null, goalWeight: r.goal_weight ?? null, guidance: r.guidance ?? null, timeZone: r.time_zone,
  graph: r.graph, goalBand: r.goal_band ?? null, graphColors: r.graph_colors,
  consentAt: r.consent_at ? new Date(r.consent_at).toISOString() : null, consentVersion: r.consent_version ?? null, consentCoachId: r.consent_coach_id ?? null, health: r.health ?? null, startedOn: r.started_on ?? null, hold: r.hold ?? null,
});
const COLS = sql`athlete_id, companion, workouts, coach_id, weight, numbers, numbers_choice, show_calories, check_ins, check_in_hour, check_ins_choice, goal, goal_weight::float8 AS goal_weight, guidance,
  graph, goal_band, graph_colors, time_zone, consent_at, consent_version, consent_coach_id, health, started_on::text AS started_on, hold`;

export async function settingsOf(athleteId: string): Promise<Settings | null> {
  const [r] = await sql`SELECT ${COLS} FROM companion_settings WHERE athlete_id = ${athleteId}`;
  return r ? toSettings(r) : null;
}
export const allSettings = async () => (await sql`SELECT ${COLS} FROM companion_settings`).map(toSettings);

export function stateOf(s: Settings | null): State {
  if (!s?.companion || !s.coachId) return 'off';
  if (!s.consentAt || s.consentCoachId !== s.coachId || (s.consentVersion ?? 0) < CONSENT_VERSION) return 'start';
  return s.hold === 'start' ? 'waiting' : 'on';
}
/** The two switches the phone needs. Never fails the sign-in: without the tables, everyone has the app as before. */
export async function featuresOf(athleteId: string): Promise<{ journal: boolean; workouts: boolean }> {
  const s = await settingsOf(athleteId).catch((e) => { logger.error({ err: String(e) }, 'Companion settings not readable'); return null; });
  return { journal: stateOf(s) !== 'off', workouts: s?.workouts ?? true };
}
/** People whose coach turned the workouts off. */
export async function withoutWorkouts(): Promise<Set<string>> {
  return new Set((await sql`SELECT athlete_id FROM companion_settings WHERE NOT workouts`.catch(() => [])).map((r) => r.athlete_id as string));
}

/** The designated coach the client agreed to: the only person who may read the journal. */
export const reads = (coach: { id: string }, s: Settings | null) => !!s && s.coachId === coach.id && s.consentCoachId === coach.id;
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

export interface SettingsInput {
  athleteId: string; companion?: boolean; workouts?: boolean; coachId?: string; weight?: boolean; numbers?: NumbersSetting; showCalories?: boolean; checkIns?: boolean; checkInHour?: number;
  goal?: string | null; goalWeight?: number | null; guidance?: string | null; graph?: 'client' | 'coach'; goalBand?: GoalBand | null;
}
/** Everyone who can be someone's designated coach: the head coaches and whoever coaches a program. */
export async function coaches(): Promise<{ id: string; name: string; hasEmail: boolean }[]> {
  const rows = await sql`SELECT a.id, a.name, a.email IS NOT NULL AS has_email FROM athletes a WHERE a.is_coach OR EXISTS (SELECT 1 FROM groups g WHERE g.coach_id = a.id) ORDER BY a.name`;
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, hasEmail: !!r.has_email }));
}

export async function change(user: User, i: SettingsInput): Promise<void> {
  const before = await settingsOf(i.athleteId);
  const mine = before?.coachId === user.id;
  if (!mine && !(await coachesAthlete(user, i.athleteId))) throw new InputError('You can only change people you coach.', 403);
  if (!(await sql`SELECT 1 FROM athletes WHERE id = ${i.athleteId}`).length) throw new InputError('Unknown person.', 404);
  if (i.coachId !== undefined) {
    if (!user.isCoach && i.coachId !== user.id) throw new InputError('Only the head coach can choose another coach.', 403);
    if (i.coachId === i.athleteId) throw new InputError("Someone can't be their own coach here. Choose another coach.");
    if (!(await coaches()).some((c) => c.id === i.coachId)) throw new InputError('Choose someone who coaches.');
  }
  const coachId = i.coachId ?? before?.coachId ?? null;
  if (i.companion && !coachId) throw new InputError('Choose their coach first: only that coach reads the journal.');
  // What the coach writes about someone is the designated coach's, like the journal itself.
  if ((i.goal !== undefined || i.goalWeight !== undefined || i.guidance !== undefined || i.goalBand !== undefined) && coachId !== user.id) throw new InputError('Only their own coach writes the goal and the notes for the Companion.', 403);
  if (i.checkInHour !== undefined && !(Number.isInteger(i.checkInHour) && i.checkInHour >= 17 && i.checkInHour <= 21)) throw new InputError('Choose an hour from 5 PM to 9 PM.');
  if (i.goalWeight != null && !(i.goalWeight >= 50 && i.goalWeight <= 700)) throw new InputError('Check the goal weight.');
  const text = (v: string | null | undefined, max: number) => (v === undefined ? undefined : v?.trim().slice(0, max) || null);
  const set: Record<string, unknown> = {
    companion: i.companion, workouts: i.workouts, coach_id: i.coachId, weight: i.weight, numbers: i.numbers, show_calories: i.showCalories, check_ins: i.checkIns, check_in_hour: i.checkInHour,
    goal: text(i.goal, 500), goal_weight: i.goalWeight, guidance: text(i.guidance, 1500), graph: i.graph, goal_band: i.goalBand,
  };
  for (const k of Object.keys(set)) if (set[k] === undefined) delete set[k];
  // A different coach starts without the last coach's private notes.
  if (before && i.coachId !== undefined && i.coachId !== before.coachId) Object.assign(set, { goal: null, guidance: null, goal_band: null, ...(set.goal_band !== undefined ? { goal_band: set.goal_band } : {}), ...(set.goal !== undefined ? { goal: set.goal } : {}), ...(set.guidance !== undefined ? { guidance: set.guidance } : {}) });
  if (!Object.keys(set).length) return;
  await sql`INSERT INTO companion_settings ${sql({ athlete_id: i.athleteId, ...set } as never)} ON CONFLICT (athlete_id) DO UPDATE SET ${sql(set as never)}, updated_at = now()`;
  // The log says which settings changed; the goal and the notes themselves stay out of it.
  const shown = Object.fromEntries(Object.entries(set).map(([k, v]) => [k, ['goal', 'guidance', 'goal_weight', 'goal_band'].includes(k) ? 'changed' : v]));
  await log(i.athleteId, 'coach', 'settings', { by: user.id, ...shown });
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
export const monthSpent = async () => Number((await sql`SELECT coalesce(sum(cost_usd), 0)::float8 AS usd FROM ai_runs WHERE at >= date_trunc('month', now())`)[0]!.usd);
export const modelNames = () => MODELS.map((id) => ({ id, name: CLAUDE_PRICES[id]!.name }));

// ---------- safety alerts ----------

export type AlertKind = SafetyKind | 'start';
export const alertLabel = (k: string) => (k === 'start' ? 'Answered yes to a safety question before starting' : SAFETY_LABEL[k as SafetyKind] ?? k);
export const alertLevel = (k: string): SafetyLevel => (k === 'start' ? 'high' : SAFETY_LEVEL[k as SafetyKind] ?? 'watch');
const consoleUrl = () => (process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/$/, '');

/** Opens an alert for the designated coach and emails them. Patterns over days (little food, fast loss) are said once a week at most. */
export async function raise(athleteId: string, kind: AlertKind, o: { entryId?: string | null; detail?: string | null } = {}): Promise<void> {
  const again = kind === 'low_intake' || kind === 'fast_loss';
  const [dup] = again
    ? await sql`SELECT 1 FROM journal_alerts WHERE athlete_id = ${athleteId} AND kind = ${kind} AND (handled_at IS NULL OR created_at > now() - interval '7 days')`
    : o.entryId ? await sql`SELECT 1 FROM journal_alerts WHERE entry_id = ${o.entryId} AND kind = ${kind} AND handled_at IS NULL` : [];
  if (dup) return;
  const [a] = await sql`INSERT INTO journal_alerts (athlete_id, entry_id, kind, detail) VALUES (${athleteId}, ${o.entryId ?? null}, ${kind}, ${o.detail?.slice(0, 300) || null}) RETURNING id`;
  if (kind === 'start' || holdsCompanion(kind)) await sql`UPDATE companion_settings SET hold = ${kind} WHERE athlete_id = ${athleteId}`;
  await log(athleteId, 'system', 'alert', { kind });
  await emailAlert(a!.id as string);
}

/** The email says who and how soon, not why: health details stay behind the sign-in. Tried again by the tick if it fails. */
export async function emailAlert(id: string): Promise<boolean> {
  const [a] = await sql`SELECT x.kind, x.athlete_id, a.name, c.email FROM journal_alerts x JOIN athletes a ON a.id = x.athlete_id JOIN companion_settings s ON s.athlete_id = x.athlete_id JOIN athletes c ON c.id = s.coach_id
    WHERE x.id = ${id} AND x.emailed_at IS NULL AND x.handled_at IS NULL`;
  if (!a?.email) return false;
  const name = String(a.name).split(' ')[0]!, urgent = alertLevel(a.kind as string) === 'urgent';
  // Written down first, so two servers don't send it twice; taken back when sending fails.
  if (!(await sql`UPDATE journal_alerts SET emailed_at = now() WHERE id = ${id} AND emailed_at IS NULL RETURNING id`).length) return false;
  try {
    const r = await sendEmail(a.email as string, urgent ? `Urgent: please look at ${name}'s food journal now` : `Please look at ${name}'s food journal`,
      `${urgent ? `Something ${name} wrote needs a person right away. If you can, call them.` : `Something in ${name}'s journal needs your eyes, today if you can.`}

Open it here (sign in as yourself):
${consoleUrl()}/coach/journals?a=${encodeURIComponent(a.athlete_id as string)}

You get this because you are ${name}'s coach for the food journal. The details are not in this email on purpose.

Noskov Fitness`);
    // Email isn't set up on this server: the alert is only in Needs you, and must not say it was emailed.
    if (!r.sent) await sql`UPDATE journal_alerts SET emailed_at = NULL WHERE id = ${id}`;
    return r.sent;
  } catch (err) {
    await sql`UPDATE journal_alerts SET emailed_at = NULL WHERE id = ${id}`;
    logger.error({ err: String(err), alert: id }, 'journal alert email not sent; will try again');
    return false;
  }
}

/** Open alerts of the journals this person reads, for Needs you. */
export async function openAlerts(user: User) {
  const rows = await sql`SELECT x.id, x.kind, x.created_at, a.id AS athlete_id, a.name FROM journal_alerts x JOIN companion_settings s ON s.athlete_id = x.athlete_id JOIN athletes a ON a.id = x.athlete_id
    WHERE x.handled_at IS NULL AND s.coach_id = ${user.id} AND s.consent_coach_id = ${user.id} ORDER BY x.created_at`;
  const rank = { urgent: 0, high: 1, watch: 2 };
  return rows.map((r) => ({ id: r.id as string, athlete: { id: r.athlete_id as string, name: r.name as string }, label: alertLabel(r.kind as string), level: alertLevel(r.kind as string), createdAt: new Date(r.created_at as string).toISOString() }))
    .sort((a, b) => rank[a.level] - rank[b.level]);
}
