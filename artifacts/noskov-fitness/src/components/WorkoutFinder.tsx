import { useState } from 'react';
import { useSearchWorkouts, getSearchWorkoutsQueryKey, type SearchWorkoutsParams } from '@workspace/api-client-react';
import { workoutTitle, structureLabel, movementLine, type Workout } from '@workspace/fitness-core';

type Hit = { workout: Workout; times: number; lastDone: string | null; published: string | null; text: string | null };
type Params = { q: string; kind?: string; domain?: string; modality?: string; done?: string; offset?: number };

const KINDS: [string, string][] = [['', 'Any type'], ['for-time', 'For time'], ['amrap', 'AMRAP'], ['emom', 'Every minute / intervals'], ['intervals', 'Rounds with rest'], ['tabata', 'Tabata'], ['sets', 'Lifting sets'], ['max', 'Max (load, reps)']];
const DOMAINS: [string, string][] = [['', 'Any length'], ['heavy', 'Heavy'], ['short', 'Short (under 5 min)'], ['medium', 'Medium (5–12)'], ['long', 'Long (12–20)'], ['endurance', 'Endurance (20+)']];
const MODS: [string, string][] = [['', 'Any movements'], ['M', 'Machine / run only'], ['G', 'Gymnastics only'], ['W', 'Weights only'], ['GW', 'Gymnastics + weights'], ['MG', 'Machine + gymnastics'], ['MW', 'Machine + weights'], ['MGW', 'All three']];

/**
 * Find any workout in the library and your history: every word has to match the name, the written text or a movement
 * (e.g. "echo bike seconds"); a date such as 250819 or 2025-08-19 finds the workout published that day. Filters narrow it
 * by type, length, movements and whether anyone here has done it.
 */
export function WorkoutFinder({ onPick, label = 'Find a workout', pickLabel }: { onPick: (w: Workout) => void; label?: string; pickLabel?: string }) {
  const [p, setP] = useState<Params>({ q: '' });
  const [shown, setShown] = useState<Hit[]>([]);
  const ready = p.q.trim().length >= 2 || !!(p.kind || p.domain || p.modality || p.done);
  const params = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined)) as unknown as SearchWorkoutsParams;
  const s = useSearchWorkouts(params, { query: { enabled: ready, queryKey: getSearchWorkoutsQueryKey(params) } });
  const data = s.data as { workouts?: Hit[]; total?: number } | undefined;
  const set = (k: keyof Params, v: string) => { setShown([]); setP({ ...p, [k]: v, offset: 0 }); };
  const list = [...shown, ...((data?.workouts ?? []).filter((h) => !shown.some((x) => x.workout.id === h.workout.id)))];
  return (
    <div className="finder">
      <label>{label}<input type="search" value={p.q} onChange={(e) => set('q', e.target.value)} placeholder="Fran, echo bike, 250819…" /></label>
      <div className="row wrap filters">
        <select aria-label="Type" value={p.kind ?? ''} onChange={(e) => set('kind', e.target.value)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Length" value={p.domain ?? ''} onChange={(e) => set('domain', e.target.value)}>{DOMAINS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Movements" value={p.modality ?? ''} onChange={(e) => set('modality', e.target.value)}>{MODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select aria-label="Done before" value={p.done ?? ''} onChange={(e) => set('done', e.target.value)}><option value="">Done or not</option><option value="yes">Done here before</option><option value="no">Never done here</option></select>
      </div>
      {ready && data ? <p className="small">{data.total ? `${data.total} found${data.total > list.length ? `, showing ${list.length}` : ''}` : 'Nothing found. Try fewer words or another filter.'}</p> : null}
      <ul className="picks">{list.map(({ workout, times, lastDone, published }) => (
        <li key={workout.id}><button type="button" onClick={() => onPick(workout)} title={pickLabel}>
          <b>{workoutTitle(workout)}</b>
          <span className="small">{structureLabel(workout.structure)} · {workout.movements.slice(0, 3).map((m) => movementLine(m)).join(' · ')}{workout.movements.length > 3 ? ' …' : ''}</span>
          <span className="small">{times ? `done ${times}×, last ${lastDone}` : 'not done here'}{published ? ` · published ${published}` : ''}</span>
        </button></li>
      ))}</ul>
      {data && data.total && data.total > list.length ? (
        <button type="button" className="btn sm" disabled={s.isFetching} onClick={() => { setShown(list); setP({ ...p, offset: list.length }); }}>More</button>
      ) : null}
    </div>
  );
}
