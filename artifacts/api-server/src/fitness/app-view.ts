/**
 * What the phone app sees: the same data as Today, History and the workout page, turned into plain, typed shapes
 * (text lines written BTWB style, scores as text, a log form description). The phone shows these as they come and
 * never needs the engine's internal workout objects. The shapes are in lib/api-spec (App*).
 */
import { nameOf, liftSets, scoreText, workoutLines, workoutTitle, bestOf, type Workout, type Result, type Stimulus, type MovementPrescription, type Comparison } from '@workspace/fitness-core';
import { sql } from '@workspace/fitness-db';
import type { AppHistory, AppLogForm, AppMe, AppPlanned, AppResult, AppToday, AppWorkout } from '@workspace/api-zod';
import * as logging from './logging';
import * as data from './data';
import * as accounts from './accounts';

type Row = Awaited<ReturnType<typeof logging.myResults>>[number];
type Past = Awaited<ReturnType<typeof logging.previousOn>>[number];

const resultOf = (r: Row): AppResult => ({
  id: r.id, date: r.date, workoutId: r.workout.id, dayId: r.dayId ?? null, title: workoutTitle(r.workout),
  score: scoreText({ score: r.score, completed: r.completed }, r.performed ?? r.workout), rx: !!r.rx, completed: !!r.completed,
  notes: r.notes ?? null, editable: !!r.editable,
});

/** An earlier result on the same workout (previousOn has no workout columns: the workout is known). */
const pastOf = (p: Past, w: Workout, dayId?: string | null): AppResult => ({
  id: p.id, date: p.date, workoutId: w.id, dayId: dayId ?? null, title: workoutTitle(w),
  score: scoreText({ score: p.score, completed: p.completed } as Pick<Result, 'score' | 'completed'>, w), rx: !!p.rx, completed: !!p.completed,
  notes: p.notes ?? null, editable: false,
});

const loadOf = (m: MovementPrescription, sex: 'male' | 'female') => {
  const l = m.load;
  const value = l && !l.percentOf ? (sex === 'female' ? l.female ?? l.male : l.male ?? l.female) : undefined;
  return value !== undefined && l ? { value, unit: l.unit } : null;
};

/** What the log sheet needs: the score type, the time cap, each movement's weight (to change if scaled), lift sets. */
export function logFormOf(w: Workout, sex: 'male' | 'female'): AppLogForm {
  const s = w.structure;
  return {
    scoreType: w.scoreType,
    capMin: s.kind === 'for-time' && s.capMin ? s.capMin : null,
    movements: w.movements.map((m, index) => ({ index, name: nameOf(m.movement), load: loadOf(m, sex) })),
    lifts: liftSets(w)?.map((l) => ({ index: l.index, name: l.name, sets: l.scheme.length })) ?? null,
  };
}

const stimulusOf = (s: Stimulus | undefined): AppPlanned['stimulus'] => s ? {
  intent: s.intent, window: s.window ? { min: s.window.min, max: s.window.max } : null, rounds: s.rounds ?? null,
  checkpoints: s.checkpoints, scaleIf: s.scaleIf ?? null,
} : null;

const asWrittenOf = (w: Workout) => w.originalText?.trim() ? w.originalText.trim() : null;

export async function today(date: string, athleteId: string): Promise<AppToday> {
  const t = await logging.getToday(date, athleteId);
  const [person] = await sql`SELECT sex FROM athletes WHERE id = ${athleteId}`;
  const sex = (person?.sex as 'male' | 'female' | undefined) ?? 'male';
  const workouts = t.planned.map((p): AppPlanned => {
    const loadChanges = p.changes.map((c) => {
      const name = nameOf(p.workout.movements[c.index]!.movement);
      return `${name} ${c.to} ${c.unit}${c.from !== undefined ? ` (standard Rx ${c.from} ${c.unit}${c.why ? `; ${c.why}` : ''})` : ''}`;
    });
    return {
      dayId: p.dayId, workoutId: p.standard.id, status: p.status as AppPlanned['status'], title: workoutTitle(p.standard),
      lines: workoutLines(p.workout, { sex }), asWritten: asWrittenOf(p.workout), location: p.location ?? null,
      changes: [...loadChanges, ...(p.rx.standard ? [] : p.rx.changes.map((c) => c.text))], suggestions: p.rx.standard ? [] : p.rx.suggestions,
      stimulus: stimulusOf(p.stimulus), warmUp: { text: p.warmUp.text, minutes: p.warmUp.minutes },
      weaknessWork: p.weaknessWork ? { title: p.weaknessWork.title, lines: p.weaknessWork.lines, why: p.weaknessWork.why } : null,
      tips: p.coaching, volumeWarnings: p.volumeWarnings,
      previous: p.previous.map((x) => pastOf(x, p.standard)), previousCount: p.previousCount,
      best: p.best ? pastOf(p.best as Past, p.standard) : null,
      log: logFormOf(p.workout, sex),
    };
  });
  return { date: t.date, checkIn: t.checkIn, workouts, results: t.results.map(resultOf) };
}

export async function history(athleteId: string, opts: { q?: string; offset?: number; limit?: number }): Promise<AppHistory> {
  const h = await logging.getHistory(athleteId, opts);
  return { results: h.results.map(resultOf), more: h.more, total: h.total };
}

export async function workout(workoutId: string, athleteId: string): Promise<AppWorkout> {
  const d = await logging.getWorkoutDetail(workoutId, athleteId);
  const [person] = await sql`SELECT sex FROM athletes WHERE id = ${athleteId}`;
  const sex = (person?.sex as 'male' | 'female' | undefined) ?? 'male';
  const w = { ...d.workout, originalText: d.originalText ?? undefined } as Workout;
  const results = d.results.map(resultOf);
  const best = bestOf(w.scoreType, d.results.map((r) => ({ id: r.id, date: r.date, score: r.score, rx: !!r.rx, completed: !!r.completed })));
  return {
    id: w.id, title: workoutTitle(w), lines: workoutLines(w, { sex }), asWritten: asWrittenOf(d.workout), published: d.published,
    results, best: best ? results.find((r) => r.id === (best as { id: string }).id) ?? null : null, log: logFormOf(d.workout, sex),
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

export async function me(user: accounts.User): Promise<AppMe> {
  const visible = await data.visibleAthleteIds(user);
  const programs = await data.allPrograms();
  const programOf = new Map(programs.flatMap((p) => p.members.map((m) => [m.id, p.id] as const)));
  const mine = await data.programOfAthlete(user.id);
  const people = (await accounts.listAthletes()).filter((a) => visible.has(a.id))
    .map((a) => ({ id: a.id, name: a.name, programId: programOf.get(a.id) ?? mine }));
  const logFor = [...people.filter((p) => p.id === user.id), ...people.filter((p) => p.id !== user.id)];
  return {
    user: { id: user.id, name: user.name, sex: user.sex, units: user.units, isCoach: user.isCoach, canLogForOthers: user.canLogForOthers },
    program: { id: mine, name: programs.find((p) => p.id === mine)?.name ?? mine },
    logFor, today: new Date().toISOString().slice(0, 10),
  };
}
