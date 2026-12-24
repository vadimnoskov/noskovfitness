/**
 * Program (decision 0053): the plan as short cards against the coach's targets, everything about a day in one side panel,
 * the balance of the weeks shown, and the workouts whose weight the coach still has to give. The Minimal Equipment (home)
 * program follows the family's, so the two show together; any other program shows on its own.
 */
import { useEffect, useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { workoutLines, type Workout, type WorkoutTags } from '@workspace/fitness-core';
import { addDays, weekStart } from '@/lib/dates';
import { localToday } from '@/lib/session';
import { shortDay } from './format';
import { Balance } from './program/Balance';
import { ToCheck } from './program/Check';
import { DayPanel, type Pick } from './program/Day';
import { Plan, SHOW, type Show } from './program/Plan';
import { DaysAheadLine } from './Ahead';
import { Seg, errText, useBoard, usePrograms, useProgramRun, useWeeks } from './program/shared';

export { usePrograms } from './program/shared';

/** Tags in words a coach reads at a glance, instead of the old W/G/M, load and volume badges. */
export function plainTags(t: WorkoutTags): string {
  const kinds = [...new Set(t.modalityPattern)];
  const words = { M: 'cardio', G: 'bodyweight', W: 'weights' } as const;
  const what = (['M', 'G', 'W'] as const).filter((k) => kinds.includes(k)).map((k) => words[k]).join(' + ');
  const length = { heavy: 'heavy lifting', short: 'under 5 min', medium: '5–10 min', long: '11–20 min', endurance: 'over 20 min' }[t.timeDomain];
  const load = t.load === 'heavy' && t.timeDomain !== 'heavy' ? 'heavy loads' : t.load === 'medium' && !t.loadUnknown ? 'moderate loads' : null;
  const s = [what, length, load].filter(Boolean).join(' · ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function WorkoutBody({ w, written }: { w: Workout; written?: string | null }) {
  const [head, ...rest] = workoutLines(w);
  // The reading can't show all of it, or the coach wrote or edited the text (decision 0040): show the text as written.
  if (w.originalText?.trim()) {
    return (
      <div className="pg-lines">
        <pre className="pg-pre pg-written">{w.originalText.trim()}</pre>
        <details><summary className="note">What the planner reads</summary><div className="note">{head}</div><ul>{rest.map((l, i) => <li key={i}>{l}</li>)}</ul></details>
      </div>
    );
  }
  return (
    <div className="pg-lines">
      <div className="note">{head}</div>
      <ul>{rest.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {written ? <details><summary className="note">As written</summary><pre className="pg-pre">{written}</pre></details> : null}
    </div>
  );
}

const TABS = [['plan', 'Plan'], ['balance', 'Balance'], ['check', 'To check']] as const;
type Tab = (typeof TABS)[number][0];
const WEEKS = [1, 2, 4, 8];

export default function ProgramScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const today = localToday();
  const raw = sp.get('from');
  const from = weekStart(raw && /^\d{4}-\d\d-\d\d$/.test(raw) ? raw : today);
  const tab: Tab = TABS.find(([k]) => k === sp.get('tab'))?.[0] ?? 'plan';
  // The number of weeks sticks between visits.
  const asked = Number(sp.get('weeks')) || Number(localStorage.getItem('cx.weeks')) || 2;
  const weeks = WEEKS.find((w) => w >= asked) ?? 8;
  useEffect(() => { localStorage.setItem('cx.weeks', String(weeks)); }, [weeks]);
  const to = addDays(from, weeks * 7 - 1);

  const { all, family, home, loading } = usePrograms();
  const others = all.filter((p) => p.id !== family?.id && p.id !== home?.id);
  const main = others.find((p) => p.id === sp.get('program')) ?? family ?? home ?? others[0];
  // Only the family's program has a home version next to it.
  const pair = main?.id === family?.id ? home : undefined;
  const show: Show = pair ? SHOW.find(([k]) => k === sp.get('show'))?.[0] ?? 'both' : 'full';
  const follows = main?.track === 'challenge' || main?.track === 'minimal';

  const full = useWeeks(main?.id, from, to), min = useWeeks(pair?.id, from, to), board = useBoard(main?.id);
  const act = useProgramRun();
  const [pick, setPick] = useState<Pick | null>(null);
  const go = (o: Partial<{ from: string; weeks: number; tab: Tab; show: Show; program: string }>) => {
    const q = new URLSearchParams({ tab: o.tab ?? tab, from: o.from ?? from, weeks: String(o.weeks ?? weeks), show: o.show ?? show });
    const p = o.program ?? (main && main.id !== family?.id ? main.id : '');
    if (p) q.set('program', p);
    navigate(`/program?${q}`);
  };
  const failed = full.isError || min.isError || board.isError;
  const ready = main && full.data && board.data && (!pair || min.data);

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Program</h1>
        <div className="row">
          {others.length ? (
            <label className="row note">Program <select className="in" style={{ width: 'auto' }} value={main?.id ?? ''} onChange={(e) => { setPick(null); go({ program: e.target.value === family?.id ? '' : e.target.value }); }}>
              {family ? <option value={family.id}>{home ? `${family.name} and ${home.name}` : family.name}</option> : null}
              {others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
          ) : null}
        </div>
      </div>
      <div className="pb-tabs" role="group" aria-label="Show">
        {TABS.map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => go({ tab: k })}>{l}{k === 'check' && board.data?.toCheck ? <i>{board.data.toCheck}</i> : null}</button>)}
      </div>
      {tab !== 'check' ? (
        <div className="row">
          <Seg label="Weeks shown" options={WEEKS.map((w) => [w, `${w} wk`])} value={weeks} onPick={(w) => go({ weeks: w })} />
          <div className="row" style={{ gap: 6 }}>
            <button className="b g sm" type="button" onClick={() => go({ from: addDays(from, -7 * weeks) })} aria-label="Earlier weeks">←</button>
            <b>{shortDay(from)} – {shortDay(to)}</b>
            <button className="b g sm" type="button" onClick={() => go({ from: addDays(from, 7 * weeks) })} aria-label="Later weeks">→</button>
            {from !== weekStart(today) ? <button className="b g sm" type="button" onClick={() => go({ from: weekStart(today) })}>This week</button> : null}
          </div>
        </div>
      ) : null}
      {tab === 'plan' && main ? <DaysAheadLine ids={[main.id, ...(pair ? [pair.id] : [])]} /> : null}
      {act.error && !pick ? <div className="warnbox" role="alert">{act.error}</div> : null}
      {failed ? <div className="warnbox">Couldn't load the program. {errText(full.error ?? min.error ?? board.error)}</div>
        : tab === 'check' ? <ToCheck onDone={act.reload} />
        : loading || !ready ? <p className="sub">Loading…</p>
        : tab === 'plan' ? <Plan main={main} home={pair} show={show} from={from} to={to} weeks={weeks} today={today} full={full.data!} min={min.data} board={board.data!} follows={follows} act={act}
            onShow={(s) => go({ show: s })} onBalance={() => go({ tab: 'balance' })} onPick={setPick} />
        : <Balance program={main.id} from={from} to={to} weeks={weeks} today={today} data={full.data!} board={board.data!} follows={follows} act={act} onPick={(d) => setPick({ program: main.id, date: d.date, id: d.id })} />}
      {pick && ready ? (
        <DayPanel key={`${pick.program}${pick.date}`} pick={pick} main={main} home={pair} today={today} full={full.data!} min={min.data} board={board.data!} act={act}
          onPick={setPick} onClose={() => { act.clearError(); setPick(null); }} />
      ) : null}
      {act.toast ? (
        <div className="pb-toast" role="status"><span>{act.toast.text}</span>
          {act.toast.undo ? <button className="b sm" type="button" disabled={act.pending} onClick={() => act.undo(act.toast!.undo!)}>Undo</button> : null}</div>
      ) : null}
    </div>
  );
}
