/**
 * The food assistant for the challenge's WhatsApp group (decision 0057): people join by themselves from a card on Today,
 * answer a few questions and start. This file has who gets the card, the start and its rules, their own switches, and the
 * console page with everything two readers need: who needs them, answers, limits and the approved ideas.
 */
import { sql } from '@workspace/fitness-db';
import { FIRST_IDEAS, LOSE_MIN_BMI, LOW_BMI, isLow, localClock, mayLose, shownName, toKg, type GoalBand } from '@workspace/fitness-core';
import type { AppFoodTest, AppFoodTestStart, AppJournal, CoachFoodTest } from '@workspace/api-zod';
import type { User } from './accounts';
import { InputError } from './logging';
import { emailEnabled, sendEmail } from './email';
import { getClient } from './ai-notes';
import { logger } from '../lib/logger';
import { NOT_YET, TEST_CONSENT_VERSION, alertLabel, alertLevel, allSettings, coaches, log, monthSpent, owns, raise, reads, setTestLimits, settingsOf, stateOf, testLimits, type Settings, type TestLimits } from './companion';
import { latestKg, lowWeight, measure } from './balance';
import { journalDay, view, zone } from './journal';

const DAY = 86400000;
const nyDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const taken = async () => (await sql`SELECT count(*)::int AS n FROM companion_settings WHERE test AND companion AND consent_at IS NOT NULL`)[0]!.n as number;

// ---------- the card on Today ----------

/**
 * 'card' on Today; 'profile' after "Not now", so there is a way back; null for everyone else. Only for people who came
 * through the challenge's group link (or whom a coach invited by hand), while it is open and has room. Someone a coach
 * already set up is left alone.
 */
export async function offerFor(user: { id: string; isCoach: boolean }): Promise<'card' | 'profile' | null> {
  const [r] = await sql`SELECT EXISTS (SELECT 1 FROM companion_settings WHERE athlete_id = a.id) AS has, o.dismissed_at IS NOT NULL AS dismissed, coalesce(o.invited, false) AS invited,
      EXISTS (SELECT 1 FROM invites i WHERE i.code = a.offer_code AND i.no_card AND i.challenge_id IS NOT NULL) AS from_group
    FROM athletes a LEFT JOIN companion_offers o ON o.athlete_id = a.id WHERE a.id = ${user.id}`;
  if (!r || r.has || !(r.invited || (r.from_group && !user.isCoach))) return null;
  const l = await testLimits();
  if (!l.coachId || user.id === l.coachId || !(l.open || r.invited) || nyDay() > l.until || (await taken()) >= l.places) return null;
  return r.dismissed ? 'profile' : 'card';
}
export const offerSafely = (user: { id: string; isCoach: boolean }) => offerFor(user).catch((e) => { logger.error({ err: String(e) }, 'Food offer not readable'); return null; });

// ---------- their side ----------

const readersOf = async (ids: (string | null)[], ru: boolean) => {
  const list = ids.filter((x): x is string => !!x), rows = list.length ? await sql`SELECT id, name FROM athletes WHERE id IN ${sql(list)}` : [];
  return list.map((id) => shownName(rows.find((r) => r.id === id)?.name, ru)).filter(Boolean);
};
const canLose = (kg: number | null, cm: number | null) => kg === null || cm === null || mayLose(kg, cm);

/** What only this version of the Food tab shows. */
export async function testInfo(s: Settings, ru: boolean): Promise<AppFoodTest> {
  const kg = await latestKg(s.athleteId);
  return { readers: await readersOf([s.coachId, s.backupId], ru), goal: s.goalBand, canLose: canLose(kg, s.heightCm), lowWeight: kg !== null && s.heightCm !== null && isLow(kg, s.heightCm), loseMinBmi: LOSE_MIN_BMI, lowBmi: LOW_BMI, week: s.weekOn, insulin: !!s.health?.insulin };
}

export async function step(user: User, i: { date: string; action: 'try' | 'not_now' | 'again' | 'pause' | 'resume' }): Promise<AppJournal> {
  const day = journalDay(i.date), s = await settingsOf(user.id), state = stateOf(s);
  const wrong = () => new InputError("That isn't open right now. Pull down to refresh.", 403);
  if (i.action === 'try') {
    if (s?.test) return view(user, day);
    if (!(await offerFor(user))) throw wrong();
    const l = await testLimits();
    await sql`INSERT INTO companion_settings ${sql({ athlete_id: user.id, companion: true, test: true, coach_id: l.coachId, backup_id: l.backupId === user.id || l.backupId === l.coachId ? null : l.backupId } as never)} ON CONFLICT DO NOTHING`;
    return view(user, day);
  }
  if (i.action === 'not_now') {
    // Before they agreed there is nothing of theirs to keep, so the Food tab goes away again.
    if (s && !(s.test && (state === 'start' || state === 'closed') && !s.consentAt)) throw wrong();
    if (!s && !(await offerFor(user))) throw wrong();
    if (s) await sql`DELETE FROM companion_settings WHERE athlete_id = ${user.id} AND test AND consent_at IS NULL`;
    await sql`INSERT INTO companion_offers (athlete_id, dismissed_at) VALUES (${user.id}, now()) ON CONFLICT (athlete_id) DO UPDATE SET dismissed_at = now()`;
    return view(user, day);
  }
  if (!s?.test) throw wrong();
  if (i.action === 'again') {
    if (state !== 'closed') throw wrong();
    await sql`UPDATE companion_settings SET hold = NULL WHERE athlete_id = ${user.id} AND hold = ${NOT_YET}`;
  } else {
    if (state !== (i.action === 'pause' ? 'on' : 'paused')) throw wrong();
    await sql`UPDATE companion_settings SET paused_at = ${i.action === 'pause' ? sql`now()` : null} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', i.action === 'pause' ? 'paused' : 'unpaused');
  }
  return view(user, day);
}

export async function start(user: User, i: AppFoodTestStart): Promise<AppJournal> {
  const day = journalDay(i.date), s = await settingsOf(user.id), state = stateOf(s);
  if (!s?.test || state === 'off' || state === 'ended') throw new InputError("Your journal isn't open right now. Pull down to refresh.", 403);
  if (state !== 'start') return view(user, day);
  if (!i.agree) throw new InputError('Tick the box to start.');
  // Not for this version. Which answer it was is not written down, and neither are height and weight.
  if (i.pregnant || i.eatingDisorder || i.kidney) {
    await sql`UPDATE companion_settings SET hold = ${NOT_YET} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', 'not_yet');
    return view(user, day);
  }
  if (!(i.heightCm >= 120 && i.heightCm <= 230)) throw new InputError('Check your height.');
  const [lo, hi] = user.units === 'kg' ? [30, 320] : [66, 700];
  if (!(i.weight >= lo! && i.weight <= hi!)) throw new InputError('Check your weight.');
  if (i.goal === 'lose' && !mayLose(toKg(i.weight, user.units), i.heightCm)) throw new InputError('Your weight is already low for your height, so please choose another goal.');
  const [a] = await sql`SELECT birth_year FROM athletes WHERE id = ${user.id}`;
  const young = !!a?.birth_year && new Date().getFullYear() - Number(a.birth_year) < 19, insulin = i.diabetes && i.insulin;
  const health = { pregnant: false, eatingDisorder: false, kidney: false, diabetes: i.diabetes, insulin, allergies: i.allergies.trim().slice(0, 300) };
  const { places } = await testLimits();
  await sql.begin(async (tx) => {
    // Two people can't take the last place together.
    await tx`SELECT pg_advisory_xact_lock(hashtext('food-test-places'))`;
    const [n] = await tx`SELECT count(*)::int AS n FROM companion_settings WHERE test AND companion AND consent_at IS NOT NULL AND athlete_id <> ${user.id}`;
    if ((n!.n as number) >= places) throw new InputError('All places are taken right now. Please ask your coach.', 409);
    await tx`UPDATE companion_settings SET consent_at = now(), consent_version = ${TEST_CONSENT_VERSION}, consent_coach_id = coach_id, consent_backup_id = backup_id, health = ${tx.json(health as never)}, time_zone = ${zone(i.timeZone)},
        goal_band = ${i.goal}, height_cm = ${Math.round(i.heightCm * 10) / 10}, started_on = coalesce(started_on, ${day}), hold = CASE WHEN ${young || insulin} THEN 'start' ELSE hold END WHERE athlete_id = ${user.id}`;
    await tx`INSERT INTO journal_weights (athlete_id, date, value, unit) VALUES (${user.id}, ${day}, ${Math.round(i.weight * 10) / 10}, ${user.units}) ON CONFLICT (athlete_id, date) DO UPDATE SET value = EXCLUDED.value, unit = EXCLUDED.unit`;
  });
  await log(user.id, 'client', 'agreed', { version: TEST_CONSENT_VERSION, coach: s.coachId, backup: s.backupId });
  // The start screen already told them how this goal works at a low weight.
  if (i.goal === 'lose' && isLow(toKg(i.weight, user.units), i.heightCm)) await log(user.id, 'system', 'low_weight');
  if (young || insulin) await raise(user.id, 'start', { detail: insulin ? 'Diabetes, and takes insulin or pills or is not sure. The doctor should know they are starting.' : 'Under 19' });
  return view(user, day);
}

/** Their own goal, any time. */
export async function chooseGoal(s: Settings, goal: GoalBand) {
  if (!s.test) throw new InputError('Your coach keeps this setting for now.', 403);
  if (goal === 'lose' && !canLose(await latestKg(s.athleteId), s.heightCm)) throw new InputError('Your weight is already low for your height, so please choose another goal.');
  await sql`UPDATE companion_settings SET goal_band = ${goal} WHERE athlete_id = ${s.athleteId}`;
  await log(s.athleteId, 'client', 'goal', { goal });
}

/** After a weigh-in, with the goal "Lose body fat slowly": at a low weight they are told once how it works now, and far below that the goal ends by itself. */
export async function checkGoal(s: Settings, ru: boolean) {
  if (!s.test || s.goalBand !== 'lose') return;
  if (canLose(await latestKg(s.athleteId), s.heightCm)) {
    if (!(await lowWeight(s)) || (await sql`SELECT 1 FROM journal_events WHERE athlete_id = ${s.athleteId} AND type = 'low_weight' LIMIT 1`).length) return;
    await log(s.athleteId, 'system', 'low_weight');
    await sql`INSERT INTO journal_notes (athlete_id, kind, body, from_ai) VALUES (${s.athleteId}, 'message', ${ru ? 'Твой вес уже низкий для твоего роста, поэтому есть меньше не нужно. Дальше жир уходит от силовых тренировок и белка, а еды должно хватать на силы.' : 'Your weight is already low for your height, so there is no need to eat less. From here, body fat goes down with strength workouts and protein, and enough food to feel strong.'}, true)`;
    return;
  }
  const [moved] = await sql`UPDATE companion_settings SET goal_band = 'stay' WHERE athlete_id = ${s.athleteId} AND goal_band = 'lose' RETURNING 1`;
  if (!moved) return;
  await sql`INSERT INTO journal_notes (athlete_id, kind, body, from_ai) VALUES (${s.athleteId}, 'message', ${ru ? 'Твой вес уже низкий для твоего роста, поэтому цель теперь «Держать вес». Ешь столько, чтобы хватало сил.' : 'Your weight is now low for your height, so your goal is "Stay as I am" from today. Please eat enough to feel strong.'}, true)`;
  await log(s.athleteId, 'system', 'goal_moved');
}

// ---------- before the money runs out ----------

/** One email to both readers when 80% of the month is used, and again if the limit was raised and that one gets close too. */
export async function warnOfLimit(now = new Date()): Promise<boolean> {
  const l = await testLimits();
  if (!l.coachId || l.monthLimitUsd <= 0 || !emailEnabled()) return false;
  const spent = await monthSpent(true);
  if (spent < l.monthLimitUsd * 0.8) return false;
  const mark = `${now.toISOString().slice(0, 7)}:${l.monthLimitUsd}`;
  const [mine] = await sql`INSERT INTO app_meta (key, value) VALUES ('food_test_warned', ${mark}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE app_meta.value <> EXCLUDED.value RETURNING 1`;
  if (!mine) return false;
  const to = await sql`SELECT email FROM athletes WHERE id IN ${sql([l.coachId, l.backupId].filter((x): x is string => !!x))} AND email IS NOT NULL`;
  const sent = await Promise.allSettled(to.map((t) => sendEmail(t.email as string, 'Food test: 80% of the AI limit is used', `The food assistant for the WhatsApp group has used $${spent.toFixed(2)} of $${l.monthLimitUsd} this month.

Nothing has stopped. At the limit people can still write and safety messages still work, but the assistant stops answering until next month or until you raise the limit:
${(process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/$/, '')}/coach/food-test

Noskov Fitness`)));
  if (sent.some((r) => r.status === 'fulfilled')) return true;
  await sql`DELETE FROM app_meta WHERE key = 'food_test_warned' AND value = ${mark}`;
  logger.warn('food test limit email not sent; will try again');
  return false;
}

// ---------- the console page ----------

async function ideas() {
  const [now] = await sql`INSERT INTO app_meta (key, value) VALUES ('food_test_ideas', 'seeded') ON CONFLICT (key) DO NOTHING RETURNING 1`;
  if (now) for (const [i, x] of FIRST_IDEAS.entries()) await sql`INSERT INTO companion_ideas (en, ru, position) VALUES (${x.en}, ${x.ru}, ${i})`;
  return (await sql`SELECT i.id, i.en, i.ru, i.active, count(w.id)::int AS shown, count(w.id) FILTER (WHERE w.idea_reply = 'yes')::int AS accepted FROM companion_ideas i LEFT JOIN journal_weeks w ON w.idea_id = i.id GROUP BY i.id ORDER BY i.position, i.created_at`)
    .map((r) => ({ id: r.id as string, en: r.en as string, ru: r.ru as string, active: !!r.active, shown: r.shown as number, accepted: r.accepted as number }));
}

/** Head coaches see the page. Names with what someone wrote or how they are doing are only for the two readers they agreed to. */
export async function page(user: User): Promise<CoachFoodTest> {
  const [limits, spent, list, all, team] = await Promise.all([testLimits(), monthSpent(true), ideas(), allSettings(), coaches()]);
  if (!user.isCoach && user.id !== limits.coachId && user.id !== limits.backupId && !all.some((s) => s.test && owns(user, s))) throw new InputError('This page is for the coaches of the food test.', 403);
  const rows = all.filter((s) => s.test && s.companion && (reads(user, s) || (owns(user, s) && !s.consentAt))), ids = rows.map((s) => s.athleteId), none = !ids.length;
  const [names, days, weighs, costs, alerts, weeks, invited, others] = await Promise.all([
    none ? [] : sql`SELECT id, name FROM athletes WHERE id IN ${sql(ids)}`,
    none ? [] : sql`SELECT athlete_id, count(DISTINCT date) FILTER (WHERE complete)::int AS full_days, max(at) FILTER (WHERE kind = 'entry') AS last FROM journal_entries WHERE athlete_id IN ${sql(ids)} GROUP BY athlete_id`,
    none ? [] : sql`SELECT athlete_id, count(*)::int AS n FROM journal_weights WHERE athlete_id IN ${sql(ids)} GROUP BY athlete_id`,
    none ? [] : sql`SELECT athlete_id, sum(cost_usd)::float8 AS total, coalesce(sum(cost_usd) FILTER (WHERE at >= date_trunc('month', now())), 0)::float8 AS month FROM ai_runs WHERE test AND athlete_id IN ${sql(ids)} GROUP BY athlete_id`,
    none ? [] : sql`SELECT id, athlete_id, kind, created_at FROM journal_alerts WHERE athlete_id IN ${sql(ids)} AND handled_at IS NULL ORDER BY created_at`,
    none ? [] : sql`SELECT id, athlete_id, week::text AS week, idea, idea_reply, blocker, blocker_at FROM journal_weeks WHERE athlete_id IN ${sql(ids)} AND blocker IS NOT NULL ORDER BY blocker_at DESC LIMIT 200`,
    sql`SELECT a.id, a.name FROM companion_offers o JOIN athletes a ON a.id = o.athlete_id WHERE o.invited AND NOT EXISTS (SELECT 1 FROM companion_settings s WHERE s.athlete_id = a.id) ORDER BY a.name`,
    sql`SELECT a.id, a.name FROM athletes a WHERE NOT EXISTS (SELECT 1 FROM companion_settings s WHERE s.athlete_id = a.id) AND NOT EXISTS (SELECT 1 FROM companion_offers o WHERE o.athlete_id = a.id AND o.invited) ORDER BY a.name`,
  ]);
  const of = <T extends Record<string, any>>(xs: Iterable<T>, id: string) => [...xs].filter((x) => x.athlete_id === id), name = new Map([...names].map((r) => [r.id as string, r.name as string]));
  const rank = { waiting: 0, on: 1, paused: 2, start: 3, closed: 4, ended: 5, off: 6 };
  const testers = await Promise.all(rows.map(async (s) => {
    const id = s.athleteId, state = stateOf(s), read = reads(user, s), d = of(days, id)[0], c = of(costs, id)[0], open = read ? of(alerts, id) : [], today = localClock(new Date(), s.timeZone).date;
    const upTo = s.endsOn && s.endsOn < today ? s.endsOn : today;
    return {
      id, name: name.get(id) ?? '', state, canRead: read, hold: !!s.hold, alerts: open.map((a) => ({ id: a.id as string, label: alertLabel(a.kind as string), level: alertLevel(a.kind as string), createdAt: new Date(a.created_at as string).toISOString() })),
      days: s.startedOn ? Math.max(1, Math.round((Date.parse(upTo) - Date.parse(s.startedOn)) / DAY) + 1) : 0, fullDays: (d?.full_days as number | undefined) ?? 0, weighIns: (of(weighs, id)[0]?.n as number | undefined) ?? 0,
      lastEntry: d?.last ? new Date(d.last as string).toISOString() : null, goal: s.goalBand, lowWeight: read && (await lowWeight(s)), graph: read && (state === 'on' || state === 'paused') ? (open.length || s.hold ? 'resting' as const : (await measure(s)).state) : null,
      costUsd: (c?.total as number | undefined) ?? 0, monthCostUsd: (c?.month as number | undefined) ?? 0, until: s.endsOn ?? limits.until, ownUntil: !!s.freeUntil,
    };
  }));
  return {
    canChange: user.isCoach, aiOn: !!getClient(), emailOn: emailEnabled(), coaches: team,
    limits: { ...limits, spentUsd: Math.round(spent * 100) / 100, taken: await taken() },
    testers: testers.sort((a, b) => b.alerts.length - a.alerts.length || rank[a.state] - rank[b.state] || a.name.localeCompare(b.name)),
    answers: weeks.map((w) => ({ id: w.id as string, athleteId: w.athlete_id as string, name: name.get(w.athlete_id as string) ?? '', week: w.week as string, text: w.blocker as string, at: new Date(w.blocker_at as string).toISOString() })),
    ideas: list, invited: invited.map((r) => ({ id: r.id as string, name: r.name as string })),
    others: user.isCoach ? others.map((r) => ({ id: r.id as string, name: r.name as string })) : [],
  };
}

const head = (user: User) => { if (!user.isCoach) throw new InputError('Only the head coach can change this.', 403); };
const isDate = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));

export async function changeLimits(user: User, i: Partial<TestLimits>): Promise<CoachFoodTest> {
  head(user);
  const now = await testLimits(), next = { ...now, ...i }, team = await coaches();
  const between = (v: number, lo: number, hi: number, what: string) => { if (!(v >= lo && v <= hi)) throw new InputError(`${what}: use a number from ${lo} to ${hi}.`); };
  between(next.monthLimitUsd, 0, 5000, 'The limit for the test'); between(next.personLimitUsd, 0, 200, 'The limit per person'); between(next.places, 0, 1000, 'Places');
  if (!Number.isInteger(next.places)) throw new InputError('Places: use a whole number.');
  if (i.until !== undefined && !isDate(i.until)) throw new InputError('Choose a valid date.');
  for (const id of [i.coachId, i.backupId]) if (id && !team.some((c) => c.id === id)) throw new InputError('Choose someone who coaches.');
  if (next.coachId && next.coachId === next.backupId) throw new InputError('Choose two different people.');
  if (i.open && !next.coachId) throw new InputError('First choose who talks with people when something is open.');
  await setTestLimits(i);
  return page(user);
}

export async function changeIdea(user: User, i: { id?: string; en?: string; ru?: string; active?: boolean; remove?: boolean }): Promise<CoachFoodTest> {
  head(user);
  const text = (v: string | undefined) => v?.trim().slice(0, 200), en = text(i.en), ru = text(i.ru);
  if (i.id && !/^[\da-f-]{36}$/i.test(i.id)) throw new InputError('Invalid request.');
  if ((!i.id && !(en && ru)) || en === '' || ru === '') throw new InputError('Write the idea in both languages.');
  if (!i.id) await sql`INSERT INTO companion_ideas (en, ru, active, position) VALUES (${en!}, ${ru!}, ${!!i.active}, (SELECT coalesce(max(position), 0) + 1 FROM companion_ideas))`;
  else if (i.remove) await sql`DELETE FROM companion_ideas WHERE id = ${i.id}`;
  else await sql`UPDATE companion_ideas SET en = coalesce(${en ?? null}, en), ru = coalesce(${ru ?? null}, ru), active = coalesce(${i.active ?? null}, active) WHERE id = ${i.id}`;
  return page(user);
}

/** One person: a last day of their own, their goal, or an invitation by hand. */
export async function changePerson(user: User, i: { athleteId: string; until?: string | null; goal?: GoalBand; invite?: boolean }): Promise<CoachFoodTest> {
  const s = await settingsOf(i.athleteId);
  if (i.invite !== undefined) {
    head(user);
    if (s) throw new InputError('This person already has Food settings.');
    if (!(await testLimits()).coachId) throw new InputError('First choose who talks with people when something is open.');
    if (!(await sql`SELECT 1 FROM athletes WHERE id = ${i.athleteId}`).length) throw new InputError('Unknown person.', 404);
    await sql`INSERT INTO companion_offers (athlete_id, invited) VALUES (${i.athleteId}, ${i.invite}) ON CONFLICT (athlete_id) DO UPDATE SET invited = EXCLUDED.invited, dismissed_at = NULL`;
    return page(user);
  }
  if (!s?.test || !owns(user, s)) throw new InputError('Only the two people who read this journal can change it.', 403);
  if (i.until !== undefined) {
    if (i.until !== null && (!isDate(i.until) || i.until < nyDay())) throw new InputError('Choose a day from today on.');
    await sql`UPDATE companion_settings SET free_until = ${i.until} WHERE athlete_id = ${i.athleteId}`;
    await log(i.athleteId, 'coach', 'free_until', { by: user.id, until: i.until });
  }
  if (i.goal !== undefined) {
    if (i.goal === 'lose' && !canLose(await latestKg(i.athleteId), s.heightCm)) throw new InputError(`Their weight is low for their height (BMI under ${LOSE_MIN_BMI}).`);
    await sql`UPDATE companion_settings SET goal_band = ${i.goal} WHERE athlete_id = ${i.athleteId}`;
    await log(i.athleteId, 'coach', 'goal', { by: user.id, goal: i.goal });
  }
  return page(user);
}
