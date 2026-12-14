/**
 * Log results (new console): one day, everyone at once. Each program shows the day's workout and a row per person with
 * what they logged; click a person to log or edit their result (their own version of the workout, with their weights),
 * log a different workout for them, or see what they already logged. Coach only (decision 0022). The old Today page,
 * with the paper-journal entry and coaching notes, stays at /coach/today.
 */
import { useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useGetToday, getGetTodayQueryKey } from '@workspace/api-client-react';
import { scoreText, type Workout, type WorkoutTags } from '@workspace/fitness-core';
import { addDays } from '@/lib/dates';
import { localToday, useMe, type Person } from '@/lib/session';
import { LogForm, type Comparison } from '@/components/LogForm';
import { ResultItem, type ResultRow } from '@/components/ResultItem';
import { WorkoutFinder } from '@/components/WorkoutFinder';
import { WorkoutCard } from '@/pages/today';
import { Drawer } from './Shell';
import { useDays, partTitle } from './Calendar';
import { WorkoutBody } from './Program';
import { niceDate } from './format';

type Planned = { dayId: string; status: string; workout: Workout; tags: WorkoutTags; totalReps?: number };
type TodayData = { date: string; planned: Planned[]; results: ResultRow[] };
type Prog = { id: string; name: string; coached: boolean };
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d\d-\d\d$/.test(s);

export default function LogResults() {
  const me = useMe();
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const today = localToday();
  const date = isDate(sp.get('d')) && sp.get('d')! <= today ? sp.get('d')! : today;
  const go = (d: string, a?: string) => navigate(`/log?d=${d}${a ? `&a=${a}` : ''}`);
  const open = me?.logFor.find((p) => p.id === sp.get('a'));
  if (!me) return <p className="sub">Loading…</p>;
  const programs = (me.programs ?? [{ id: 'family', name: 'Family', coached: me.user.isCoach }]).filter((p) => me.logFor.some((x) => (x.program ?? 'family') === p.id));
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Log results</h1>
        <div className="row">
          <button className="b g sm" type="button" onClick={() => go(addDays(date, -1))} aria-label="Day before">←</button>
          <input className="in" type="date" value={date} max={today} onChange={(e) => isDate(e.target.value) && go(e.target.value)} aria-label="Date" style={{ width: 160 }} />
          <button className="b g sm" type="button" onClick={() => go(addDays(date, 1))} disabled={date >= today} aria-label="Day after">→</button>
          {date !== today ? <button className="b g sm" type="button" onClick={() => go(today)}>Today</button> : null}
        </div>
      </div>
      <p className="sub">{niceDate(date)}. Click a person to log their result, edit it, or log a different workout for them. Each person logs their own version, with their weights.</p>
      {programs.map((p) => <ProgramDay key={p.id} program={p} date={date} people={me.logFor.filter((x) => (x.program ?? 'family') === p.id)} onOpen={(a) => go(date, a)} />)}
      <p className="note">Writing in a workout from a paper journal, or editing someone's plan for the day: <Link href={`/today?d=${date}`}>the old Today page</Link>.</p>
      {open ? (
        <Drawer title={`${open.name} · ${niceDate(date)}`} onClose={() => go(date)}>
          <PersonDay key={`${open.id}|${date}`} athlete={open} date={date} self={open.id === me.user.id} />
        </Drawer>
      ) : null}
    </div>
  );
}

function ProgramDay({ program, date, people, onOpen }: { program: Prog; date: string; people: Person[]; onOpen: (id: string) => void }) {
  const q = useDays(program.coached ? program.id : undefined, date, date);
  const day = q.data?.get(date);
  const parts = day?.parts ?? [];
  const planned = parts;
  const logged = new Set(parts.flatMap((p) => p.results.map((r) => r.athleteId))).size;
  return (
    <section className="card">
      <div className="row sp"><h2>{program.name}</h2><span className="pill">{logged} of {people.length} logged</span></div>
      {program.coached ? (
        !q.data ? <p className="note">{q.isError ? "Couldn't load the day." : 'Loading…'}</p>
          : !planned.length ? <p className="note">Nothing planned this day.</p>
          : <div className="lg-parts">{planned.map((p) => <div key={p.workoutId}><b>{partTitle(p)}</b><WorkoutBody w={p.workout} /></div>)}</div>
      ) : null}
      <table className="t">
        <thead><tr><th>Name</th><th>Logged this day</th><th /></tr></thead>
        <tbody>
          {people.map((a) => {
            const mine = parts.flatMap((p) => p.results.filter((r) => r.athleteId === a.id).map((r) => ({ p, r })));
            return (
              <tr key={a.id} className="click" onClick={() => onOpen(a.id)}>
                <td><b>{a.name}</b></td>
                <td>{mine.length ? mine.map(({ p, r }, i) => <div key={i}>{partTitle(p)}: <b>{scoreText(r, p.workout)}</b>{r.rx ? ' Rx' : ' (scaled)'}</div>) : <span className="note">Nothing yet</span>}</td>
                <td style={{ textAlign: 'right' }}><button className={`b sm${mine.length ? ' g' : ''}`} type="button" onClick={(e) => { e.stopPropagation(); onOpen(a.id); }}>{mine.length ? 'Open' : 'Log'}</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** One person's day: their version of each planned workout with a log form, what they logged (editable), and any other workout. */
function PersonDay({ athlete, date, self }: { athlete: Person; date: string; self: boolean }) {
  const params = { date, ...(self ? {} : { athleteId: athlete.id }) };
  const q = useGetToday(params, { query: { queryKey: getGetTodayQueryKey(params), retry: false } });
  const d = q.data as TodayData | undefined;
  const [saved, setSaved] = useState<Record<string, Comparison | true>>({});
  const [other, setOther] = useState<Workout | null>(null);
  if (!d) return <p className="sub">{q.isError ? "Couldn't load this day." : 'Loading…'}</p>;
  return (
    <div className="legacy lg-person">
      {d.results.length ? (
        <section>
          <h2 className="sec">Logged this day</h2>
          <ul className="results">{d.results.map((r) => <ResultItem key={r.id} r={r} sex={athlete.sex} athlete={athlete} />)}</ul>
        </section>
      ) : null}
      {!d.planned.length ? <p className="note">No workout planned for {self ? 'me' : athlete.name} this day.</p> : null}
      {d.planned.map((p) => (
        <WorkoutCard key={p.dayId} workout={p.workout} sex={athlete.sex}>
          {saved[p.dayId] ? <p className="saved" role="status">Saved{saved[p.dayId] !== true && (saved[p.dayId] as Comparison).isBest ? ': new personal best' : '.'}</p>
            : <LogForm workout={p.workout} dayId={p.dayId} athlete={athlete} date={date} totalReps={p.totalReps} onSaved={(c) => setSaved((x) => ({ ...x, [p.dayId]: c ?? true }))} />}
        </WorkoutCard>
      ))}
      <details className="otherlog">
        <summary>Log a different workout for {self ? 'me' : athlete.name}</summary>
        {other ? (
          <WorkoutCard workout={other} sex={athlete.sex}>
            <LogForm workout={other} athlete={athlete} date={date} onSaved={() => setOther(null)} />
            <button className="btn ghost" type="button" onClick={() => setOther(null)}>Choose another</button>
          </WorkoutCard>
        ) : <WorkoutFinder onPick={setOther} />}
      </details>
    </div>
  );
}
