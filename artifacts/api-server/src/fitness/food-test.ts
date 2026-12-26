/**
 * Food Assistant (decisions 0057, 0060 and 0063): Food for members without a private coach. This file has the start they
 * do by themselves and its rules, their own switches, the warnings before the AI money runs out, and what the console's
 * Food page shows about it: who needs someone, messages that don't belong here, answers, limits, whole challenges, and
 * the patterns "Your week" looks for. Who has it is decided in companion.ts.
 */
import { sql } from '@workspace/fitness-db';
import { FIRST_PATTERNS, LOSE_MIN_BMI, LOW_BMI, SPENDING_NEAR, goalReached, isLow, isMisuse, localClock, mayLose, shownName, toKg, warningDraft, type GoalBand } from '@workspace/fitness-core';
import type { AppFoodTest, AppFoodTestStart, AppJournal, CoachFoodTest } from '@workspace/api-zod';
import type { User } from './accounts';
import { InputError } from './logging';
import { emailEnabled, sendEmail } from './email';
import { getClient } from './ai-notes';
import { logger } from '../lib/logger';
import { GROWN, NOT_YET, TEST_CONSENT_VERSION, aiSettings, alertLabel, alertLevel, allSettings, coaches, foodChallenges, giveToChallenge, log, onlyAge, owns, raise, reads, setFoodChallenge, setTestLimits, settingsOf, spending, stateOf, testLimits, type Settings, type TestLimits } from './companion';
import { latestKg, lowWeight, measure } from './balance';
import { journalDay, view, zone } from './journal';
import { makeNow } from './food-week';

const DAY = 86400000;
const nyDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
// ---------- their side ----------

const readersOf = async (ids: (string | null)[], ru: boolean) => {
  const list = ids.filter((x): x is string => !!x), rows = list.length ? await sql`SELECT id, name FROM athletes WHERE id IN ${sql(list)}` : [];
  return list.map((id) => shownName(rows.find((r) => r.id === id)?.name, ru)).filter(Boolean);
};
const canLose = (kg: number | null, cm: number | null) => kg === null || cm === null || mayLose(kg, cm);

/** What only this version of the Food tab shows. */
export async function testInfo(s: Settings, ru: boolean): Promise<AppFoodTest> {
  const kg = await latestKg(s.athleteId);
  return { readers: await readersOf([s.coachId, s.backupId], ru), goal: s.goalBand, goalWeight: s.goalWeight, avoid: s.health?.allergies ?? '', canLose: canLose(kg, s.heightCm), lowWeight: kg !== null && s.heightCm !== null && isLow(kg, s.heightCm), loseMinBmi: LOSE_MIN_BMI, lowBmi: LOW_BMI, week: s.weekOn, insulin: !!s.health?.insulin, askAge: s.adult === null, onlyAge: onlyAge(s), under18: s.adult === false };
}

export async function step(user: User, i: { date: string; action: 'not_now' | 'again' | 'pause' | 'resume' | 'adult' | 'under18' }): Promise<AppJournal> {
  const day = journalDay(i.date), s = await settingsOf(user.id), state = stateOf(s);
  const wrong = () => new InputError("That isn't open right now. Pull down to refresh.", 403);
  if (!s?.test) throw wrong();
  if (i.action === 'not_now') {
    // The card on Today goes away; the Food tab stays for later. After a health answer that isn't for this version it is Food itself that goes, until a coach turns it on again.
    if (state === 'closed') { await sql`UPDATE companion_settings SET companion = false WHERE athlete_id = ${user.id}`; await log(user.id, 'client', 'food', { food: 'off' }); }
    else if (state !== 'start') throw wrong();
    await sql`INSERT INTO companion_offers (athlete_id, dismissed_at) VALUES (${user.id}, now()) ON CONFLICT (athlete_id) DO UPDATE SET dismissed_at = now()`;
    return view(user, day);
  }
  if (i.action === 'again') {
    if (state !== 'closed') throw wrong();
    await sql`UPDATE companion_settings SET hold = CASE WHEN hold = ${NOT_YET} THEN NULL ELSE hold END, adult = CASE WHEN adult THEN true END WHERE athlete_id = ${user.id}`;
  } else if (i.action === 'adult' || i.action === 'under18') {
    // "Are you 18 or older?" comes before everything else, so a no leaves nothing behind but the no.
    if (state !== 'start' || s.adult !== null) throw wrong();
    await sql`UPDATE companion_settings SET adult = ${i.action === 'adult'} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', i.action);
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
  if (s.adult === null) throw new InputError('First tell us if you are 18 or older. Pull down to refresh.');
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
  const goalWeight = checkGoalWeight(i.goal, i.goalWeight ?? null, i.weight, i.heightCm, user.units);
  const insulin = i.diabetes && i.insulin;
  const health = { pregnant: false, eatingDisorder: false, kidney: false, diabetes: i.diabetes, insulin, allergies: (i.allergies ?? '').trim().slice(0, 300) };
  await sql.begin(async (tx) => {
    await tx`UPDATE companion_settings SET consent_at = now(), consent_version = ${TEST_CONSENT_VERSION}, consent_coach_id = coach_id, consent_backup_id = backup_id, health = ${tx.json(health as never)}, time_zone = ${zone(i.timeZone)},
        goal_band = ${i.goal}, goal_weight = ${goalWeight}, height_cm = ${Math.round(i.heightCm * 10) / 10}, started_on = coalesce(started_on, ${day}), hold = CASE WHEN ${insulin} THEN 'start' ELSE hold END WHERE athlete_id = ${user.id}`;
    await tx`INSERT INTO journal_weights (athlete_id, date, value, unit) VALUES (${user.id}, ${day}, ${Math.round(i.weight * 10) / 10}, ${user.units}) ON CONFLICT (athlete_id, date) DO UPDATE SET value = EXCLUDED.value, unit = EXCLUDED.unit`;
  });
  await log(user.id, 'client', 'agreed', { version: TEST_CONSENT_VERSION, coach: s.coachId, backup: s.backupId });
  // The start screen already told them how this goal works at a low weight.
  if (i.goal === 'lose' && isLow(toKg(i.weight, user.units), i.heightCm)) await log(user.id, 'system', 'low_weight');
  if (insulin) await raise(user.id, 'start', { detail: 'Diabetes, and takes insulin or pills or is not sure. The doctor should know they are starting.' });
  return view(user, day);
}

/** A goal weight is optional, on the right side of today's weight, and never one that is low for the height. No date: nobody can promise one. */
function checkGoalWeight(goal: GoalBand, value: number | null, now: number | null, heightCm: number | null, units: string): number | null {
  if (value === null || goal === 'stay') return null;
  if (!(value >= 50 && value <= 700)) throw new InputError('Check your goal weight.');
  if (now !== null && (goal === 'lose' ? value >= now : value <= now)) throw new InputError(goal === 'lose' ? 'Your goal weight should be lower than your weight now.' : 'Your goal weight should be higher than your weight now.');
  if (goal === 'lose' && heightCm && isLow(toKg(value, units), heightCm)) throw new InputError('That goal weight is low for your height. Please choose a higher one, or leave it empty.');
  return Math.round(value * 10) / 10;
}

/** Food they don't eat, in their own words. They can change it any time. */
export async function setAvoid(s: Settings, text: string) {
  if (!s.test || !s.health) throw new InputError('Your coach keeps this setting for now.', 403);
  await sql`UPDATE companion_settings SET health = jsonb_set(health, '{allergies}', to_jsonb(${text.trim().slice(0, 300)}::text)) WHERE athlete_id = ${s.athleteId}`;
  await log(s.athleteId, 'client', 'avoid');
}

/** Their own goal, any time. A new goal starts without the old goal weight. */
export async function chooseGoal(s: Settings, chosen: GoalBand | undefined, goalWeight: number | null | undefined, units: string) {
  if (!s.test) throw new InputError('Your coach keeps this setting for now.', 403);
  const goal = chosen ?? s.goalBand;
  if (!goal) throw new InputError('Choose a goal first.');
  if (goalWeight !== undefined) {
    const kg = await latestKg(s.athleteId), value = checkGoalWeight(goal, goalWeight, kg === null ? null : kg / toKg(1, units), s.heightCm, units);
    await sql`UPDATE companion_settings SET goal_weight = ${value} WHERE athlete_id = ${s.athleteId}`;
    await log(s.athleteId, 'client', 'goal_weight');
  }
  if (goal === s.goalBand) return;
  if (goal === 'lose' && !canLose(await latestKg(s.athleteId), s.heightCm)) throw new InputError('Your weight is already low for your height, so please choose another goal.');
  await sql`UPDATE companion_settings SET goal_band = ${goal}, goal_weight = CASE WHEN ${goalWeight === undefined} THEN NULL ELSE goal_weight END WHERE athlete_id = ${s.athleteId}`;
  await log(s.athleteId, 'client', 'goal', { goal });
}

/** After a weigh-in. At their goal weight the goal becomes staying there. With the goal "Lose body fat slowly": at a low weight they are told once how it works now, and far below that the goal ends by itself. */
export async function checkGoal(s: Settings, ru: boolean, units: string) {
  if (!s.test) return;
  if (s.goalWeight !== null && goalReached(s.goalBand, await latestKg(s.athleteId), toKg(s.goalWeight, units))) {
    const [done] = await sql`UPDATE companion_settings SET goal_band = 'stay', goal_weight = NULL WHERE athlete_id = ${s.athleteId} AND goal_band = ${s.goalBand} RETURNING 1`;
    if (!done) return;
    await sql`INSERT INTO journal_notes (athlete_id, kind, body, from_ai) VALUES (${s.athleteId}, 'message', ${ru ? 'Твоя цель по весу достигнута! Теперь цель «Держать вес». Поменять её можно в «Настройках еды».' : 'You reached your goal weight! Your goal is "Stay as I am" from today. You can change it in Food settings.'}, true)`;
    await log(s.athleteId, 'system', 'goal_reached');
    return;
  }
  if (s.goalBand !== 'lose') return;
  if (canLose(await latestKg(s.athleteId), s.heightCm)) {
    if (!(await lowWeight(s)) || (await sql`SELECT 1 FROM journal_events WHERE athlete_id = ${s.athleteId} AND type = 'low_weight' LIMIT 1`).length) return;
    await log(s.athleteId, 'system', 'low_weight');
    await sql`INSERT INTO journal_notes (athlete_id, kind, body, from_ai) VALUES (${s.athleteId}, 'message', ${ru ? 'Твой вес уже низкий для твоего роста, поэтому есть меньше не нужно. Дальше жир уходит от силовых тренировок и белка, а еды должно хватать на силы.' : 'Your weight is already low for your height, so there is no need to eat less. From here, body fat goes down with strength workouts and protein, and enough food to feel strong.'}, true)`;
    return;
  }
  const [moved] = await sql`UPDATE companion_settings SET goal_band = 'stay', goal_weight = NULL WHERE athlete_id = ${s.athleteId} AND goal_band = 'lose' RETURNING 1`;
  if (!moved) return;
  await sql`INSERT INTO journal_notes (athlete_id, kind, body, from_ai) VALUES (${s.athleteId}, 'message', ${ru ? 'Твой вес уже низкий для твоего роста, поэтому цель теперь «Держать вес». Ешь столько, чтобы хватало сил.' : 'Your weight is now low for your height, so your goal is "Stay as I am" from today. Please eat enough to feel strong.'}, true)`;
  await log(s.athleteId, 'system', 'goal_moved');
}

// ---------- before the money runs out ----------

const usd = (n: number) => `$${n.toFixed(2)}`;
const consoleFood = () => `${(process.env.PUBLIC_APP_URL || 'https://app.noskovfitness.com').replace(/\/$/, '')}/coach/food`;
/** Said once per month, limit and step: also with two servers, and again when the limit was raised and that one gets close too. */
async function once(key: string, mark: string, to: string[], subject: string, text: string): Promise<boolean> {
  if (!to.length) return false;
  const [mine] = await sql`INSERT INTO app_meta (key, value) VALUES (${key}, ${mark}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE app_meta.value <> EXCLUDED.value RETURNING 1`;
  if (!mine) return false;
  const sent = await Promise.allSettled(to.map((t) => sendEmail(t, subject, `${text}\n\nNoskov Fitness`)));
  if (sent.some((r) => r.status === 'fulfilled')) return true;
  await sql`DELETE FROM app_meta WHERE key = ${key} AND value = ${mark}`;
  logger.warn({ key }, 'food limit email not sent; will try again');
  return false;
}

/**
 * Emails before a limit stops anyone: when it will be reached within a week at this pace, at 80%, and when it is
 * reached. For Food Assistant to its two readers, for 1:1 coaching to the head coaches. Someone close to the limit per
 * person is named too, by first name.
 */
export async function warnOfLimit(now = new Date()): Promise<number> {
  if (!emailEnabled()) return 0;
  const l = await testLimits(), month = now.toISOString().slice(0, 7);
  const mails = async (ids: (string | null)[]) => { const list = ids.filter((x): x is string => !!x); return (list.length ? await sql`SELECT email FROM athletes WHERE id IN ${sql(list)} AND email IS NOT NULL` : []).map((r) => r.email as string); };
  const heads = (await sql`SELECT id FROM athletes WHERE is_coach`).map((r) => r.id as string);
  let n = 0;
  for (const [what, test, limit, to] of [['Food Assistant', true, l.monthLimitUsd, [l.coachId, l.backupId]], ['1:1 coaching', false, (await aiSettings()).monthLimitUsd, heads]] as const) {
    if (limit <= 0 || (test && !l.coachId)) continue;
    const x = await spending(test, limit, now);
    if (x.level === 'ok' || x.spentUsd <= 0) continue;
    const day = x.reachedOn ? new Date(`${x.reachedOn}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }) : null;
    const subject = x.level === 'reached' ? `${what}: the AI limit is reached` : x.level === 'near' ? `${what}: 80% of the AI limit is used` : `${what}: the AI limit will be reached around ${day}`;
    const lines = [`${what} has used ${usd(x.spentUsd)} of $${limit} this month, about ${usd(x.perDayUsd)} a day.`,
      x.level === 'reached' ? 'People can still write and safety messages still work, but the assistant does not answer until next month or until you raise the limit.'
        : `Nothing has stopped. ${day ? `At this pace the limit is reached around ${day}, and then the assistant stops answering.` : 'At this pace it lasts until the end of the month.'}`,
      ...(x.suggestedUsd ? [`$${x.suggestedUsd} would be enough for this month at this pace. You can raise it here, in Settings:`] : ['You can change the limit here, in Settings:'])];
    if (await once(`food_warned_${test ? 'assistant' : 'coaching'}`, `${month}:${limit}:${x.level}`, await mails([...to]), subject, `${lines[0]}\n\n${lines[1]}\n\n${lines[2]}\n${consoleFood()}`)) n++;
  }
  if (l.coachId && l.personLimitUsd > 0) for (const p of await sql`SELECT a.id, a.name, sum(r.cost_usd)::float8 AS usd FROM ai_runs r JOIN athletes a ON a.id = r.athlete_id WHERE r.test AND r.at >= date_trunc('month', now()) GROUP BY a.id HAVING sum(r.cost_usd) >= ${l.personLimitUsd * SPENDING_NEAR}`) {
    const name = String(p.name).split(' ')[0]!;
    if (await once(`food_warned_person:${p.id}`, `${month}:${l.personLimitUsd}`, await mails([l.coachId, l.backupId]), `Food Assistant: ${name} is close to the limit per person`, `${name} writes a lot and has used ${usd(p.usd as number)} of the $${l.personLimitUsd} for one person this month. At the limit the assistant stops answering ${name} until next month.\n\nYou can raise the limit per person here, in Settings:\n${consoleFood()}`)) n++;
  }
  return n;
}

// ---------- the console page ----------

/** The first patterns are written once; after that the list is the coaches' own. */
async function patterns() {
  await sql.begin(async (tx) => {
    const [now] = await tx`INSERT INTO app_meta (key, value) VALUES ('food_patterns', 'seeded') ON CONFLICT (key) DO NOTHING RETURNING 1`;
    if (now) for (const [n, p] of FIRST_PATTERNS.entries()) {
      const [made] = await tx`INSERT INTO companion_patterns (name, sees, why_en, why_ru, position) VALUES (${p.name}, ${p.sees}, ${p.why.en}, ${p.why.ru}, ${n}) RETURNING id`;
      for (const [k, x] of p.ideas.entries()) await tx`INSERT INTO companion_ideas (pattern_id, en, ru, active, position) VALUES (${made!.id}, ${x.en}, ${x.ru}, true, ${k})`;
    }
  });
  const [list, ideas] = await Promise.all([
    sql`SELECT p.*, (SELECT count(*)::int FROM journal_weeks w WHERE w.pattern_id = p.id) AS shown FROM companion_patterns p ORDER BY p.position, p.created_at`,
    sql`SELECT i.id, i.pattern_id, i.en, i.ru, count(w.id)::int AS shown, count(w.id) FILTER (WHERE (w.idea_id = i.id AND w.idea_reply = 'yes') OR (w.idea2_id = i.id AND w.idea_reply = 'second'))::int AS accepted
      FROM companion_ideas i LEFT JOIN journal_weeks w ON i.id IN (w.idea_id, w.idea2_id) WHERE i.pattern_id IS NOT NULL GROUP BY i.id ORDER BY i.position, i.created_at`,
  ]);
  return list.map((p) => ({ id: p.id as string, name: p.name as string, sees: p.sees as string, whyEn: p.why_en as string, whyRu: p.why_ru as string, active: !!p.active, shown: p.shown as number,
    ideas: ideas.filter((i) => i.pattern_id === p.id).map((i) => ({ id: i.id as string, en: i.en as string, ru: i.ru as string, shown: i.shown as number, accepted: i.accepted as number })) }));
}

/** Head coaches see the page. Names with what someone wrote or how they are doing are only for the two readers they agreed to. */
export async function page(user: User): Promise<CoachFoodTest> {
  await giveToChallenge();
  const [limits, list, all, team] = await Promise.all([testLimits(), patterns(), allSettings(), coaches()]);
  if (!user.isCoach && user.id !== limits.coachId && user.id !== limits.backupId && !all.some((s) => s.test && owns(user, s))) throw new InputError('This page is for the two people who read these journals.', 403);
  const rows = all.filter((s) => s.test && s.companion && s.adult !== false && (reads(user, s) || (owns(user, s) && !s.consentAt))), ids = rows.map((s) => s.athleteId), none = !ids.length;
  const [names, days, weighs, costs, alerts, weeks, spent, on, challenges] = await Promise.all([
    none ? [] : sql`SELECT id, name, language FROM athletes WHERE id IN ${sql(ids)}`,
    none ? [] : sql`SELECT athlete_id, count(DISTINCT date) FILTER (WHERE complete)::int AS full_days, max(at) FILTER (WHERE kind = 'entry') AS last FROM journal_entries WHERE athlete_id IN ${sql(ids)} GROUP BY athlete_id`,
    none ? [] : sql`SELECT athlete_id, count(*)::int AS n FROM journal_weights WHERE athlete_id IN ${sql(ids)} GROUP BY athlete_id`,
    none ? [] : sql`SELECT athlete_id, sum(cost_usd)::float8 AS total, coalesce(sum(cost_usd) FILTER (WHERE at >= date_trunc('month', now())), 0)::float8 AS month FROM ai_runs WHERE test AND athlete_id IN ${sql(ids)} GROUP BY athlete_id`,
    none ? [] : sql`SELECT id, athlete_id, kind, detail, created_at, (SELECT count(*)::int FROM journal_events v WHERE v.athlete_id = journal_alerts.athlete_id AND v.type = 'warned') AS warnings FROM journal_alerts WHERE athlete_id IN ${sql(ids)} AND handled_at IS NULL ORDER BY created_at`,
    none ? [] : sql`SELECT id, athlete_id, week::text AS week, idea, idea_reply, blocker, blocker_at FROM journal_weeks WHERE athlete_id IN ${sql(ids)} AND blocker IS NOT NULL ORDER BY blocker_at DESC LIMIT 200`,
    spending(true, limits.monthLimitUsd),
    foodChallenges(),
    sql`SELECT c.id::text AS id, c.name, c.ends::text AS ends, count(m.athlete_id)::int AS people, count(m.athlete_id) FILTER (WHERE s.companion AND s.test AND NOT m.minor)::int AS assistant, count(m.athlete_id) FILTER (WHERE s.companion AND s.test AND NOT m.minor AND s.consent_at IS NOT NULL)::int AS started,
        count(m.athlete_id) FILTER (WHERE s.companion AND NOT s.test)::int AS coaching, count(m.athlete_id) FILTER (WHERE NOT s.companion AND s.coach_id IS NOT NULL AND NOT m.minor)::int AS turned_off,
        count(m.athlete_id) FILTER (WHERE m.minor AND NOT (coalesce(s.companion, false) AND NOT s.test))::int AS under18
      FROM challenges c LEFT JOIN (SELECT x.challenge_id, x.athlete_id, NOT coalesce(${GROWN}, y.adult, true) AS minor FROM challenge_members x JOIN athletes a ON a.id = x.athlete_id LEFT JOIN companion_settings y ON y.athlete_id = x.athlete_id) m ON m.challenge_id = c.id LEFT JOIN companion_settings s ON s.athlete_id = m.athlete_id WHERE c.ends >= ${nyDay()} GROUP BY c.id ORDER BY c.starts, c.name`,
  ]);
  const of = <T extends Record<string, any>>(xs: Iterable<T>, id: string) => [...xs].filter((x) => x.athlete_id === id), name = new Map([...names].map((r) => [r.id as string, r.name as string]));
  const rank = { waiting: 0, on: 1, paused: 2, start: 3, closed: 4, ended: 5, off: 6 };
  const testers = await Promise.all(rows.map(async (s) => {
    const id = s.athleteId, state = stateOf(s), read = reads(user, s), d = of(days, id)[0], c = of(costs, id)[0], open = read ? of(alerts, id).filter((a) => !isMisuse(a.kind)) : [], today = localClock(new Date(), s.timeZone).date;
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
    limits, spending: spent,
    challenges: challenges.map((c) => ({ id: c.id as string, name: c.name as string, ends: c.ends as string, on: on.includes(c.id as string), people: c.people as number, assistant: c.assistant as number, started: c.started as number, coaching: c.coaching as number, turnedOff: c.turned_off as number, under18: c.under18 as number })),
    testers: testers.sort((a, b) => b.alerts.length - a.alerts.length || rank[a.state] - rank[b.state] || a.name.localeCompare(b.name)),
    answers: weeks.map((w) => ({ id: w.id as string, athleteId: w.athlete_id as string, name: name.get(w.athlete_id as string) ?? '', week: w.week as string, text: w.blocker as string, at: new Date(w.blocker_at as string).toISOString() })),
    patterns: list,
    flags: [...alerts].filter((a) => isMisuse(a.kind) && rows.some((s) => s.athleteId === a.athlete_id && reads(user, s))).reverse().map((a) => { const who = [...names].find((x) => x.id === a.athlete_id), ru = who?.language === 'ru';
      return { id: a.id as string, athleteId: a.athlete_id as string, name: (who?.name as string | undefined) ?? '', label: alertLabel(a.kind as string), text: (a.detail as string | null) ?? null, createdAt: new Date(a.created_at as string).toISOString(), warnings: a.warnings as number, draft: warningDraft(shownName(who?.name, ru), ru ? 'ru' : 'en') }; }),
  };
}

const head = (user: User) => { if (!user.isCoach) throw new InputError('Only the head coach can change this.', 403); };
const isDate = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));

export async function changeLimits(user: User, i: Partial<TestLimits>): Promise<CoachFoodTest> {
  head(user);
  const now = await testLimits(), next = { ...now, ...i }, team = await coaches();
  const between = (v: number, lo: number, hi: number, what: string) => { if (!(v >= lo && v <= hi)) throw new InputError(`${what}: use a number from ${lo} to ${hi}.`); };
  between(next.monthLimitUsd, 0, 5000, 'The limit for everyone together'); between(next.personLimitUsd, 0, 200, 'The limit per person');
  if (i.until !== undefined && !isDate(i.until)) throw new InputError('Choose a valid date.');
  for (const id of [i.coachId, i.backupId]) if (id && !team.some((c) => c.id === id)) throw new InputError('Choose someone who coaches.');
  if (next.coachId && next.coachId === next.backupId) throw new InputError('Choose two different people.');
  await setTestLimits(i);
  return page(user);
}

/** Everyone in the challenge at once, and whoever joins later. */
export async function changeChallenge(user: User, i: { challengeId: string; on: boolean }): Promise<CoachFoodTest> {
  head(user);
  if (!(await sql`SELECT 1 FROM challenges WHERE id::text = ${i.challengeId} AND ends >= ${nyDay()}`).length) throw new InputError('That challenge is over or not there any more.', 404);
  const l = await testLimits();
  if (i.on && !l.coachId) throw new InputError('First choose who talks with people when something is open.');
  if (i.on && nyDay() > l.until) throw new InputError('The "Free until" date has passed. Choose a later one first.');
  await setFoodChallenge(i.challengeId, i.on);
  return page(user);
}

const ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const checkId = (id: string | undefined) => { if (id !== undefined && !ID.test(id)) throw new InputError('Invalid request.'); };
const words = (v: string | undefined, max: number) => v?.trim().slice(0, max);

/** One step up: the order is the priority. */
async function moveUp(table: 'companion_patterns' | 'companion_ideas', id: string) {
  await sql.begin(async (tx) => {
    const list = await tx`SELECT id FROM ${tx(table)} ${table === 'companion_ideas' ? tx`WHERE pattern_id = (SELECT pattern_id FROM companion_ideas WHERE id = ${id})` : tx``} ORDER BY position, created_at FOR UPDATE`;
    const ids = list.map((r) => r.id as string), at = ids.indexOf(id);
    if (at > 0) ids.splice(at - 1, 2, id, ids[at - 1]!);
    for (const [n, x] of ids.entries()) await tx`UPDATE ${tx(table)} SET position = ${n} WHERE id = ${x}`;
  });
}

export async function changePattern(user: User, i: { id?: string; name?: string; sees?: string; whyEn?: string; whyRu?: string; active?: boolean; up?: boolean; remove?: boolean }): Promise<CoachFoodTest> {
  head(user); checkId(i.id);
  const v = { name: words(i.name, 80), sees: words(i.sees, 500), why_en: words(i.whyEn, 250), why_ru: words(i.whyRu, 250) };
  if (Object.values(v).some((x) => x === '') || (!i.id && Object.values(v).some((x) => !x))) throw new InputError('Fill in the name, what we see, and why it matters in both languages.');
  if (!i.id) await sql`INSERT INTO companion_patterns (name, sees, why_en, why_ru, position) VALUES (${v.name!}, ${v.sees!}, ${v.why_en!}, ${v.why_ru!}, (SELECT coalesce(max(position), 0) + 1 FROM companion_patterns))`;
  else if (i.remove) await sql`DELETE FROM companion_patterns WHERE id = ${i.id}`;
  else if (i.up) await moveUp('companion_patterns', i.id);
  else {
    if (i.active && !(await sql`SELECT 1 FROM companion_ideas WHERE pattern_id = ${i.id}`).length) throw new InputError('Add an idea first: a pattern without ideas has nothing to offer.');
    await sql`UPDATE companion_patterns SET name = coalesce(${v.name ?? null}, name), sees = coalesce(${v.sees ?? null}, sees), why_en = coalesce(${v.why_en ?? null}, why_en), why_ru = coalesce(${v.why_ru ?? null}, why_ru), active = coalesce(${i.active ?? null}, active) WHERE id = ${i.id}`;
  }
  return page(user);
}

export async function changeIdea(user: User, i: { id?: string; patternId?: string; en?: string; ru?: string; up?: boolean; remove?: boolean }): Promise<CoachFoodTest> {
  head(user); checkId(i.id); checkId(i.patternId);
  const en = words(i.en, 200), ru = words(i.ru, 200);
  if ((!i.id && !(en && ru)) || en === '' || ru === '') throw new InputError('Write the idea in both languages.');
  if (!i.id) {
    if (!i.patternId || !(await sql`SELECT 1 FROM companion_patterns WHERE id = ${i.patternId}`).length) throw new InputError('Choose a pattern for this idea.');
    await sql`INSERT INTO companion_ideas (pattern_id, en, ru, active, position) VALUES (${i.patternId}, ${en!}, ${ru!}, true, (SELECT coalesce(max(position), 0) + 1 FROM companion_ideas WHERE pattern_id = ${i.patternId}))`;
  } else if (i.remove) {
    await sql`DELETE FROM companion_ideas WHERE id = ${i.id}`;
    await sql`UPDATE companion_patterns p SET active = false WHERE active AND NOT EXISTS (SELECT 1 FROM companion_ideas x WHERE x.pattern_id = p.id)`;
  } else if (i.up) await moveUp('companion_ideas', i.id);
  else await sql`UPDATE companion_ideas SET en = coalesce(${en ?? null}, en), ru = coalesce(${ru ?? null}, ru) WHERE id = ${i.id}`;
  return page(user);
}

/** One person: a last day of their own, their goal, or "Your week" right now. */
export async function changePerson(user: User, i: { athleteId: string; until?: string | null; goal?: GoalBand; week?: boolean }): Promise<CoachFoodTest> {
  const s = await settingsOf(i.athleteId);
  if (!s?.test || !owns(user, s)) throw new InputError('Only the two people who read this journal can change it.', 403);
  if (i.week) await makeNow(s);
  if (i.until !== undefined) {
    if (i.until !== null && (!isDate(i.until) || i.until < nyDay())) throw new InputError('Choose a day from today on.');
    await sql`UPDATE companion_settings SET free_until = ${i.until} WHERE athlete_id = ${i.athleteId}`;
    await log(i.athleteId, 'coach', 'free_until', { by: user.id, until: i.until });
  }
  if (i.goal !== undefined) {
    if (i.goal === 'lose' && !canLose(await latestKg(i.athleteId), s.heightCm)) throw new InputError(`Their weight is low for their height (BMI under ${LOSE_MIN_BMI}).`);
    await sql`UPDATE companion_settings SET goal_band = ${i.goal}, goal_weight = NULL WHERE athlete_id = ${i.athleteId} AND goal_band IS DISTINCT FROM ${i.goal}`;
    await log(i.athleteId, 'coach', 'goal', { by: user.id, goal: i.goal });
  }
  return page(user);
}
