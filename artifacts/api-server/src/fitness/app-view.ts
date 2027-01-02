/**
 * What the phone app sees: the same data as Today, History and the workout page, turned into plain, typed shapes
 * (text lines written BTWB style, scores as text, a log form description). The phone shows these as they come and
 * never needs the engine's internal workout objects. The shapes are in lib/api-spec (App*).
 */
import { nameOf, liftPlan, liftSets, scoreText, workoutLines, workoutTitle, toIndoor, bestOf, scoreValue, estimateMinutes, workMinutes, FAMILY_BY_ID, demoFile, type Workout, type Result, type Stimulus, type MovementPrescription, type Comparison, type WorkoutTags, type Implement } from '@workspace/fitness-core';
import { liveDemoFor, mediaBase } from './demos';
import { personToday, visibleThrough } from './ahead';
import { sql, syncFollower, mondayOf } from '@workspace/fitness-db';
import { detailFor, warmUpAt, stimulusAt, planAt } from './details';
import type { AppProgress, AppHistory, AppDemo, AppLogForm, AppMe, AppPlanned, AppResult, AppToday, AppWorkout } from '@workspace/api-zod';
import * as logging from './logging';
import * as data from './data';
import * as accounts from './accounts';
import { randomBytes } from 'node:crypto';
import { jpegFrom, mediaUrl, photosEnabled, putJpeg } from './media';
import * as intake from './intake';
import { iconOpened } from './activity';
import { noteFor } from './notes';
import { currentPause } from './pause';
import { membershipOf } from './billing';
import { featuresOf } from './companion';
import { programOfAthlete, GROUP_ID } from './data';
import * as challenge from './challenge';

type Row = Awaited<ReturnType<typeof logging.myResults>>[number];
type Past = Awaited<ReturnType<typeof logging.previousOn>>[number];

/**
 * What the log form needs to edit a result entered in the app (Edit on Today's Done box): the raw score, the notes
 * without the "Scaled: ..." line (sent back as scaling), the weights used per movement, and whether it was indoors.
 */
const editOf = (r: Row): AppResult['edit'] => {
  if (!r.editable) return null;
  const lines: string[] = String(r.notes ?? '').split('\n');
  const scaled = lines.filter((l) => l.startsWith('Scaled: ')).map((l) => l.slice(8));
  const used = (r.performed?.movements ?? []).flatMap((m, index) => {
    const l = m.load;
    const value = l && !l.percentOf ? l.female ?? l.male : undefined;
    const male = l && !l.percentOf ? l.male ?? l.female : undefined;
    return value !== undefined || male !== undefined ? [{ index, female: value ?? male!, male: male ?? value! }] : [];
  });
  return {
    score: r.score ?? {}, scaling: scaled.join('; ') || null, notes: lines.filter((l) => !l.startsWith('Scaled: ')).join('\n').trim() || null,
    used, indoor: !!(r.performed as { indoor?: boolean } | undefined)?.indoor,
  };
};

const resultOf = (r: Row): AppResult => ({
  id: r.id, date: r.date, workoutId: r.workout.id, dayId: r.dayId ?? null, title: workoutTitle(r.workout),
  score: scoreText({ score: r.score, completed: r.completed }, r.performed ?? r.workout), rx: !!r.rx, completed: !!r.completed,
  notes: r.notes ?? null, editable: !!r.editable, edit: editOf(r), ...(r.score?.sets?.length ? { sets: r.score.sets } : {}),
});

/** An earlier result on the same workout (previousOn has no workout columns: the workout is known). */
const pastOf = (p: Past, w: Workout, dayId?: string | null): AppResult => ({
  id: p.id, date: p.date, workoutId: w.id, dayId: dayId ?? null, title: workoutTitle(w),
  score: scoreText({ score: p.score, completed: p.completed } as Pick<Result, 'score' | 'completed'>, w), rx: !!p.rx, completed: !!p.completed,
  notes: p.notes ?? null, editable: false, ...((p.score as Result['score'])?.sets?.length ? { sets: (p.score as Result['score']).sets } : {}),
});

const loadOf = (m: MovementPrescription, sex: 'male' | 'female') => {
  const l = m.load;
  const value = l && !l.percentOf ? (sex === 'female' ? l.female ?? l.male : l.male ?? l.female) : undefined;
  return value !== undefined && l ? { value, unit: l.unit } : null;
};

/** What the log sheet needs: the score type, the time cap, each movement's weight (to change if scaled), lift sets. */
export function logFormOf(w: Workout, sex: 'male' | 'female'): AppLogForm {
  const s = w.structure;
  const lift = liftPlan(w) ?? null;
  return {
    // A lift every 2 minutes may be written without a score; its weights are the score.
    scoreType: lift ? 'load' : w.scoreType,
    lift,
    capMin: s.kind === 'for-time' && s.capMin ? s.capMin : null,
    movements: w.movements.map((m, index) => ({ index, name: nameOf(m.movement), load: loadOf(m, sex) })),
    lifts: liftSets(w)?.map((l) => ({ index: l.index, name: l.name, sets: l.scheme.length })) ?? (lift?.kind === 'max' || !lift ? null : [{ index: 0, name: lift.sets[0]!.name, sets: lift.sets.length }]),
  };
}

const stimulusOf = (s: Stimulus | undefined): AppPlanned['stimulus'] => s ? {
  intent: s.intent, window: s.window ? { min: s.window.min, max: s.window.max } : null, rounds: s.rounds ?? null,
  checkpoints: s.checkpoints, scaleIf: s.scaleIf ?? null,
} : null;


/** How it should feel, in plain words (the chip over the workout). */
const EFFORT: Record<string, string> = {
  heavy: 'Heavy and slow', short: 'Fast and breathy', medium: 'Hard and fast', long: 'Steady and hard', endurance: 'Long and steady',
};
const GEAR: Partial<Record<Implement, string>> = {
  barbell: 'Barbell', dumbbell: 'Dumbbells', kettlebell: 'Kettlebell', medball: 'Med ball', sandbag: 'Sandbag', plate: 'Plate',
  rings: 'Rings', bar: 'Pull-up bar', parallettes: 'Parallettes', box: 'Box', rope: 'Rope', ghd: 'GHD', wall: 'Wall', sled: 'Sled',
  rower: 'Rower', 'air-bike': 'Bike', 'bike-erg': 'Bike', 'ski-erg': 'Ski erg', 'jump-rope': 'Jump rope', bench: 'Bench',
};

/** The chips over a workout: effort, about how long with the warm-up (to 5 minutes), what it needs; and the clock. */
export function summaryOf(w: Workout, tags: WorkoutTags | undefined, warmUpMin: number, stimulus: Stimulus | undefined): AppPlanned['summary'] {
  const s = w.structure;
  const sets = s.kind === 'sets' || s.kind === 'max';
  const effort = tags?.timeDomain && !(sets && tags.timeDomain !== 'heavy') ? EFFORT[tags.timeDomain] ?? null : sets ? 'Quality sets' : null;
  const work = stimulus?.window?.max ?? workMinutes(w) ?? (tags?.timeDomain === 'heavy' || sets ? 20 : estimateMinutes(w));
  const minutes = work !== undefined ? Math.max(5, Math.round((work + warmUpMin) / 5) * 5) : null;
  const gear = new Set<string>();
  for (const m of w.movements) {
    const imp = m.movement.implement ?? FAMILY_BY_ID[m.movement.family]?.implements[0];
    const name = imp ? GEAR[imp] : undefined;
    if (name) gear.add(name);
    if (m.movement.variant && /box/.test(m.movement.variant)) gear.add('Box');
  }
  const countdownMin = s.kind === 'amrap' || s.kind === 'emom' ? s.minutes ?? null : null;
  return { effort, minutes, equipment: gear.size ? [...gear] : ['No equipment'], countdownMin };
}

/**
 * The date a phone result is saved on. The app sends the day the workout was done (`dateChosen`, decision 0078); an edit
 * keeps the date it was saved with. Older copies of the app send the planned day: a missed weekday workout logged on
 * Saturday or Sunday of the same week (New York time) lands on the day it was done (decision 0047).
 */
export async function loggedOn(userId: string, d: { athleteId: string; date: string; dayId?: string; resultId?: string; dateChosen?: boolean }): Promise<string> {
  if (d.resultId) {
    const [old] = await sql`SELECT date::text AS date FROM results WHERE id = ${d.resultId}`;
    return (old?.date as string | undefined) ?? d.date;
  }
  if (d.dateChosen || d.athleteId !== userId || !d.dayId) return d.date;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const wd = new Date(`${today}T12:00:00Z`).getUTCDay();
  return (wd === 6 || wd === 0) && d.date < today && d.date >= mondayOf(today) ? today : d.date;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
/**
 * Monday to Sunday around a date: how many workouts are planned each day and whether the person logged one. A workout
 * they did on another day counts there and not on its own day (decision 0078).
 */
export async function weekOf(date: string, athleteId: string, opts?: { group?: string; skipSync?: boolean; through?: string | null }): Promise<AppToday['week']> {
  const d = new Date(`${date}T12:00:00Z`);
  const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(monday); x.setUTCDate(monday.getUTCDate() + i); return iso(x); });
  const group = opts?.group ?? (await programOfAthlete(athleteId));
  if (!opts?.skipSync) await syncFollower(group, GROUP_ID, days[0]!, days[6]!);
  const [planned, done] = await Promise.all([
    sql`SELECT d.date::text AS date, count(*)::int AS n FROM program_days d
      WHERE d.group_id = ${group} AND d.date BETWEEN ${days[0]!} AND ${days[6]!} AND d.status IN ('proposed','approved','done')
        AND NOT ${logging.doneElsewhere(athleteId)} GROUP BY d.date`,
    sql`SELECT DISTINCT r.date::text AS date FROM results r WHERE r.athlete_id = ${athleteId} AND r.date BETWEEN ${days[0]!} AND ${days[6]!}`,
  ]);
  const n = new Map(planned.map((r) => [String(r.date).slice(0, 10), Number(r.n)]));
  if (await challenge.hidesSunday(group, athleteId)) n.delete(days[6]!);
  // Later than this person can see (decision 0054): not shown as planned.
  if (opts?.through) for (const x of days) if (x > opts.through) n.delete(x);
  const logged = new Set(done.map((r) => String(r.date).slice(0, 10)));
  return days.map((x) => ({ date: x, planned: n.get(x) ?? 0, done: logged.has(x) }));
}

/** Olga's demo clips for this version's movements, once each, in workout order. Empty until MEDIA_BASE_URL is set. */
export function demosOf(w: Workout): AppDemo[] {
  const base = mediaBase();
  if (!base) return [];
  const seen = new Set<string>();
  const out: AppDemo[] = [];
  for (const m of w.movements) {
    const clip = liveDemoFor(m.movement);
    if (!clip || seen.has(clip.slug)) continue;
    seen.add(clip.slug);
    out.push({ name: nameOf(m.movement), slug: clip.slug, video: `${base}/${demoFile(clip)}.mp4`, poster: `${base}/${demoFile(clip)}.jpg` });
  }
  return out;
}

const asWrittenOf = (w: Workout) => w.originalText?.trim() ? w.originalText.trim() : null;

export async function today(date: string, athleteId: string, lang: 'en' | 'ru' = 'en', phoneToday?: string): Promise<AppToday> {
  const group = await programOfAthlete(athleteId);
  const now = personToday(phoneToday), limit = await visibleThrough(group, now), tooEarly = !!limit && date > limit;
  const d = new Date(`${date}T12:00:00Z`);
  const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
  await syncFollower(group, GROUP_ID, iso(monday), iso(sunday));
  // The last day written in the plan (the family plan too, which home and challenge programs follow): later days
  // aren't rest, they aren't planned yet.
  const [t, [person], home, week, note, [through], details] = await Promise.all([
    logging.getToday(date, athleteId, { group, skipSync: true, moves: true }),
    sql`SELECT sex FROM athletes WHERE id = ${athleteId}`,
    logging.onHomeTrack(athleteId),
    weekOf(date, athleteId, { group, skipSync: true, through: limit }),
    noteFor(athleteId, date, group, lang),
    sql`SELECT max(date)::text AS d FROM program_days WHERE group_id IN (${group}, ${GROUP_ID}) AND status <> 'skipped'`,
    detailFor(athleteId, group),
  ]);
  const sex = (person?.sex as 'male' | 'female' | undefined) ?? 'male';
  // "Can't run outside? Do this instead": the indoor version of a home-track workout with a run.
  const indoorOf = (w: Workout): AppPlanned['indoor'] => {
    const v = home ? toIndoor(w) : undefined;
    return v ? { title: v.workout.name ? workoutTitle(v.workout) : `${workoutTitle(w)} (indoor)`, lines: workoutLines(v.workout, { sex }), changes: v.changes, log: logFormOf(v.workout, sex), demos: demosOf(v.workout) } : null;
  };
  // A challenge program's Sunday is the park workout: only park people see it (decision 0047). A workout from another day
  // done on this date always shows.
  const planned = tooEarly || challenge.isSunday(date) && await challenge.hidesSunday(group, athleteId) ? t.planned.filter((p) => p.moved) : t.planned;
  const workouts = planned.map((p): AppPlanned => {
    // The workout above already shows this person's weights. Only a weight chosen for them is worth a line; that home
    // has no heavier pair than the written weight says nothing to them.
    const loadChanges = p.changes.flatMap((c) => {
      const why = c.why?.startsWith('coach') ? 'set by your coach' : c.why?.startsWith('what you used lately') ? 'based on your recent results' : null;
      return why ? [`${nameOf(p.workout.movements[c.index]!.movement)}: ${c.to} ${c.unit}, ${why}`] : [];
    });
    // How much of the warm-up, stimulus and plan this person sees (decision 0045).
    const warmUp = warmUpAt(p.warmUp.text, p.warmUp.minutes, details.warmUp);
    const summary = summaryOf(p.workout, p.tags as WorkoutTags | undefined, warmUp.minutes, p.stimulus);
    return {
      dayId: p.dayId, workoutId: p.standard.id, status: p.status as AppPlanned['status'], title: workoutTitle(p.standard),
      lines: workoutLines(p.workout, { sex }), asWritten: asWrittenOf(p.workout), location: p.location ?? null,
      changes: [...loadChanges, ...(p.rx.standard ? [] : p.rx.changes.map((c) => c.text))], suggestions: p.rx.standard ? [] : p.rx.suggestions,
      stimulus: stimulusAt(stimulusOf(p.stimulus), details.stimulus, summary.effort), warmUp,
      weaknessWork: p.weaknessWork ? { title: p.weaknessWork.title, lines: p.weaknessWork.lines, why: p.weaknessWork.why } : null,
      tips: planAt(p.coaching, details.plan),
      // Members don't get the volume warning (Vadim, 2026-12-28); coaches still do. Kept empty for installed apps that expect the list.
      volumeWarnings: [],
      previous: p.previous.map((x) => pastOf(x, p.standard)), previousCount: p.previousCount,
      best: p.best ? pastOf(p.best as Past, p.standard) : null,
      log: logFormOf(p.workout, sex),
      demos: demosOf(p.workout),
      summary,
      indoor: indoorOf(p.workout),
    };
  });
  const written = (through?.d as string | null) ?? null;
  return { date: t.date, checkIn: t.checkIn, workouts, results: t.results.map(resultOf), week, note, details, plannedThrough: limit && written && written > limit ? limit : written, visibleThrough: limit, challenge: await challenge.appChallenge(athleteId, date, lang, now) };
}

export async function history(athleteId: string, opts: { q?: string; offset?: number; limit?: number }): Promise<AppHistory> {
  const h = await logging.getHistory(athleteId, opts);
  return { results: h.results.map(resultOf), more: h.more, total: h.total };
}

export async function workout(workoutId: string, athleteId: string): Promise<AppWorkout> {
  const d = await logging.getWorkoutDetail(workoutId, athleteId);
  const [[person], details] = await Promise.all([sql`SELECT sex FROM athletes WHERE id = ${athleteId}`, detailFor(athleteId)]);
  const sex = (person?.sex as 'male' | 'female' | undefined) ?? 'male';
  const w = { ...d.workout, originalText: d.originalText ?? undefined } as Workout;
  const results = d.results.map(resultOf);
  const best = bestOf(w.scoreType, d.results.map((r) => ({ id: r.id, date: r.date, score: r.score, rx: !!r.rx, completed: !!r.completed })));
  return {
    id: w.id, title: workoutTitle(w), lines: workoutLines(w, { sex }), asWritten: asWrittenOf(d.workout), published: d.published,
    demos: demosOf(w), results, best: best ? results.find((r) => r.id === (best as { id: string }).id) ?? null : null, log: logFormOf(d.workout, sex), details,
  };
}

/** How a new result compares, as short lines (the same words as the web app's Today). */
export function comparisonLines(c: Comparison): string[] {
  return [
    c.isBest ? (c.count ? 'New personal best' : 'First result recorded') : '',
    c.vsLast ? `vs last time${c.vsBest === c.vsLast && !c.isBest ? ' and your best' : ''}: ${c.vsLast}` : '',
    !c.isBest && c.vsBest && c.vsBest !== c.vsLast ? `vs your best: ${c.vsBest}` : '',
  ].filter(Boolean);
}

/** The signed-in person as the phone sees them (login and "me"). */
export const appUser = (u: accounts.User) => ({ id: u.id, name: u.name, sex: u.sex, units: u.units, isCoach: u.isCoach, canLogForOthers: u.canLogForOthers, photo: mediaUrl(u.photo), language: u.language });

/**
 * Sets or removes your profile picture. The phone sends a small square JPEG; each new picture gets a new file name
 * (the files are cached for a year), and the old file is left in the bucket.
 */
export async function setPhoto(user: accounts.User, photo: string | null): Promise<{ photo: string | null }> {
  let key: string | null = null;
  if (photo) {
    if (!photosEnabled()) throw new logging.InputError("Photos aren't set up on the server yet.", 503);
    const bytes = jpegFrom(photo);
    if (!bytes) throw new logging.InputError('That photo could not be read. Try another one (JPEG, up to 3 MB).');
    key = `avatars/${user.id}-${randomBytes(4).toString('hex')}.jpg`;
    await putJpeg(key, bytes);
  }
  await sql`UPDATE athletes SET photo = ${key} WHERE id = ${user.id}`;
  return { photo: mediaUrl(key) };
}

export async function me(user: accounts.User): Promise<AppMe> {
  const visible = await data.visibleAthleteIds(user);
  const programs = await data.allPrograms();
  const programOf = new Map(programs.flatMap((p) => p.members.map((m) => [m.id, p.id] as const)));
  const mine = await data.programOfAthlete(user.id);
  const people = (await accounts.listAthletes()).filter((a) => visible.has(a.id))
    .map((a) => ({ id: a.id, name: a.name, programId: programOf.get(a.id) ?? mine }));
  const logFor = [...people.filter((p) => p.id === user.id), ...people.filter((p) => p.id !== user.id)];
  const [answers, features, opened] = await Promise.all([intake.answersOf(user.id), featuresOf(user.id), iconOpened(user.id)]);
  return {
    features, iconOpened: opened,
    user: appUser(user), photos: photosEnabled(), needsIntake: !user.archived && !answers && !user.isCoach && features.workouts, noRunning: intake.noRunning(answers),
    pausedUntil: (await currentPause(user.id, new Date().toISOString().slice(0, 10)))?.ends ?? null,
    membership: await membershipOf(user.id),
    program: { id: mine, name: programs.find((p) => p.id === mine)?.name ?? mine },
    logFor, today: new Date().toISOString().slice(0, 10),
  };
}

/** Progress from the person's own results: days trained, weeks in a row, workouts that got better, benchmarks. */
export async function progress(athleteId: string, today = new Date().toISOString().slice(0, 10)): Promise<AppProgress> {
  const all = await logging.myResults(athleteId, sql`TRUE`, 5000);
  const dayMs = 86400000;
  const at = (d: string) => Date.parse(`${d}T12:00:00Z`);
  const trained = new Set(all.map((r) => r.date));
  const since30 = at(today) - 29 * dayMs;
  const last30 = [...trained].filter((d) => at(d) >= since30 && at(d) <= at(today)).length;
  const t = new Date(at(today));
  const monday = at(today) - ((t.getUTCDay() + 6) % 7) * dayMs;
  const weekDays = (start: number) => Array.from({ length: 7 }, (_, i) => trained.has(iso(new Date(start + i * dayMs))));
  const weeks = Array.from({ length: 6 }, (_, k) => { const start = monday - k * 7 * dayMs; return { start: iso(new Date(start)), days: weekDays(start) }; });
  let weeksInARow = weekDays(monday).filter(Boolean).length >= 3 ? 1 : 0;
  for (let k = 1; k < 520; k++) { if (weekDays(monday - k * 7 * dayMs).filter(Boolean).length >= 3) weeksInARow++; else break; }

  const byWorkout = new Map<string, Row[]>();
  for (const r of all) byWorkout.set(r.workout.id, [...(byWorkout.get(r.workout.id) ?? []), r]);
  const at2 = (r: Row) => ({ date: r.date, score: scoreText({ score: r.score, completed: r.completed }, r.performed ?? r.workout) });
  const past = (r: Row) => ({ ...r, rx: !!r.rx, completed: !!r.completed });
  const better: AppProgress['better'] = [];
  const benchmarks: AppProgress['benchmarks'] = [];
  for (const rows of byWorkout.values()) {
    const w = rows[0]!.workout;
    const pool = rows.filter((r) => r.rx).length >= 2 ? rows.filter((r) => r.rx) : rows;
    const best = bestOf(w.scoreType, pool.map(past));
    if (w.benchmark && best) benchmarks.push({ workoutId: w.id, title: workoutTitle(w), best: at2(best), times: rows.length });
    if (pool.length < 2 || !best) continue;
    const first = pool[pool.length - 1]!; // rows are newest first
    const fv = scoreValue(w.scoreType, past(first)), bv = scoreValue(w.scoreType, best);
    if (best.id !== first.id && fv !== undefined && bv !== undefined && bv > fv) better.push({ workoutId: w.id, title: workoutTitle(w), first: at2(first), best: at2(best), times: rows.length });
  }
  better.sort((a, b) => b.best.date.localeCompare(a.best.date));
  benchmarks.sort((a, b) => a.title.localeCompare(b.title));
  return { total: all.length, last30, weeksInARow, weeks, better: better.slice(0, 8), benchmarks: benchmarks.slice(0, 12) };
}

/** Sets the app's language for this person (decision 0038). */
export async function setLanguage(user: accounts.User, language: string): Promise<{ language: accounts.Language }> {
  if (language !== 'en' && language !== 'ru') throw new logging.InputError('Choose English or Russian.');
  await sql`UPDATE athletes SET language = ${language} WHERE id = ${user.id}`;
  return { language };
}
