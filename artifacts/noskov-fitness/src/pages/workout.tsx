import { useState } from 'react';
import { useParams, useSearch } from 'wouter';
import { useGetWorkoutDetail, getGetWorkoutDetailQueryKey } from '@workspace/api-client-react';
import type { Workout, WorkoutTags } from '@workspace/fitness-core';
import { useMe, localToday, isCoaching } from '@/lib/session';
import { ProgramPicker } from '@/lib/program';
import { WorkoutCard } from '@/pages/today';
import { LogForm } from '@/components/LogForm';
import { ResultItem, type ResultRow } from '@/components/ResultItem';
import { PageStatus, ActionForm } from '@/lib/api';

/** Best = fastest completed time, most rounds+reps, heaviest load, most reps; Rx results first. */
function bestId(rows: ResultRow[], type: string): string | undefined {
  const pool = rows.filter((r) => r.rx && r.completed).length ? rows.filter((r) => r.rx && r.completed) : rows;
  const s = (r: ResultRow) => r.score as { timeSec?: number; rounds?: number; reps?: number; loads?: number[]; distanceM?: number };
  const v = (r: ResultRow) => type === 'time' ? -(s(r).timeSec ?? Infinity) : type === 'rounds-reps' ? (s(r).rounds ?? 0) * 1000 + (s(r).reps ?? 0)
    : type === 'load' ? Math.max(0, ...(s(r).loads ?? [0])) : (s(r).reps ?? s(r).distanceM ?? 0);
  return rows.length > 1 && pool.length ? pool.reduce((b, r) => (v(r) > v(b) ? r : b)).id : undefined;
}

export default function WorkoutPage() {
  const me = useMe();
  const { id } = useParams<{ id: string }>();
  const sp = Object.fromEntries(new URLSearchParams(useSearch())) as { a?: string };
  const athleteId = sp.a ?? me?.user.id ?? '';
  const athlete = me?.logFor.find((p) => p.id === athleteId) ?? me?.user;
  const params = { workoutId: id ?? '', ...(athleteId !== me?.user.id ? { athleteId } : {}) };
  const q = useGetWorkoutDetail(params, { query: { enabled: !!me && !!id, queryKey: getGetWorkoutDetailQueryKey(params) } });
  const [logging, setLogging] = useState(false);
  const [logDate, setLogDate] = useState(localToday());
  if (!me || !athlete) return <p className="empty">Loading…</p>;
  const data = q.data as { workout: Workout; tags: WorkoutTags; results: ResultRow[]; published: string | null; repeat: { everyDays: number; times: number | null; until: string | null; from?: string | null } | null } | undefined;
  if (!data) return <div className="phone-page"><PageStatus q={q} /></div>;
  const best = bestId(data.results, data.workout.scoreType);
  return (
    <div className="phone-page">
      <WorkoutCard workout={data.workout} tags={data.tags} sex={athlete.sex}>
        {logging ? (
          <>
            <label className="row">Date <input type="date" value={logDate} max={localToday()} onChange={(e) => setLogDate(e.target.value || localToday())} /></label>
            <LogForm key={logDate} workout={data.workout} athlete={athlete} date={logDate} onSaved={() => setLogging(false)} />
          </>
        ) : <button className="btn primary big" type="button" onClick={() => setLogging(true)}>Log this workout</button>}
      </WorkoutCard>
      {data.published ? <p className="small">Published {data.published}.</p> : null}
      {isCoaching(me) ? <AddToDay workoutId={data.workout.id} /> : null}
      {me.user.isCoach ? <PlanAgain workoutId={data.workout.id} repeat={data.repeat} /> : null}
      <h2 className="sec">{athlete.id === me.user.id ? 'My results' : `${athlete.name}'s results`} ({data.results.length})</h2>
      {data.results.length === 0 ? <p className="empty">Not done yet.</p> : null}
      <ul className="results">{data.results.map((r) => <ResultItem key={r.id} r={r} sex={athlete.sex} athlete={athlete} showWorkout={false} best={r.id === best} />)}</ul>
    </div>
  );
}

/**
 * Coach: put this workout on a day of the program, next to what is planned there (e.g. a strict pull-up test before
 * the day's workout). It shows on Today for everyone in the program, ready to log.
 */
function AddToDay({ workoutId }: { workoutId: string }) {
  return (
    <details className="card" open>
      <summary><b>Add to a day</b></summary>
      <ProgramPicker />
      <ActionForm action="insert" className="row wrap">
        <input type="hidden" name="workoutId" value={workoutId} />
        <label>Date <input type="date" name="date" defaultValue={localToday()} required /></label>
        <label>If that day has a workout <select name="position" defaultValue="last">
          <option value="last">after it</option>
          <option value="first">before it</option>
        </select></label>
        <button className="btn sm">Add</button>
      </ActionForm>
      <p className="small">The day keeps its own workout; this one is added as a second piece. It shows on Today for everyone in the program, ready to log.</p>
    </details>
  );
}

/** Coach: plan this workout again (a re-test) that many days after it was last done; once by default. */
function PlanAgain({ workoutId, repeat }: { workoutId: string; repeat: { everyDays: number; times: number | null; until: string | null; from?: string | null } | null }) {
  return (
    <details className="card">
      <summary><b>Plan again</b> {repeat?.from ? <span className="small">(brought back: once, from {repeat.from})</span> : repeat ? <span className="small">(every {repeat.everyDays} days{repeat.times ? `, ${repeat.times} time${repeat.times === 1 ? '' : 's'}` : repeat.until ? ` until ${repeat.until}` : ''})</span> : null}</summary>
      <ActionForm action="setRepeat" className="row wrap">
        <input type="hidden" name="workoutId" value={workoutId} />
        <input type="hidden" name="today" value={localToday()} />
        <label>In <input type="number" name="everyDays" min={0} max={365} defaultValue={repeat?.everyDays ?? 60} style={{ width: '5em' }} /> days</label>
        <label><input type="number" name="times" min={0} max={52} defaultValue={repeat?.times ?? 1} style={{ width: '4em' }} /> time(s)</label>
        <button className="btn sm">Save</button>
      </ActionForm>
      <p className="small">The planner puts it on a training day about that many days after it was last done (a re-test), then goes back to its normal rule of not repeating workouts. 0 days removes it. Applies to every program this workout could be planned in.</p>
    </details>
  );
}
