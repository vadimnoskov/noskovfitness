import { sql, proposeRange, planRange, getGroup, getEquipmentProfiles, getPolicy, refreshAlternatives, homeVersionId, releaseDate } from '@workspace/fitness-db';
import { pushForward, checkEquipment, withCap, type SlotDay, type Workout } from '@workspace/fitness-core';
import { GROUP_ID as FAMILY } from './data';
import { useDraft as saveDraft } from './designer';

const done = () => {};
const DAY = /^\d{4}-\d\d-\d\d$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? '');
/** The program the action is for (set and checked by the route). */
const G = (f: FormData) => str(f, 'group') || FAMILY;
/** Proposing and re-planning start at the coach's today (sent by the page): days already past keep what they have. */
const notPast = (f: FormData, from: string) => {
  const today = DAY.test(str(f, 'today')) ? str(f, 'today') : new Date().toISOString().slice(0, 10);
  return from < today ? today : from;
};

export async function propose(f: FormData) {
  const from = str(f, 'from'), weeks = Math.min(8, Math.max(1, Number(str(f, 'weeks')) || 2));
  const to = new Date(Date.parse(from) + (weeks * 7 - 1) * 86400000).toISOString().slice(0, 10);
  const start = notPast(f, from);
  if (start <= to) await proposeRange(G(f), start, to);
  done();
}

export async function approve(f: FormData) {
  await sql`UPDATE program_days SET status = 'approved', updated_at = now() WHERE id = ${str(f, 'id')} AND status = 'proposed'`;
  done();
}

export async function approveAll(f: FormData) {
  await sql`UPDATE program_days SET status = 'approved', updated_at = now() WHERE group_id = ${G(f)} AND status = 'proposed' AND date BETWEEN ${str(f, 'from')} AND ${str(f, 'to')}`;
  done();
}

export async function unapprove(f: FormData) {
  await sql`UPDATE program_days SET status = 'proposed', updated_at = now() WHERE id = ${str(f, 'id')} AND status = 'approved'`;
  done();
}

/** Coach picks one of the engine's alternatives (or any library workout by id). */
export async function swap(f: FormData) {
  const id = str(f, 'id');
  if (!str(f, 'workoutId')) return;
  // On the Minimal Equipment program a library pick becomes its home version (if it needs more than the home has).
  const workoutId = await homeVersionId(G(f), str(f, 'workoutId'));
  await sql`UPDATE program_days SET main_workout_id = ${workoutId}, origin = ${sql.json({ by: 'coach', swappedFrom: 'engine-alternative' })}, updated_at = now() WHERE id = ${id}`;
  done();
}

/**
 * Change where a day is trained. The workout stays if it can be done there; a proposed day whose workout needs
 * equipment the new location lacks is re-planned for that location. An approved day always keeps the coach's choice.
 */
export async function setLocation(f: FormData) {
  const id = str(f, 'id'), loc = str(f, 'equipmentId');
  const [d] = await sql`UPDATE program_days SET equipment_profile_id = ${loc}, updated_at = now() WHERE id = ${id} AND group_id = ${G(f)}
    RETURNING date::text AS date, status, main_workout_id`;
  if (!d || d.status !== 'proposed') return done();
  const [[w], profiles, policy] = await Promise.all([
    sql`SELECT id, name, structure, movements, score_type, original_text FROM workouts WHERE id = ${d.main_workout_id}`,
    getEquipmentProfiles(G(f)), getPolicy(G(f)),
  ]);
  const profile = profiles.find((p) => p.id === loc);
  if (w && profile) {
    const workout: Workout = { id: w.id, name: w.name ?? undefined, structure: withCap(w.structure, w.original_text), movements: w.movements, scoreType: w.score_type };
    const check = checkEquipment(workout, profile, policy.rules.groupSize);
    if (check.ok) {
      await sql`UPDATE program_days SET warnings = ${sql.json(check.warnings)} WHERE id = ${id}`;
      await refreshAlternatives(G(f), id); // alternatives under More… now fit the new location
      return done();
    }
  }
  await proposeRange(G(f), d.date, d.date, { replaceMine: true });
  done();
}

async function slots(groupId: string): Promise<SlotDay[]> {
  return (await sql`SELECT id, date::text AS date, status, seq FROM program_days WHERE group_id = ${groupId}`) as unknown as SlotDay[];
}
async function saveDates(before: SlotDay[], after: SlotDay[]) {
  const prev = new Map(before.map((d) => [d.id, d]));
  const changed = after.filter((d) => prev.get(d.id)?.date !== d.date || prev.get(d.id)?.status !== d.status);
  await sql.begin(async (tx) => {
    // Move in two steps so the (group, date, seq) uniqueness never collides mid-update.
    for (const d of changed) await tx`UPDATE program_days SET seq = seq + 100 WHERE id = ${d.id}`;
    for (const d of changed) await tx`UPDATE program_days SET date = ${d.date}, status = ${d.status}, seq = seq - 100, updated_at = now() WHERE id = ${d.id}`;
  });
}

export async function skip(f: FormData) {
  const id = str(f, 'id'), mode = str(f, 'mode');
  if (mode === 'drop') { await sql`UPDATE program_days SET status = 'skipped', updated_at = now() WHERE id = ${id}`; done(); return; }
  if (mode === 'later') { await bringBack(f); return; }
  const group = await getGroup(G(f));
  const before = await slots(G(f));
  const day = before.find((d) => d.id === id);
  if (!day) return;
  await saveDates(before, pushForward(before, day.date, group.training_days));
  done();
}

/**
 * Skip a day but keep its workout wanted: it is planned again, once and ahead of the engine's own picks, on the first
 * training day from `from` (default two weeks out) that the hard rules allow. Days planned before that date keep theirs.
 * Days already proposed from that date are checked now, and the first one it fits is re-planned so it shows.
 */
async function bringBack(f: FormData) {
  const id = str(f, 'id');
  const today = DAY.test(str(f, 'today')) ? str(f, 'today') : new Date().toISOString().slice(0, 10);
  const from = DAY.test(str(f, 'from')) && str(f, 'from') > today ? str(f, 'from') : new Date(Date.parse(today) + 14 * 86400000).toISOString().slice(0, 10);
  const [d] = await sql`UPDATE program_days SET status = 'skipped', updated_at = now() WHERE id = ${id} AND group_id = ${G(f)} AND status IN ('proposed','approved')
    RETURNING main_workout_id`;
  if (!d) return done();
  await sql`UPDATE workouts SET repeat_every_days = 1, repeat_times = 1, repeat_until = NULL, repeat_since = ${today}, repeat_from = ${from} WHERE id = ${d.main_workout_id}`;
  // Already-proposed days from that date: re-plan the first one where the planner now picks it (the hard rules, e.g.
  // the same movement the next day, can rule out a date). Otherwise it waits for the next Propose.
  const open = await sql`SELECT DISTINCT date::text AS date FROM program_days WHERE group_id = ${G(f)} AND date >= ${from} AND status = 'proposed' ORDER BY date LIMIT 8`;
  for (const { date } of open) {
    const { proposals } = await planRange(G(f), date, date);
    if (proposals[0]?.candidateId !== d.main_workout_id) continue;
    await proposeRange(G(f), date, date);
    break;
  }
  done();
}

/**
 * Add a workout on a day that is not a normal training day (e.g. a Wednesday). With `workoutId`: put that library workout
 * on the date as the coach's choice (approved), alongside what is there: `position` 'first' before the day's workouts,
 * otherwise after them (e.g. a strict pull-up test done in the warm-up, then the day's workout).
 */
export async function insert(f: FormData) {
  const date = str(f, 'date');
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return;
  // Minimal Equipment: a library workout goes in as its home version.
  const workoutId = str(f, 'workoutId') ? await homeVersionId(G(f), str(f, 'workoutId')) : '';
  if (workoutId) {
    const [w] = await sql`SELECT id FROM workouts WHERE id = ${workoutId}`;
    if (!w) return;
    // Already on that day (e.g. the button pressed twice): nothing to add.
    const [there] = await sql`SELECT 1 FROM program_days WHERE group_id = ${G(f)} AND date = ${date} AND main_workout_id = ${workoutId} AND status IN ('proposed','approved','done')`;
    if (there) return done();
    const group = await getGroup(G(f));
    const [near] = await sql`SELECT equipment_profile_id FROM program_days WHERE group_id = ${G(f)} AND date = ${date} ORDER BY seq LIMIT 1`;
    const loc = near?.equipment_profile_id ?? group.default_equipment_id ?? (await getEquipmentProfiles(G(f)))[0]?.id ?? null;
    await sql.begin(async (tx) => {
      let seq: number;
      if (str(f, 'position') === 'first') {
        await tx`UPDATE program_days SET seq = seq + 100 WHERE group_id = ${G(f)} AND date = ${date}`;
        await tx`UPDATE program_days SET seq = seq - 99 WHERE group_id = ${G(f)} AND date = ${date}`;
        seq = 1;
      } else {
        [{ seq }] = await tx`SELECT coalesce(max(seq), 0) + 1 AS seq FROM program_days WHERE group_id = ${G(f)} AND date = ${date}` as unknown as [{ seq: number }];
      }
      await tx`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
        VALUES (${G(f)}, ${date}, ${seq}, 'approved', ${loc}, ${workoutId}, ${tx.json({ by: 'coach', added: true } as never)}, '[]'::jsonb, '[]'::jsonb)`;
    });
    return done();
  }
  // "Machine or run only": an extra day (e.g. a weekend run or row) gets a monostructural workout.
  await proposeRange(G(f), date, date, { extraDates: [date], monoOnly: str(f, 'mono') === '1' });
  done();
}

export async function neverPropose(f: FormData) {
  await sql`UPDATE workouts SET programmable = false, programmable_reason = 'excluded by coach', review_status = 'hidden' WHERE id = ${str(f, 'workoutId')}`;
  const [d] = await sql`SELECT date::text AS date, status FROM program_days WHERE id = ${str(f, 'id')}`;
  if (d?.status === 'proposed') await proposeRange(G(f), d.date, d.date, { replaceMine: true });
  done();
}

/** One-tap fix for a day that breaks a rule where it now sits: re-plan it (an approved day goes back to proposed first). */
export async function fixDay(f: FormData) {
  const id = str(f, 'id');
  const [d] = await sql`UPDATE program_days SET status = 'proposed', updated_at = now() WHERE id = ${id} AND group_id = ${G(f)} AND status IN ('proposed','approved')
    RETURNING date::text AS date`;
  if (d) await proposeRange(G(f), d.date, d.date, { replaceMine: true });
  done();
}

export async function replan(f: FormData) {
  const from = notPast(f, str(f, 'from')), to = str(f, 'to');
  if (from <= to) await proposeRange(G(f), from, to);
  done();
}

/**
 * Move a program day to another date. If that date already has an open workout, the two swap dates
 * (e.g. Tuesday's workout to Wednesday and Wednesday's to Tuesday), unless `both` asks to keep both there:
 * 'first' puts the moved workout before the day's own (e.g. a mile run before lifting), 'second' after it.
 * Moving to an empty date leaves the old date as rest.
 */
export async function move(f: FormData) {
  const id = str(f, 'id'), to = str(f, 'date'), both = str(f, 'both');
  const [d] = await sql`SELECT id, date::text AS date, seq FROM program_days WHERE id = ${id} AND group_id = ${G(f)} AND status IN ('proposed','approved')`;
  if (!d || d.date === to) return;
  const [other] = await sql`SELECT id FROM program_days WHERE group_id = ${G(f)} AND date = ${to} AND status IN ('proposed','approved') ORDER BY seq LIMIT 1`;
  await sql.begin(async (tx) => {
    if (other && both === 'first') {
      // Every day already on that date moves one place down (in two steps, so (group, date, seq) never collides).
      await tx`UPDATE program_days SET seq = seq + 1000 WHERE id = ${id}`;
      await tx`UPDATE program_days SET seq = seq + 100 WHERE group_id = ${G(f)} AND date = ${to}`;
      await tx`UPDATE program_days SET seq = seq - 99, updated_at = now() WHERE group_id = ${G(f)} AND date = ${to}`;
      await tx`UPDATE program_days SET date = ${to}, seq = 1, updated_at = now() WHERE id = ${id}`;
    } else if (other && both === 'second') {
      const [{ next }] = await tx`SELECT coalesce(max(seq), 0) + 1 AS next FROM program_days WHERE group_id = ${G(f)} AND date = ${to}`;
      await tx`UPDATE program_days SET date = ${to}, seq = ${next}, updated_at = now() WHERE id = ${id}`;
    } else if (other) {
      // Park one day out of the way so (group, date, seq) never collides mid-swap.
      await tx`UPDATE program_days SET seq = seq + 1000 WHERE id = ${id}`;
      await tx`UPDATE program_days SET date = ${d.date}, updated_at = now() WHERE id = ${other.id}`;
      await tx`UPDATE program_days SET date = ${to}, seq = seq - 1000, updated_at = now() WHERE id = ${id}`;
    } else {
      // A skipped day may still occupy the date: give the moved day the next free seq there.
      const [{ next } = { next: 1 }] = await tx`SELECT coalesce(max(seq), 0) + 1 AS next FROM program_days WHERE group_id = ${G(f)} AND date = ${to}`;
      await tx`UPDATE program_days SET date = ${to}, seq = ${next}, updated_at = now() WHERE id = ${id}`;
    }
    // The coach settled these days: a re-plan leaves them where they are (on a following program, holdDates does that).
    await tx`UPDATE program_days SET origin = origin || '{"mine": true}'::jsonb WHERE id = ANY(${other && !both ? [id, other.id as string] : [id]}) AND group_id NOT IN (SELECT id FROM groups WHERE track IN ('minimal', 'challenge'))`;
  });
}

/** Put one of the designer's drafts on the day (saved as a library workout). */
export async function useDraft(f: FormData) {
  const index = Number(str(f, 'draft'));
  if (!Number.isInteger(index) || index < 0 || index > 9) return;
  await saveDraft(G(f), str(f, 'id'), index);
}

/** Set (or clear with 0) the time cap of a for-time workout. */
export async function setCap(f: FormData) {
  const cap = Number(str(f, 'capMin'));
  const workoutId = str(f, 'workoutId');
  if (!Number.isFinite(cap) || cap < 0 || cap > 120) return;
  await sql`UPDATE workouts SET structure = CASE WHEN ${cap} = 0 THEN structure - 'capMin' ELSE structure || ${sql.json({ capMin: Math.round(cap) })} END
    WHERE id = ${workoutId} AND structure->>'kind' = 'for-time'`;
}

/** Coach exception to the no-repeat rule for one workout (every 0 = remove). */
export async function setRepeat(f: FormData) {
  const every = Number(str(f, 'everyDays'));
  const until = str(f, 'until');
  if (!Number.isFinite(every) || every < 0 || every > 365) return;
  // How many times (default once, so re-tests never crowd the calendar); 0 or empty with an end date = until then.
  const timesRaw = str(f, 'times');
  const times = timesRaw === '' ? (DAY.test(until) ? null : 1) : Math.round(Number(timesRaw));
  if (times !== null && !(times >= 0 && times <= 52)) return;
  const on = every > 0;
  await sql`UPDATE workouts SET repeat_every_days = ${on ? Math.round(every) : null}, repeat_from = NULL,
    repeat_until = ${on && DAY.test(until) ? until : null},
    repeat_times = ${on && times ? times : null}, repeat_since = ${on ? str(f, 'today') || new Date().toISOString().slice(0, 10) : null}
    WHERE id = ${str(f, 'workoutId')}`;
}

/**
 * "Do it again on this date": the day's workout is put there as the coach's choice. A proposed day there gives way; an
 * approved one keeps its place, so the coach decides.
 */
export async function again(f: FormData): Promise<{ error?: string }> {
  const [d] = await sql`SELECT date::text AS date, main_workout_id, equipment_profile_id FROM program_days WHERE id = ${str(f, 'id')} AND group_id = ${G(f)}`;
  const to = str(f, 'date');
  if (!d || to <= d.date) return { error: 'Choose a later date.' };
  const there = await sql`SELECT id, status, main_workout_id FROM program_days WHERE group_id = ${G(f)} AND date = ${to} AND status <> 'skipped' ORDER BY seq`;
  if (there.some((t) => t.main_workout_id === d.main_workout_id)) return {};
  if (there.some((t) => t.status !== 'proposed')) return { error: `${to} already has an approved workout. Unapprove or move it first, or pick another week.` };
  const origin = sql.json({ by: 'coach', again: d.date } as never);
  if (there.length) await sql`UPDATE program_days SET main_workout_id = ${d.main_workout_id}, origin = ${origin}, updated_at = now() WHERE id = ${there[0]!.id}`;
  else await sql`INSERT INTO program_days (group_id, date, seq, status, equipment_profile_id, main_workout_id, origin, alternatives, warnings)
    VALUES (${G(f)}, ${to}, (SELECT coalesce(max(seq), 0) + 1 FROM program_days WHERE group_id = ${G(f)} AND date = ${to}), 'proposed', ${d.equipment_profile_id}, ${d.main_workout_id}, ${origin}, '[]'::jsonb, '[]'::jsonb)`;
  return {};
}

/** Minimal Equipment: drop the coach's change on this day and take the family's day (in its home version) again. */
export async function followFamily(f: FormData) {
  const [d] = await sql`SELECT date::text AS date FROM program_days WHERE id = ${str(f, 'id')} AND group_id = ${G(f)}`;
  if (d) await releaseDate(G(f), FAMILY, d.date as string);
}
