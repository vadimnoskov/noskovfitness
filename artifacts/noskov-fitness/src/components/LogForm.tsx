import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLogResult } from '@workspace/api-client-react';
import { nameOf, keyOf, liftSets, type Workout, type MovementPrescription } from '@workspace/fitness-core';
import type { Person } from '@/lib/session';

const FEMALE_RATIO = 0.7;
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** The Rx weight for this person, or an estimate (marked) when only the other sex's Rx is written. */
export function rxFor(m: MovementPrescription, sex: 'male' | 'female'): { value: number; unit: 'lb' | 'kg'; estimated: boolean } | undefined {
  const l = m.load;
  if (!l || l.percentOf) return undefined;
  const mine = sex === 'female' ? l.female : l.male;
  if (mine !== undefined) return { value: mine, unit: l.unit, estimated: false };
  const other = sex === 'female' ? l.male : l.female;
  if (other === undefined) return undefined;
  const v = sex === 'female' ? other * FEMALE_RATIO : other / FEMALE_RATIO;
  return { value: l.unit === 'kg' ? Math.round(v) : round5(v), unit: l.unit, estimated: true };
}

const n = (v: FormDataEntryValue | null) => (v === null || String(v).trim() === '' ? undefined : Number(v));

export type Comparison = { vsLast?: string; vsBest?: string; isBest: boolean; count: number };

/** A saved result to edit: the form opens filled in with it, and saving changes it instead of adding another. */
export interface EditResult {
  id: string; date: string; rx: boolean; completed: boolean; notes: string | null; performed?: Workout;
  score: { timeSec?: number; rounds?: number; reps?: number; loads?: number[]; distanceM?: number; calories?: number };
}

export function LogForm({ workout, dayId, athlete, date, totalReps, onSaved, edit }: { workout: Workout; dayId?: string; athlete: Person; date: string; totalReps?: number; onSaved?: (c?: Comparison) => void; edit?: EditResult }) {
  const qc = useQueryClient();
  const m = useLogResult();
  const [rx, setRx] = useState(edit ? edit.rx : true);
  const [capped, setCapped] = useState(edit ? !edit.completed : false);
  // Editing: the saved values (notes saved as "Scaled: …" then the notes are split back into the two boxes).
  const e0 = edit?.score ?? {};
  const savedNotes = edit?.notes ?? '';
  const scaledLine = savedNotes.startsWith('Scaled: ') ? savedNotes.split('\n')[0]!.slice(8) : '';
  const notesOnly = scaledLine ? savedNotes.split('\n').slice(1).join('\n') : savedNotes;
  const usedLoad = (i: number) => { const l = edit?.performed?.movements[i]?.load; return l ? (athlete.sex === 'female' ? l.female ?? l.male : l.male ?? l.female) : undefined; };
  const dv = (v: number | undefined) => (v === undefined ? undefined : String(v));
  const [error, setError] = useState<string | null>(null);
  const type = workout.scoreType;
  const lifts = liftSets(workout);
  // Several lifts with their own sets (strict press 1s, push press 3s, push jerk 5s): one box per set, lift after lift.
  const multi = !!lifts && lifts.length > 1;
  const sets: { reps?: number; lift: number; k: number }[] = lifts
    ? lifts.flatMap((l, li) => l.scheme.map((reps, k) => ({ reps, lift: li, k })))
    : [{ lift: 0, k: 0 }];
  // One weight box per distinct movement (a 21-15-9 lists the same movement in every round); the value applies to all of them.
  const weighted: { mv: MovementPrescription; i: number; rx: ReturnType<typeof rxFor>; all: number[] }[] = [];
  workout.movements.forEach((mv, i) => {
    const r = rxFor(mv, athlete.sex);
    if (!r) return;
    const same = weighted.find((w) => keyOf(w.mv.movement) === keyOf(mv.movement) && w.rx!.value === r.value && w.rx!.unit === r.unit);
    if (same) same.all.push(i); else weighted.push({ mv, i, rx: r, all: [i] });
  });
  const canCap = type === 'time';
  const cap = workout.structure.kind === 'for-time' ? workout.structure.capMin : undefined;

  /** The monitor's distance in metres (bikes and rowers show m, km or miles). */
  const toMeters = (v: number | undefined, u: string) => (v === undefined ? undefined : Math.round(v * (u === 'mi' ? 1609.34 : u === 'km' ? 1000 : 1)));
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const min = n(f.get('min')) ?? 0, sec = n(f.get('sec')) ?? 0;
    if (!capped && cap && min * 60 + sec > cap * 60) { setError(`That's over the ${cap}:00 time cap. If you didn't finish, tick "Hit the time cap" and enter your reps.`); return; }
    const score = {
      timeSec: min * 60 + sec || undefined,
      rounds: n(f.get('rounds')), reps: n(f.get('reps')),
      // With several lifts every set keeps its place (0 = not done), so each lift's loads stay its own.
      loads: multi ? sets.map((_, k) => n(f.get(`set${k}`)) ?? 0) : sets.map((_, k) => n(f.get(`set${k}`))).filter((x): x is number => x !== undefined),
      distanceM: toMeters(n(f.get('distance')), String(f.get('dunit') ?? 'm')), calories: n(f.get('calories')),
    };
    const loads = weighted.flatMap(({ i, rx: r, all }) => all.map((index) => ({ index, value: n(f.get(`load${i}`)) ?? r!.value, unit: r!.unit })));
    m.mutate({ data: {
      athleteId: athlete.id, date: edit?.date ?? date, workoutId: workout.id, ...(dayId ? { dayId } : {}), ...(edit ? { resultId: edit.id } : {}),
      asPrescribed: rx, completed: !capped, score, loads,
      scaling: rx ? undefined : String(f.get('scaling') ?? ''), notes: String(f.get('notes') ?? ''),
    } }, {
      onSuccess: (r) => { qc.invalidateQueries(); onSaved?.((r as { comparison?: Comparison }).comparison); },
      onError: (err) => setError((err as { data?: { error?: string } }).data?.error ?? 'Could not save. Check your connection and try again.'),
    });
  };

  return (
    <form className="log" onSubmit={onSubmit} aria-busy={m.isPending}>
      <div className="seg" role="group" aria-label="Rx or scaled">
        <button type="button" aria-pressed={rx} onClick={() => setRx(true)}>Rx</button>
        <button type="button" aria-pressed={!rx} onClick={() => setRx(false)}>Scaled</button>
      </div>

      {type === 'time' ? (
        <>
          {!capped ? (
            <div className="row2">
              <label>Minutes<input name="min" inputMode="numeric" pattern="[0-9]*" placeholder="12" required={!capped} defaultValue={e0.timeSec ? String(Math.floor(e0.timeSec / 60)) : undefined} /></label>
              <label>Seconds<input name="sec" inputMode="numeric" pattern="[0-9]*" placeholder="34" defaultValue={e0.timeSec ? String(e0.timeSec % 60) : undefined} /></label>
            </div>
          ) : (
            <label>Reps completed at the cap{totalReps ? ` (of ${totalReps})` : ''}<input name="reps" inputMode="numeric" pattern="[0-9]*" max={totalReps} required defaultValue={dv(e0.reps)} /></label>
          )}
          {canCap ? <label className="check"><input type="checkbox" checked={capped} onChange={(e) => setCapped(e.target.checked)} /> Hit the time cap{cap ? ` (${cap}:00)` : ''}, didn't finish</label> : null}
        </>
      ) : null}
      {type === 'rounds-reps' ? (
        <div className="row2">
          <label>Rounds<input name="rounds" inputMode="numeric" pattern="[0-9]*" required defaultValue={dv(e0.rounds)} /></label>
          <label>+ Reps<input name="reps" inputMode="numeric" pattern="[0-9]*" placeholder="0" defaultValue={dv(e0.reps)} /></label>
        </div>
      ) : null}
      {type === 'load' ? (
        multi ? lifts!.map((l, li) => (
          <fieldset key={li} className="lift">
            <legend>{l.name} {l.scheme.join('-')}</legend>
            <div className="sets">
              {sets.map((x, k) => (x.lift !== li ? null : (
                <label key={k}>{`Set ${x.k + 1}${x.reps ? ` · ${x.reps} ${x.reps === 1 ? 'rep' : 'reps'}` : ''}`}<span className="unit"><input name={`set${k}`} inputMode="decimal" required={x.k === 0} defaultValue={e0.loads?.[k] ? String(e0.loads[k]) : undefined} />{athlete.units}</span></label>
              )))}
            </div>
          </fieldset>
        )) : (
        <div className="sets">
          {sets.map((x, k) => (
            <label key={k}>{sets.length > 1 ? `Set ${k + 1}${x.reps ? ` · ${x.reps} reps` : ''}` : 'Heaviest weight'}<span className="unit"><input name={`set${k}`} inputMode="decimal" required={k === 0} defaultValue={e0.loads?.[k] ? String(e0.loads[k]) : undefined} />{athlete.units}</span></label>
          ))}
        </div>
        )
      ) : null}
      {type === 'reps' ? <label>Reps<input name="reps" inputMode="numeric" pattern="[0-9]*" required defaultValue={dv(e0.reps)} /></label> : null}
      {type === 'distance' ? <label>Distance<span className="unit"><input name="distance" inputMode="decimal" required defaultValue={dv(e0.distanceM)} />
        <select name="dunit" defaultValue="m" aria-label="Distance unit"><option value="m">m</option><option value="km">km</option><option value="mi">mi</option></select></span></label> : null}
      {type === 'calories' ? <label>Calories<input name="calories" inputMode="numeric" pattern="[0-9]*" required defaultValue={dv(e0.calories)} /></label> : null}
      {type === 'none' ? <p className="small">No score for this one: saving marks it done.</p> : null}

      {weighted.length && type !== 'load' ? (
        <fieldset className="weights">
          <legend>Weights used</legend>
          {weighted.map(({ mv, i, rx: r }) => (
            <label key={i}>{nameOf(mv.movement)}{r!.estimated ? <span className="small"> (estimated Rx)</span> : null}
              <span className="unit"><input name={`load${i}`} inputMode="decimal" defaultValue={usedLoad(i) ?? r!.value} />{r!.unit}</span>
            </label>
          ))}
        </fieldset>
      ) : null}

      {!rx ? <label>What did you change?<textarea name="scaling" rows={2} placeholder="e.g. jumping pull-ups, 25 lb dumbbells" defaultValue={scaledLine} /></label> : null}
      <label>Notes<textarea name="notes" rows={2} placeholder="How it felt, splits, anything to remember" defaultValue={notesOnly} /></label>
      {error ? <p className="warn" role="alert">{error}</p> : null}
      <button className="btn primary big" type="submit" disabled={m.isPending}>{m.isPending ? 'Saving…' : edit ? 'Save changes' : 'Save result'}</button>
    </form>
  );
}
