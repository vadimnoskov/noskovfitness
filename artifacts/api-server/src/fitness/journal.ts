/**
 * The client's side of the Food Journal (decision 0055): writing entries, the wrap-up, weight, their own choices, and
 * answering what their coach sent. An entry is saved first and read by Claude after, so nothing they write waits for,
 * or is lost with, the Companion.
 */
import { sql } from '@workspace/fitness-db';
import { NO_NUMBERS, SWITCHED_OFF, addNutrition, foodNutrition, losingTooFast, lowIntake, roundNutrition, scanSafety, shownName, weightTrend, type GoalBand, type NumbersPick, type Nutrition, type SafetyKind } from '@workspace/fitness-core';
import type { AppJournal, AppJournalEntry, AppJournalNote, AppJournalStart, JournalNumbers, JournalWrap } from '@workspace/api-zod';
import type { User } from './accounts';
import { InputError } from './logging';
import { MAX_PHOTOS, PHOTO_COUNT, photoAt, photosOf, setPhotos } from './journal-photos';
import { jpegFrom, plainJpeg } from './media';
import { CONSENT_VERSION, log, numbersCols, raise, settingsOf, stateOf, type Settings } from './companion';
import { forClient, numbersSeen } from './balance';
import { mayAsk, mayReply, read, safetyFirst, type Food } from './journal-ai';
import { checkGoal, chooseGoal, setAvoid, testInfo } from './food-test';
import { answerWeek, weekFor } from './food-week';

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const plus = (d: string, n: number) => iso(Date.parse(`${d}T12:00:00Z`) + n * 86400000);
/** A date someone's phone can show right now, or up to two weeks back (yesterday's dinner). */
export function journalDay(date: string): string {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) throw new InputError('Choose a valid date.');
  if (date > iso(Date.now() + 14 * 3600000)) throw new InputError("You can't write in a day that hasn't come yet.");
  if (date < iso(Date.now() - 15 * 86400000)) throw new InputError('You can add to the last two weeks.');
  return date;
}
const firstName = async (id: string | null, ru: boolean) => (id ? shownName((await sql`SELECT name FROM athletes WHERE id = ${id}`)[0]?.name, ru) : '');

async function active(user: User): Promise<Settings> {
  const s = await settingsOf(user.id);
  if (!s || stateOf(s) !== 'on') throw new InputError("Your journal isn't open right now. Pull down to refresh.", 403);
  return s;
}

/** Only what this client may see now; the rest never leaves the server. */
export function numbersIn(n: Nutrition | null, seen: NumbersPick): JournalNumbers | null {
  if (!n || (!seen.macros && !seen.calories && !seen.fiber)) return null;
  const r = roundNutrition(n);
  return { kcal: seen.calories ? r.kcal : null, protein: seen.macros ? r.protein : null, carbs: seen.macros ? r.carbs : null, fat: seen.macros ? r.fat : null, fiber: seen.fiber ? r.fiber : null };
}
/** What was found in an entry whose message is one of our fixed ones: someone who needs a person, or a message that doesn't belong here. */
const SUPPORT = new Set(['self_harm', 'emergency', 'eating_disorder', 'restriction', 'medical', 'distress', 'off_topic', 'rude', 'inappropriate']);
/** Remarks about food that were saved before decision 0059 stay in the database, but nobody is shown them. */
export const replyShown = (e: Record<string, any>): string | null => ((e.safety && SUPPORT.has(e.safety)) || mayReply({ isFood: !!e.is_food, body: e.body }) ? e.reply ?? null : null);
const entryOut = (e: Record<string, any>, seen: NumbersPick): AppJournalEntry => ({
  id: e.id, kind: e.kind, at: new Date(e.at).toISOString(), date: e.day, body: e.body, photos: (e.photos as number) ?? 0, status: e.status,
  title: e.title ?? null, foods: ((e.foods as Food[] | null) ?? []).map((f) => (f.amount && !f.name.toLowerCase().includes(f.amount.toLowerCase()) ? `${f.name}, ${f.amount}` : f.name)),
  reply: replyShown(e), question: e.question ?? null, answer: e.answer ?? null, rating: e.rating ?? null, numbers: numbersIn(e.nutrition ?? null, seen), support: !!e.safety && SUPPORT.has(e.safety) && !!e.reply,
  coachNote: e.coach_note ?? null, wrap: (e.wrap as JournalWrap | null) ?? null, complete: !!e.complete,
});
const ENTRY = sql`e.*, e.date::text AS day, ${PHOTO_COUNT}`;
const mine = async (user: User, id: string) => {
  if (!UUID.test(id)) throw new InputError('That entry is not here any more.', 404);
  const [e] = await sql`SELECT ${ENTRY} FROM journal_entries e WHERE e.id = ${id} AND e.athlete_id = ${user.id}`;
  if (!e) throw new InputError('That entry is not here any more.', 404);
  return e;
};
/** A "try" asks how it went from the sixth day on. */
export const noteOut = (n: Record<string, any>): AppJournalNote => ({
  id: n.id, kind: n.kind, body: n.body, createdAt: new Date(n.created_at).toISOString(), reply: n.reply ?? null, outcome: n.outcome ?? null,
  askOutcome: n.kind === 'try' && n.reply === 'yes' && !n.outcome && Date.now() - Date.parse(n.replied_at ?? n.created_at) >= 5 * 86400000,
});

export async function view(user: User, date: string, opened = false): Promise<AppJournal> {
  const day = journalDay(date), s = await settingsOf(user.id), state = stateOf(s);
  const empty: AppJournal = { state, date: day, coachName: await firstName(s?.coachId ?? null, user.language === 'ru'), days: [], entries: [], day: null, wrapped: false, usual: [], notes: [],
    weight: { on: false, unit: user.units, value: null, lastDate: null, lastValue: null, change: null, changeDays: null }, numbers: { ...NO_NUMBERS, shown: false, canChoose: false, offerCalories: false, macrosIn: 'grams', noted: false, choice: false, firstWeek: false },
    checkIns: { offered: false, on: false, hour: 19 }, quiet: false, assistantOff: s?.hold === SWITCHED_OFF, agreedBefore: !!s?.consentAt && s.consentCoachId === s.coachId, balance: null, test: s?.test ? await testInfo(s, user.language === 'ru') : null, week: null,
    // Moved to other readers with something already written: the start screen says that they can read that too.
    kept: state === 'start' && (!s!.consentAt || s!.consentCoachId !== s!.coachId || (s!.test && s!.consentBackupId !== s!.backupId)) && !!(await sql`SELECT 1 FROM journal_entries WHERE athlete_id = ${user.id} LIMIT 1`).length };
  if (!s || state !== 'on') return empty;
  if (opened) await log(user.id, 'client', 'opened', { date: day });
  const [entries, counts, usual, notes, weights, thinks, balance, week, seen] = await Promise.all([
    sql`SELECT ${ENTRY} FROM journal_entries e WHERE e.athlete_id = ${user.id} AND e.date = ${day} ORDER BY e.at`,
    sql`SELECT date::text AS date, count(*)::int AS n FROM journal_entries WHERE athlete_id = ${user.id} AND kind = 'entry' AND date BETWEEN ${plus(day, -6)} AND ${plus(day, 6)} GROUP BY date`,
    sql`SELECT id, name FROM journal_foods WHERE athlete_id = ${user.id} AND uses >= 2 ORDER BY uses DESC, last_used DESC LIMIT 8`,
    sql`SELECT * FROM journal_notes WHERE athlete_id = ${user.id} AND closed_at IS NULL AND coalesce(reply, 'yes') = 'yes' AND outcome IS NULL ORDER BY created_at DESC LIMIT 5`,
    sql`SELECT date::text AS date, value::float8 AS value FROM journal_weights WHERE athlete_id = ${user.id} AND unit = ${user.units} ORDER BY date`,
    mayAsk(s),
    forClient(s),
    weekFor(s),
    numbersSeen(s),
  ]);
  const n = new Map(counts.map((c) => [c.date as string, c.n as number]));
  const parts = entries.map((e) => e.nutrition as Nutrition | null).filter((x): x is Nutrition => !!x);
  const ws = weights.map((w) => ({ date: w.date as string, value: w.value as number })), last = ws.at(-1), trend = s.hold ? null : weightTrend(ws, day);
  return {
    ...empty,
    days: Array.from({ length: 7 }, (_, i) => plus(day, i - 6)).map((d) => ({ date: d, entries: n.get(d) ?? 0 })),
    entries: entries.map((e) => entryOut(e, seen)), day: numbersIn(addNutrition(parts), seen), wrapped: entries.some((e) => e.kind === 'wrap'),
    usual: usual.map((u) => ({ id: u.id as string, name: u.name as string })), notes: notes.map(noteOut),
    weight: { on: s.weight, unit: user.units, value: ws.find((w) => w.date === day)?.value ?? null, lastDate: last?.date ?? null, lastValue: last?.value ?? null, change: trend?.change ?? null, changeDays: trend?.days ?? null },
    // shown, choice and firstWeek are for phones with an older version of the app.
    numbers: { ...seen, macrosIn: s.macrosIn, noted: s.numbersNoted, shown: seen.macros || seen.fiber, choice: s.ownNumbers.macros || s.ownNumbers.fiber, firstWeek: false }, checkIns: { offered: s.checkIns && !s.hold, on: s.checkInsChoice, hour: s.checkInHour }, quiet: !!s.hold || !thinks, balance, week,
  };
}

export async function start(user: User, i: AppJournalStart): Promise<AppJournal> {
  const day = journalDay(i.date), s = await settingsOf(user.id), state = stateOf(s);
  if (!s || s.test || state === 'off') throw new InputError("Your journal isn't open right now. Pull down to refresh.", 403);
  if (state !== 'start') return view(user, day);
  if (!i.agree) throw new InputError('Tick the box to start.');
  const allergies = i.allergies.trim().slice(0, 300);
  const health = { pregnant: i.pregnant, eatingDisorder: i.eatingDisorder, diabetes: i.diabetes, kidney: i.kidney, allergies };
  const [a] = await sql`SELECT birth_year FROM athletes WHERE id = ${user.id}`;
  const young = s.adult === false || (!!a?.birth_year && new Date().getFullYear() - Number(a.birth_year) < 19);
  // An eating disorder, now or before, or a teenager: a person looks first. The other answers only make the Companion more careful.
  const first = i.eatingDisorder || young;
  await sql`UPDATE companion_settings SET consent_at = now(), consent_version = ${CONSENT_VERSION}, consent_coach_id = coach_id, health = ${sql.json(health as never)}, time_zone = ${zone(i.timeZone)},
      started_on = coalesce(started_on, ${day}), hold = CASE WHEN ${first} THEN 'start' ELSE hold END WHERE athlete_id = ${user.id}`;
  await log(user.id, 'client', 'agreed', { version: CONSENT_VERSION, coach: s.coachId });
  if (first) await raise(user.id, 'start', { detail: i.eatingDisorder ? 'Eating disorder, now or before' : 'Under 19' });
  return view(user, day);
}
export const zone = (z: string | undefined): string => { try { if (z) { new Intl.DateTimeFormat('en-US', { timeZone: z }); return z.slice(0, 60); } } catch { /* unknown zone */ } return 'America/New_York'; };

/** Photos as the phone sent them, checked and without location and camera details (base64). */
function plainPhotos(sent: string[]): string[] {
  const photos = sent.slice(0, MAX_PHOTOS + 1).map(jpegFrom).filter((b) => b !== null);
  if (sent.length > MAX_PHOTOS) throw new InputError(`Up to ${MAX_PHOTOS} photos in one entry.`);
  if (photos.length < sent.length) throw new InputError('That photo could not be read. Try another one (JPEG, up to 3 MB).');
  return photos.map((p) => plainJpeg(p).toString('base64'));
}

export async function add(user: User, i: { clientId: string; date: string; body: string; photo?: string; photos?: string[]; usualId?: string; seconds?: number; timeZone?: string }): Promise<AppJournalEntry> {
  const s = await active(user), day = journalDay(i.date), body = i.body.trim().slice(0, 2000);
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(i.clientId)) throw new InputError('Invalid request.');
  if (i.timeZone && i.timeZone !== s.timeZone) await sql`UPDATE companion_settings SET time_zone = ${zone(i.timeZone)} WHERE athlete_id = ${user.id}`;
  const usual = i.usualId && UUID.test(i.usualId) ? (await sql`SELECT * FROM journal_foods WHERE id = ${i.usualId} AND athlete_id = ${user.id}`)[0] : undefined;
  // `photo` is how the app sent it before there could be several.
  const photos = plainPhotos(i.photos ?? (i.photo ? [i.photo] : []));
  if (!body && !photos.length && !usual) throw new InputError('Write what you had, or add a photo.');
  const [n] = await sql`SELECT count(*)::int AS n FROM journal_entries WHERE athlete_id = ${user.id} AND date = ${day}`;
  if ((n!.n as number) >= 60) throw new InputError("That's a lot for one day. Add the rest to one of the entries.");
  const seconds = i.seconds && i.seconds > 0 && i.seconds < 3600 ? Math.round(i.seconds * 10) / 10 : null;
  const foods = (usual?.foods as Food[] | undefined) ?? [], mode = usual ? 'usual' : photos.length ? 'photo' : 'text';
  const made = await sql.begin(async (tx) => {
    const [e] = await tx`INSERT INTO journal_entries (athlete_id, client_id, date, body, mode, seconds, status, title, is_food, foods, nutrition)
      VALUES (${user.id}, ${i.clientId}, ${day}, ${usual ? body || (usual.name as string) : body}, ${mode}, ${seconds}, ${usual ? 'done' : s.hold ? 'saved' : 'pending'}, ${usual ? (usual.name as string) : null}, ${!!usual}, ${tx.json(foods as never)}, ${usual ? tx.json(addNutrition(foods.map(foodNutrition)) as never) : null})
      ON CONFLICT (athlete_id, client_id) DO NOTHING RETURNING id`;
    if (e && photos.length) await setPhotos(tx as never, e.id as string, photos);
    return e?.id as string | undefined;
  });
  if (made) {
    if (usual) await sql`UPDATE journal_foods SET uses = uses + 1, last_used = now() WHERE id = ${usual.id}`;
    await log(user.id, 'client', 'entry', { mode, seconds, date: day, ...(photos.length > 1 ? { photos: photos.length } : {}) });
    if (body) await safetyFirst(s, made, body, user.language);
  }
  const [e] = await sql`SELECT ${ENTRY} FROM journal_entries e WHERE e.athlete_id = ${user.id} AND e.client_id = ${i.clientId}`;
  return entryOut(e!, await numbersSeen(await settingsOf(user.id) ?? s));
}

export async function think(user: User, id: string): Promise<AppJournalEntry> {
  await active(user); await mine(user, id);
  await read(id);
  const e = await mine(user, id);
  return entryOut(e, await numbersSeen((await settingsOf(user.id))!));
}

export async function change(user: User, i: { id: string; action: 'answer' | 'skip' | 'edit' | 'rate' | 'delete'; text?: string; rating?: number; keepPhotos?: number[]; addPhotos?: string[] }): Promise<AppJournalEntry | null> {
  const s = await active(user), e = await mine(user, i.id), text = (i.text ?? '').trim().slice(0, 2000);
  const again = s.hold ? 'saved' : 'pending';
  switch (i.action) {
    case 'answer':
      if (!text) throw new InputError('Write something first.');
      await sql`UPDATE journal_entries SET answer = ${text.slice(0, 500)}, status = ${again} WHERE id = ${i.id}`;
      await log(user.id, 'client', 'answered');
      await safetyFirst(s, i.id, text, user.language);
      break;
    case 'skip': await sql`UPDATE journal_entries SET answer = '' WHERE id = ${i.id}`; await log(user.id, 'client', 'skipped'); break;
    case 'edit': {
      // Only an entry has photos, and an app from before this sends neither list: then the photos stay as they are.
      const touched = e.kind === 'entry' && !!(i.keepPhotos || i.addPhotos?.length), had = touched ? await photosOf(i.id) : [];
      const keep = new Set(i.keepPhotos ?? had.keys()), photos = [...had.filter((_, n) => keep.has(n)), ...plainPhotos(touched ? i.addPhotos ?? [] : [])];
      if (photos.length > MAX_PHOTOS) throw new InputError(`Up to ${MAX_PHOTOS} photos in one entry.`);
      if (!text && !(touched ? photos.length : e.photos)) throw new InputError('Write what you had, or add a photo.');
      // Read again from scratch; what was understood stays on screen until then.
      await sql.begin(async (tx) => {
        if (touched) await setPhotos(tx as never, i.id, photos);
        await tx`UPDATE journal_entries SET body = ${text}, answer = NULL, question = NULL, reply = NULL, rating = NULL, status = ${again} WHERE id = ${i.id}`;
      });
      await log(user.id, 'client', 'corrected');
      if (text) await safetyFirst(s, i.id, text, user.language);
      break;
    }
    case 'rate': {
      const r = i.rating === 1 ? 1 : i.rating === -1 ? -1 : null;
      await sql`UPDATE journal_entries SET rating = ${r} WHERE id = ${i.id}`;
      await log(user.id, 'client', 'rated', { rating: r, model: e.model });
      break;
    }
    case 'delete': await sql`DELETE FROM journal_entries WHERE id = ${i.id}`; await log(user.id, 'client', 'deleted'); return null;
  }
  const now = await mine(user, i.id);
  return entryOut(now, await numbersSeen((await settingsOf(user.id))!));
}

export async function wrap(user: User, i: { clientId: string; date: string; wrap: JournalWrap; body: string; complete: boolean }): Promise<AppJournal> {
  const s = await active(user), day = journalDay(i.date), body = i.body.trim().slice(0, 2000);
  const lvl = (n: number | null) => (n === 1 || n === 2 || n === 3 ? n : null);
  const w = { hunger: lvl(i.wrap.hunger), energy: lvl(i.wrap.energy), stress: lvl(i.wrap.stress) };
  const status = body && !s.hold ? 'pending' : 'saved';
  // One wrap-up a day: saving again changes it.
  const [e] = await sql`INSERT INTO journal_entries (athlete_id, client_id, date, kind, body, status, wrap, complete) VALUES (${user.id}, ${`wrap-${day}`}, ${day}, 'wrap', ${body}, ${status}, ${sql.json(w)}, ${i.complete})
    ON CONFLICT (athlete_id, client_id) DO UPDATE SET body = EXCLUDED.body, wrap = EXCLUDED.wrap, complete = EXCLUDED.complete, status = CASE WHEN journal_entries.body = EXCLUDED.body THEN journal_entries.status ELSE EXCLUDED.status END RETURNING id`;
  await log(user.id, 'client', 'wrapped', { ...w, complete: i.complete, date: day });
  if (body && scanSafety(body)) await safetyFirst(s, e!.id as string, body, user.language);
  if (i.complete) await checkIntake(user.id);
  return view(user, day);
}

/** Very little food on days the client called complete: a person should look (decision 0055). Days still being read don't count. */
export async function checkIntake(athleteId: string): Promise<void> {
  const rows = await sql`SELECT date::text AS date, bool_or(complete) AS complete, bool_or(kind = 'entry' AND status IN ('pending', 'failed')) AS open, bool_or(is_food) AS any_food,
      json_agg(nutrition) FILTER (WHERE nutrition IS NOT NULL) AS parts FROM journal_entries WHERE athlete_id = ${athleteId} AND date > current_date - 8 GROUP BY date`;
  const days = rows.map((r) => ({ date: r.date as string, complete: !!r.complete, kcalHigh: r.open || !r.any_food ? null : addNutrition((r.parts as Nutrition[] | null) ?? [])?.kcal.high ?? null }));
  if (lowIntake(days)) await raise(athleteId, 'low_intake' satisfies SafetyKind);
}

export async function weigh(user: User, i: { date: string; value: number | null }): Promise<AppJournal> {
  const s = await active(user), day = journalDay(i.date);
  if (!s.weight) throw new InputError('Weight is off in your journal.', 403);
  if (i.value === null) await sql`DELETE FROM journal_weights WHERE athlete_id = ${user.id} AND date = ${day}`;
  else {
    const [lo, hi] = user.units === 'kg' ? [30, 320] : [66, 700];
    if (!Number.isFinite(i.value) || i.value < lo! || i.value > hi!) throw new InputError('Check the number.');
    await sql`INSERT INTO journal_weights (athlete_id, date, value, unit) VALUES (${user.id}, ${day}, ${Math.round(i.value * 10) / 10}, ${user.units}) ON CONFLICT (athlete_id, date) DO UPDATE SET value = EXCLUDED.value, unit = EXCLUDED.unit`;
  }
  await log(user.id, 'client', i.value === null ? 'weight_removed' : 'weighed', { date: day });
  const all = await sql`SELECT date::text AS date, value::float8 AS value FROM journal_weights WHERE athlete_id = ${user.id} AND unit = ${user.units}`;
  if (losingTooFast(weightTrend(all.map((w) => ({ date: w.date as string, value: w.value as number })), day))) await raise(user.id, 'fast_loss');
  await checkGoal(s, user.language === 'ru', user.units);
  return view(user, day);
}

export async function choose(user: User, i: { date: string; numbers?: boolean; macros?: boolean; calories?: boolean; fiber?: boolean; macrosIn?: 'grams' | 'percent'; checkIns?: boolean; graphColors?: 'green' | 'cream'; goal?: GoalBand; goalWeight?: number | null; avoid?: string; week?: boolean }): Promise<AppJournal> {
  const s = await active(user), day = journalDay(i.date);
  // `numbers` comes from phones with an older version of the app: one switch for protein and fiber.
  const picked = Object.entries({ macros: i.macros ?? i.numbers, calories: i.calories, fiber: i.fiber ?? i.numbers }).filter(([, v]) => v !== undefined);
  if (picked.length) {
    const seen = await numbersSeen(s), pick = Object.fromEntries(picked) as Partial<NumbersPick>;
    if (!seen.canChoose || (pick.calories && !seen.offerCalories)) throw new InputError('Your coach keeps this setting for now.', 403);
    await sql`UPDATE companion_settings SET ${sql({ ...numbersCols({ ...s, ownNumbers: { ...s.ownNumbers, ...pick } }), ...(Object.values(pick).some(Boolean) ? { numbers_noted: true } : {}) } as never)} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', 'numbers', pick);
  }
  if (i.macrosIn !== undefined) {
    await sql`UPDATE companion_settings SET macros_in = ${i.macrosIn} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', 'macros_in', { in: i.macrosIn });
  }
  if (i.checkIns !== undefined) {
    await sql`UPDATE companion_settings SET check_ins_choice = ${i.checkIns} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', 'evening_email', { on: i.checkIns });
  }
  if (i.graphColors !== undefined) {
    await sql`UPDATE companion_settings SET graph_colors = ${i.graphColors} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', 'graph_colors', { colors: i.graphColors });
  }
  if (i.goal !== undefined || i.goalWeight !== undefined) await chooseGoal(s, i.goal, i.goalWeight, user.units);
  if (i.avoid !== undefined) await setAvoid(s, i.avoid);
  if (i.week !== undefined && s.test) {
    await sql`UPDATE companion_settings SET week_on = ${i.week} WHERE athlete_id = ${user.id}`;
    await log(user.id, 'client', 'week_switch', { on: i.week });
  }
  return view(user, day);
}

export async function answerMyWeek(user: User, i: { date: string; id: string; idea?: 'yes' | 'second' | 'no'; avoid?: string; blocker?: string; close?: boolean }): Promise<AppJournal> {
  await answerWeek(user, i);
  return view(user, journalDay(i.date));
}

export async function answerNote(user: User, i: { date: string; id: string; reply?: 'yes' | 'no'; outcome?: 'helped' | 'same' | 'not_tried' }): Promise<AppJournal> {
  await active(user);
  if (!UUID.test(i.id)) throw new InputError('Invalid request.');
  if (i.reply) await sql`UPDATE journal_notes SET reply = ${i.reply}, replied_at = now() WHERE id = ${i.id} AND athlete_id = ${user.id} AND closed_at IS NULL`;
  if (i.outcome) await sql`UPDATE journal_notes SET outcome = ${i.outcome} WHERE id = ${i.id} AND athlete_id = ${user.id} AND kind = 'try'`;
  await log(user.id, 'client', i.outcome ? 'outcome' : 'note_answered', { answer: i.outcome ?? i.reply });
  return view(user, journalDay(i.date));
}

export async function photo(user: User, id: string, n = 0): Promise<{ photo: string }> {
  await mine(user, id);
  const p = await photoAt(id, n);
  if (!p) throw new InputError('Photo not found.', 404);
  return { photo: `data:image/jpeg;base64,${p}` };
}

/** Everything they wrote goes, with what was made from it. The Journal then starts over with the first screen. */
export async function erase(user: User, date: string, confirm: string): Promise<AppJournal> {
  if (confirm.trim().toUpperCase() !== 'DELETE') throw new InputError('Type DELETE to confirm.');
  const s = await settingsOf(user.id);
  if (!s) throw new InputError("Your journal isn't open right now. Pull down to refresh.", 403);
  await sql.begin(async (tx) => {
    for (const t of ['journal_entries', 'journal_foods', 'journal_weights', 'journal_notes', 'journal_sheets', 'journal_alerts', 'journal_events', 'journal_weeks']) await tx`DELETE FROM ${tx(t)} WHERE athlete_id = ${user.id}`;
    await tx`UPDATE companion_settings SET consent_at = NULL, consent_version = NULL, consent_coach_id = NULL, health = NULL, started_on = NULL,
      -- Starting over doesn't bring back an assistant that a coach switched off.
      hold = CASE WHEN hold = ${SWITCHED_OFF} THEN hold END, numbers_choice = false, my_macros = false, my_calories = false, my_fiber = false, macros_in = 'grams', numbers_noted = false WHERE athlete_id = ${user.id}`;
    // In Food Assistant they set these themselves, so they go too.
    await tx`UPDATE companion_settings SET consent_backup_id = NULL, goal_band = NULL, goal_weight = NULL, height_cm = NULL, paused_at = NULL WHERE athlete_id = ${user.id} AND test`;
  });
  await log(user.id, 'client', 'erased');
  return view(user, date);
}
