/**
 * "Your balance" for one client (decision 0056): reads the journal and the weigh-ins and hands them to the engine.
 * Worked out when asked. The line goes up to yesterday in the client's time zone, so it moves once a morning and not
 * after a meal; today's tick and weigh-in only add color.
 */
import { sql } from '@workspace/fitness-db';
import { BALANCE_DAYS, BALANCE_NEEDS, GOAL_BANDS, addNutrition, balanceOf, balanceZone, bandFor, inBand, isLow, isMisuse, localClock, numbersFor, toKg, weightNow, type Balance, type GoalBand, type Nutrition } from '@workspace/fitness-core';
import type { AppBalance, CoachBalance } from '@workspace/api-zod';
import type { Settings } from './companion';

const KG_PER_LB = 0.45359237;
const plus = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export async function measure(s: Settings, now = new Date()): Promise<Balance> {
  // Seven days more than the graph shows: the first points are averages too.
  const today = localClock(now, s.timeZone).date, asOf = plus(today, -1), from = plus(asOf, -BALANCE_DAYS - 7);
  const [days, weights] = await Promise.all([
    // A food entry that was never read makes the day look smaller than it was, so that day doesn't count.
    sql`SELECT date::text AS date, bool_or(complete) AS complete, bool_or(is_food) AS any_food, bool_or(kind = 'entry' AND (status <> 'done' OR (is_food AND nutrition IS NULL))) AS open,
        json_agg(nutrition) FILTER (WHERE nutrition IS NOT NULL) AS parts FROM journal_entries WHERE athlete_id = ${s.athleteId} AND date BETWEEN ${from} AND ${today} GROUP BY date`,
    sql`SELECT date::text AS date, value::float8 AS value, unit FROM journal_weights WHERE athlete_id = ${s.athleteId} AND date BETWEEN ${from} AND ${today} ORDER BY date`,
  ]);
  return balanceOf(
    days.map((d) => ({ date: d.date as string, kcal: d.complete && d.any_food && !d.open ? addNutrition((d.parts as Nutrition[] | null) ?? [])?.kcal ?? null : null })),
    weights.map((w) => ({ date: w.date as string, kg: (w.value as number) * (w.unit === 'kg' ? 1 : KG_PER_LB) })), asOf, s.startedOn,
    { full: days.some((d) => d.date === today && d.complete && d.any_food), weighed: weights.some((w) => w.date === today) });
}

/** Never for someone pregnant or breastfeeding, or with an eating disorder now or before. */
const never = (s: Settings) => (s.health?.pregnant ? 'pregnant' : s.health?.eatingDisorder ? 'eating_disorder' : null);
const openAlerts = async (id: string) => (await sql`SELECT kind FROM journal_alerts WHERE athlete_id = ${id} AND handled_at IS NULL`).map((r) => r.kind as string).filter((k) => !isMisuse(k));
/** By the middle of the last three weigh-ins. Null before the first one. */
export const latestKg = async (id: string) => weightNow((await sql`SELECT value::float8 AS value, unit FROM (SELECT * FROM journal_weights WHERE athlete_id = ${id} ORDER BY date DESC LIMIT 3) w ORDER BY date`).map((w) => toKg(w.value as number, w.unit as string)));
/** Low for the height (decision 0057). Only Food Assistant asks for the height. */
export async function lowWeight(s: Settings): Promise<boolean> {
  const kg = s.heightCm ? await latestKg(s.athleteId) : null;
  return kg !== null && isLow(kg, s.heightCm!);
}
const graph = (s: Settings, b: Balance, band: GoalBand | null) => ({ strength: b.strength, points: b.points, latest: b.latest, fullDays: b.fullDays, weighIns: b.weighIns, needFullDays: BALANCE_NEEDS.fullDays, needWeighIns: BALANCE_NEEDS.weighIns,
  days: BALANCE_DAYS, goal: s.goalBand, band: band ? GOAL_BANDS[band] : null, colors: s.graphColors,
  zone: b.latest === null ? null : balanceZone(b.latest), place: b.latest === null || !band ? null : inBand(b.latest, band) });

/** The numbers this person sees now. */
export const numbersSeen = async (s: Settings) => numbersFor({ numbers: s.numbers, coach: s.coachNumbers, own: s.ownNumbers, hold: !!s.hold, lowWeight: await lowWeight(s) });
const bandOf = async (s: Settings) => (s.goalBand ? bandFor(s.goalBand, s.goalBand === 'lose' && (await lowWeight(s))) : null);

/** What the client's phone gets: positions on the graph, never calories. Null when they don't have the graph. */
export async function forClient(s: Settings): Promise<AppBalance | null> {
  if (s.graph !== 'client' || !s.weight || never(s)) return null;
  // While something is open the coach talks with them first, so there is nothing to compare themselves with.
  const open = await openAlerts(s.athleteId);
  if (s.hold || open.length) {
    const has = (k: string) => s.hold === k || open.includes(k);
    const other = [...open, ...(s.hold ? [s.hold] : [])].some((k) => k !== 'low_intake' && k !== 'fast_loss');
    return { state: 'resting', resting: other ? 'talk' : has('low_intake') ? 'little_food' : 'fast_loss', strength: 0, points: [], latest: null, fullDays: 0, weighIns: 0, needFullDays: BALANCE_NEEDS.fullDays, needWeighIns: BALANCE_NEEDS.weighIns, days: BALANCE_DAYS, goal: null, band: null, colors: s.graphColors, zone: null, place: null };
  }
  const [b, band] = await Promise.all([measure(s), bandOf(s)]);
  // Before the scale has said which side, no side and no goal: almost everyone would look off target for no reason.
  return { ...graph(s, b, band), ...(b.sided ? {} : { zone: null, place: null, goal: null, band: null }), state: b.state, resting: null };
}

/** The coach sees the same graph with the calories behind it, and why the client doesn't see it. */
export async function forCoach(s: Settings): Promise<CoachBalance> {
  const [b, band] = await Promise.all([measure(s), bandOf(s)]), why = never(s);
  return { ...graph(s, b, band), state: b.state, sided: b.sided, maintenance: b.maintenance, logged: b.logged, loggedDays: b.loggedDays,
    hidden: why ?? (!s.weight ? 'no_weight' : s.graph === 'coach' ? 'setting' : s.hold || (await openAlerts(s.athleteId)).length ? 'alert' : null) };
}
