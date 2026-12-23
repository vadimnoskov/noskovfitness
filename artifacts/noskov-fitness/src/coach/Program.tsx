/**
 * Program (new console): one week, both tracks side by side. Each day shows the family's workout and, under it, the
 * Minimal Equipment (home) version. Click a day for everything about it: approve, swap to an alternative or any library
 * workout, move, skip, and on home days "Use the family's version again". Tags are plain words; the planner's scores sit
 * inside "Why this workout". Warm-ups, repeats, time caps and drafts stay in the full planner (the old page) for now.
 */
import { useEffect, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getFitnessPage, fitnessAction, useGetPeople, getGetPeopleQueryKey } from '@workspace/api-client-react';
import { workoutTitle, workoutLines, workoutText, movementLine, type Workout, type WorkoutTags } from '@workspace/fitness-core';
import type { PlannedDay as BasePlannedDay } from '@/lib/data';
import { addDays, weekStart, DOW } from '@/lib/dates';
import { localToday } from '@/lib/session';
import { setProgram } from '@/lib/program';
import { WorkoutFinder } from '@/components/WorkoutFinder';
import { CopyButton } from '@/pages/program';
import { Drawer } from './Shell';
import { ReviewPanel, useLibraryAct } from './Library';
import { niceDate, shortDay } from './format';

type Day = BasePlannedDay & { held?: boolean; writtenText?: string | null; review?: { status: 'todo' | 'reviewed' | 'hidden' | 'deleted'; draft: boolean } | null };
type ProgramData = { days: Day[]; group: { training_days: number[]; track?: string } };
type Prog = { id: string; name: string; track: string };
type Action = Parameters<typeof fitnessAction>[0];
const VIEWS = ['Both tracks', 'Family', 'Minimal Equipment'] as const;
type View = (typeof VIEWS)[number];
const KEY = 'cxprog';
const errText = (e: unknown) => (e as { data?: { error?: string } } | null)?.data?.error ?? 'That change could not be saved.';

/** Tags in words a coach reads at a glance, instead of the old W/G/M, load and volume badges. */
export function plainTags(t: WorkoutTags): string {
  const kinds = [...new Set(t.modalityPattern)];
  const words = { M: 'cardio', G: 'bodyweight', W: 'weights' } as const;
  const what = (['M', 'G', 'W'] as const).filter((k) => kinds.includes(k)).map((k) => words[k]).join(' + ');
  const length = { heavy: 'heavy lifting', short: 'under 5 min', medium: '5–10 min', long: '11–20 min', endurance: 'over 20 min' }[t.timeDomain];
  const load = t.load === 'heavy' && t.timeDomain !== 'heavy' ? 'heavy loads' : t.load === 'medium' ? 'moderate loads' : null;
  const s = [what, length, load].filter(Boolean).join(' · ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const titleOf = (d: Day) => workoutTitle({ ...d.workout, benchmark: d.benchmark as never });
const STATUS = { proposed: 'Proposed', approved: 'Approved', done: 'Done', skipped: 'Skipped' } as const;

export function usePrograms() {
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const all = ((people.data as { programs?: Prog[] } | undefined)?.programs ?? []);
  const home = all.find((p) => p.track === 'minimal');
  const family = all.find((p) => p.id === 'family') ?? all.find((p) => p.track !== 'minimal');
  return { family, home, loading: people.isLoading };
}

/** The program screen for one program, sent with its own X-Program header so both can load at once. */
function useWeek(program: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: [KEY, program, from, to],
    enabled: !!program,
    queryFn: () => getFitnessPage({ screen: 'program', from, to }, { headers: { 'x-program': program! } }) as Promise<ProgramData>,
  });
}

function useRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ program, action, data }: { program: string; action: Action; data: Record<string, string> }) =>
      fitnessAction(action, data, { headers: { 'x-program': program } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

type Pick = { program: string; date: string; id?: string };

export default function ProgramScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const today = localToday();
  const raw = sp.get('from');
  const from = weekStart(raw && /^\d{4}-\d\d-\d\d$/.test(raw) ? raw : today);
  // The number of weeks shown sticks between visits (1 to 4).
  const weeks = Math.min(4, Math.max(1, Number(sp.get('weeks')) || Number(localStorage.getItem('cx.weeks')) || 1));
  useEffect(() => { localStorage.setItem('cx.weeks', String(weeks)); }, [weeks]);
  const to = addDays(from, weeks * 7 - 1);
  const view = (VIEWS as readonly string[]).includes(sp.get('view') ?? '') ? sp.get('view') as View : 'Both tracks';
  const { family, home, loading } = usePrograms();
  const fam = useWeek(view !== 'Minimal Equipment' ? family?.id : undefined, from, to);
  const min = useWeek(view !== 'Family' ? home?.id : undefined, from, to);
  const run = useRun();
  const [pick, setPick] = useState<Pick | null>(null);
  const go = (o: { from?: string; view?: View; weeks?: number }) => navigate(`/program?from=${o.from ?? from}&weeks=${o.weeks ?? weeks}&view=${encodeURIComponent(o.view ?? view)}`);

  const live = (q: typeof fam) => (q.data?.days ?? []).filter((d) => d.status !== 'skipped');
  const famDays = live(fam), homeDays = live(min);
  const proposed = [...famDays, ...homeDays].filter((d) => d.status === 'proposed');
  const approveAll = () => {
    for (const [p, days] of [[family?.id, famDays], [home?.id, homeDays]] as const) {
      if (p && days.some((d) => d.status === 'proposed')) run.mutate({ program: p, action: 'approveAll', data: { from, to } });
    }
  };
  const training = new Set(fam.data?.group.training_days ?? min.data?.group.training_days ?? []);
  const loadingAny = loading || fam.isLoading || min.isLoading;
  const failed = fam.isError || min.isError;
  const fullPlanner = (p: string) => { setProgram(p); navigate(`/program/full?from=${from}&weeks=${weeks}`); };

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Program</h1>
        <div className="row">
          <button className="b sm" type="button" disabled={!proposed.length || run.isPending} onClick={approveAll}>Approve {proposed.length || ''} proposed {weeks > 1 ? `in these ${weeks} weeks` : 'this week'}</button>
        </div>
      </div>
      <div className="row sp">
        <div className="tabs" role="group" aria-label="Show">{VIEWS.map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => go({ view: v })}>{v}</button>)}</div>
        <div className="row">
          <div className="tabs" role="group" aria-label="Weeks shown">{[1, 2, 3, 4].map((w) => <button key={w} type="button" aria-pressed={weeks === w} onClick={() => go({ weeks: w })}>{w} wk</button>)}</div>
          <button className="b g sm" type="button" onClick={() => go({ from: addDays(from, -7 * weeks) })} aria-label="Earlier">←</button>
          <b>{shortDay(from)} – {shortDay(to)}</b>
          <button className="b g sm" type="button" onClick={() => go({ from: addDays(from, 7 * weeks) })} aria-label="Later">→</button>
          {from !== weekStart(today) ? <button className="b g sm" type="button" onClick={() => go({ from: weekStart(today) })}>This week</button> : null}
        </div>
      </div>
      <p className="sub">
        {view === 'Family' ? 'The family\'s plan: the planner proposes, you approve or change.' : view === 'Minimal Equipment'
          ? 'The home track: each day is the family\'s workout made doable with light dumbbells, a jump rope and running. Change any day here; a changed day is marked "yours" and the family\'s re-plans leave it alone.'
          : 'Each day: the family\'s workout, and under it the home version (light dumbbells, jump rope, running). Click a day to change it.'}
      </p>
      {run.isError ? <div className="warnbox" role="alert">{errText(run.error)}</div> : null}
      {failed ? <div className="warnbox">Couldn't load the program. {errText(fam.error ?? min.error)}</div> : loadingAny ? <p className="sub">Loading…</p> : (
        <div className={`pg-weeks${weeks > 2 ? ' compact' : ''}`} aria-busy={run.isPending}>
        {Array.from({ length: weeks }, (_, w) => addDays(from, w * 7)).map((ws) => (
        <div key={ws} className="pg-week">
          {DOW.map((dow, i) => {
            const date = addDays(ws, i);
            const f = famDays.filter((d) => d.date === date), h = homeDays.filter((d) => d.date === date);
            const rest = !f.length && !h.length;
            return (
              <section key={date} className={`pg-day${date === today ? ' today' : ''}${rest ? ' rest' : ''}`} aria-label={niceDate(date)}>
                <header><b>{dow}</b> <span className="note">{shortDay(date)}</span>{date === today ? <span className="pill p-or">Today</span> : null}</header>
                {view !== 'Minimal Equipment' && family ? (f.length ? f.map((d) => <DayTile key={d.id} d={d} onOpen={() => setPick({ program: family.id, date, id: d.id })} />)
                  : <RestTile training={training.has(i + 1)} onOpen={() => setPick({ program: family.id, date })} />) : null}
                {view === 'Both tracks' && home && (f.length || h.length) ? <div className="pg-home-label">Home</div> : null}
                {view !== 'Family' && home ? (h.length ? h.map((d) => <DayTile key={d.id} d={d} home onOpen={() => setPick({ program: home.id, date, id: d.id })} />)
                  : view === 'Minimal Equipment' || f.length ? <RestTile home training={training.has(i + 1)} onOpen={() => setPick({ program: home.id, date })} /> : null) : null}
              </section>
            );
          })}
        </div>
        ))}
        </div>
      )}
      <p className="note">Warm-ups, repeats, time caps, workout drafts and planning several weeks at once are still in the full planner:{' '}
        {family ? <a href="#" onClick={(e) => { e.preventDefault(); fullPlanner(family.id); }}>family</a> : null}
        {family && home ? ' · ' : null}
        {home ? <a href="#" onClick={(e) => { e.preventDefault(); fullPlanner(home.id); }}>Minimal Equipment</a> : null}.</p>
      {pick ? (
        <DayPanel pick={pick} today={today} isHome={pick.program === home?.id}
          day={(pick.program === home?.id ? min : fam).data?.days.find((d) => d.id === pick.id)}
          familyDay={famDays.find((d) => d.date === pick.date)}
          run={(action, data) => run.mutate({ program: pick.program, action, data }, { onSuccess: () => { if (['skip', 'move', 'followFamily'].includes(action)) setPick(null); } })}
          pending={run.isPending} error={run.isError ? errText(run.error) : null}
          onFull={() => fullPlanner(pick.program)} onClose={() => { run.reset(); setPick(null); }} />
      ) : null}
    </div>
  );
}

function DayTile({ d, home, onOpen }: { d: Day; home?: boolean; onOpen: () => void }) {
  const same = home && d.origin.by === 'minimal' && !d.origin.changes?.length;
  return (
    <button type="button" className={`pg-tile ${d.status}${home ? ' home' : ''}`} onClick={onOpen}>
      <span className="pg-meta">
        <span className={`pg-st ${d.status}`}>{STATUS[d.status]}</span>
        {home && d.held ? <span className="pill p-or" title="You changed this day; the family's re-plans leave it alone">yours</span> : null}
        {d.benchmark && d.benchmark.category !== 'lift' ? <span className="pg-bm" title="Benchmark">★</span> : null}
      </span>
      <b>{home ? titleOf(d).replace(/ \(minimal equipment\)$/, '') : titleOf(d)}</b>
      {d.review && d.review.status !== 'reviewed' ? <span className="pg-flag">{d.review.draft ? 'New draft · not reviewed' : 'Not reviewed'}</span> : null}
      <span className="note pg-tags">{plainTags(d.tags)}</span>
      {same ? <span className="note">Same as the family's</span> : null}
      {d.ruleIssue ? <span className="pg-flag">Breaks a planning rule</span> : null}
    </button>
  );
}

function RestTile({ home, training, onOpen }: { home?: boolean; training: boolean; onOpen: () => void }) {
  return <button type="button" className={`pg-tile rest${home ? ' home' : ''}`} onClick={onOpen}><span className="note">{training ? 'Nothing planned' : 'Rest'}</span><span className="pg-add">+ Add</span></button>;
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

/** "Why this workout": the planner's reasons and its scores, folded so they don't crowd the day. */
function Why({ d }: { d: Day }) {
  const s = d.origin.score;
  const why = s?.why;
  if (d.origin.by === 'coach') return <p className="note">Chosen by you.</p>;
  if (d.origin.by === 'minimal') return null;
  if (!s) return null;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <details className="card">
      <summary><b>Why this workout</b></summary>
      {s.notes.length ? <p>{s.notes.map((n) => n.replace(/^fills (.*) gap$/, 'fills a gap in $1')).join('; ')}.</p> : null}
      {why ? (
        <>
          <p className="note">The mix over the last {why.windowDays} days ({why.windowWorkouts} workouts, done and planned) against your targets:</p>
          <ul>{why.mix.map((m, i) => <li key={i}>{m.label} {m.bucket}: {m.recent}% (target {m.target}%){m.recent < m.target - 3 ? ', below target' : m.recent > m.target + 3 ? ', above target' : ''}</li>)}</ul>
          <p className="note">Movements: {why.movements.map((m) => `${m.name} ${m.daysSince === null ? 'not done lately' : m.daysSince === 0 ? 'same day' : `${m.daysSince} days ago`}`).join('; ')}.</p>
          <p className="note">Rules checked: {why.rules.join('; ')}.</p>
        </>
      ) : null}
      <p className="note">Planner scores: variety {pct(s.variety)}, freshness {pct(s.freshness)}, benchmark {pct(s.benchmark)}, weakness {pct(s.weakness)}{s.penalty ? `, minus ${s.penalty} for a rule` : ''}.</p>
    </details>
  );
}

function DayPanel({ pick, day, familyDay, isHome, today, run, pending, error, onFull, onClose }: {
  pick: Pick; day?: Day; familyDay?: Day; isHome: boolean; today: string; pending: boolean; error: string | null;
  run: (action: Action, data: Record<string, string>) => void; onFull: () => void; onClose: () => void;
}) {
  const [moveTo, setMoveTo] = useState(pick.date);
  const track = isHome ? 'Minimal Equipment' : 'Family';
  const title = `${niceDate(pick.date)} · ${track}`;
  const future = pick.date >= today;
  if (!day) {
    return (
      <Drawer title={title} onClose={onClose}>
        {error ? <div className="warnbox" role="alert">{error}</div> : null}
        <div className="card">
          <h2>Nothing planned</h2>
          {future ? (
            <>
              <div className="row">
                <button className="b sm" type="button" disabled={pending} onClick={() => run('insert', { date: pick.date })}>Let the planner pick a workout</button>
                <button className="b g sm" type="button" disabled={pending} onClick={() => run('insert', { date: pick.date, mono: '1' })}>{isHome ? 'Add a run' : 'Add a run, row or bike piece'}</button>
              </div>
              <WorkoutFinder label="Or pick any workout" pickLabel="Put it on this day" onPick={(w) => run('insert', { date: pick.date, workoutId: w.id })} />
              {isHome ? <p className="note">A library workout goes in as its home version.</p> : null}
            </>
          ) : <p className="note">This day is in the past.</p>}
        </div>
      </Drawer>
    );
  }
  const open = day.status === 'proposed' || day.status === 'approved';
  const fam = isHome && day.origin.by === 'minimal' && day.family ? day.family : null;
  return (
    <Drawer title={title} onClose={onClose}>
      <div className="row">
        <span className={`pg-st ${day.status}`}>{STATUS[day.status]}</span>
        {isHome && day.held ? <span className="pill p-or">yours: the family's re-plans leave this day alone</span> : null}
      </div>
      {error ? <div className="warnbox" role="alert">{error}</div> : null}
      <div className="card">
        <h2>{titleOf(day)}</h2>
        <div className="note">{plainTags(day.tags)}</div>
        <WorkoutBody w={day.workout} written={day.writtenText ?? day.workout.originalText} />
        {day.review && day.review.status !== 'reviewed' ? <NotReviewed id={day.workoutId} draft={day.review.draft} /> : null}
        <div className="row">
          {day.status === 'proposed' ? <button className="b sm" type="button" disabled={pending} onClick={() => run('approve', { id: day.id })}>Approve</button> : null}
          {day.status === 'approved' ? <button className="b g sm" type="button" disabled={pending} onClick={() => run('unapprove', { id: day.id })}>Unapprove</button> : null}
          <CopyButton text={workoutText({ ...day.workout, benchmark: day.benchmark as never, originalText: day.writtenText ?? day.workout.originalText })} />
        </div>
        {day.ruleIssue ? <div className="warnbox">Breaks a planning rule: {day.ruleIssue}.</div> : null}
        {day.volume?.length ? <div className="warnbox">Volume: {day.volume.map((v) => `${v.name}: ${v.warnings.join('; ')}`).join(' · ')}</div> : null}
        {day.warnings.length ? <div className="note">{day.warnings.join(' · ')}</div> : null}
      </div>
      {fam ? (
        <div className="card">
          <h2>From the family's workout</h2>
          <div><b>{workoutTitle({ ...fam.workout, benchmark: fam.benchmark as never })}</b>{day.origin.alternative ? <span className="note"> (no home version, so an alternative is used)</span> : null}</div>
          {day.origin.changes?.length ? <ul>{day.origin.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="note">Same as the family's.</p>}
          <details><summary className="note">The family's workout as written</summary><WorkoutBody w={fam.workout} /></details>
        </div>
      ) : isHome && familyDay ? (
        <div className="card"><h2>The family's workout this day</h2><b>{titleOf(familyDay)}</b><div className="note">{plainTags(familyDay.tags)}</div></div>
      ) : null}
      {isHome && day.held && open ? (
        <div className="card">
          <h2>Use the family's version again</h2>
          <p className="note">Drops your change; this day follows the family's plan again.</p>
          <div><button className="b t sm" type="button" disabled={pending} onClick={() => run('followFamily', { id: day.id })}>Use the family's version</button></div>
        </div>
      ) : null}
      <Why d={day} />
      {open ? (
        <>
          {day.alternatives.some((a) => a.workout) ? (
            <div className="card">
              <h2>Alternatives</h2>
              {isHome ? <p className="note">Home versions of the family's alternatives for this day.</p> : null}
              {day.alternatives.map((a) => a.workout ? (
                <div key={a.candidateId} className="item">
                  <div className="row sp">
                    <b>{workoutTitle({ ...a.workout })}</b>
                    <button className="b g sm" type="button" disabled={pending} onClick={() => run('swap', { id: day.id, workoutId: a.candidateId })}>Use this</button>
                  </div>
                  <div className="note">{a.tags ? `${plainTags(a.tags)} · ` : ''}{a.workout.movements.slice(0, 4).map((m) => movementLine(m)).join(' · ')}</div>
                </div>
              ) : null)}
            </div>
          ) : null}
          <div className="card">
            <h2>Pick any workout</h2>
            <WorkoutFinder label="Search the library" pickLabel="Put it on this day" onPick={(w) => run('swap', { id: day.id, workoutId: w.id })} />
            {isHome ? <p className="note">It goes in as its home version.</p> : null}
          </div>
          <div className="card">
            <h2>Move or skip</h2>
            <div className="row">
              <input className="in" style={{ width: 'auto' }} type="date" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Move to" />
              <button className="b g sm" type="button" disabled={pending || moveTo === day.date} onClick={() => run('move', { id: day.id, date: moveTo, both: '' })}>Move (swaps with that day's workout)</button>
            </div>
            <div className="row">
              <button className="b g sm" type="button" disabled={pending} onClick={() => run('skip', { id: day.id, mode: 'drop' })}>Make it a rest day</button>
              <button className="b g sm" type="button" disabled={pending} onClick={() => run('skip', { id: day.id, mode: 'push' })}>Push this and later days forward</button>
            </div>
          </div>
        </>
      ) : null}
      <div className="note">Warm-up, repeat, time cap, location and drafts: <a href="#" onClick={(e) => { e.preventDefault(); onFull(); }}>open the full planner</a>. <Link href={`/calendar`}>Calendar</Link></div>
    </Drawer>
  );
}


/** A day whose workout isn't Reviewed (a new planner draft, or planned before the library review): review it here. */
function NotReviewed({ id, draft }: { id: string; draft: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = useLibraryAct();
  return (
    <>
    <div className="warnbox">
      <div className="row sp">
        <span><b>{draft ? 'New draft · not reviewed' : 'Not reviewed'}</b><br />Marked Reviewed, it joins the library and can come back in later plans. Left as it is, it stays on this day only.</span>
        <button className="b sm" type="button" onClick={() => setOpen(true)}>Review →</button>
      </div>
    </div>
      {open ? (
        <Drawer title={draft ? 'Review this draft' : 'Review this workout'} onClose={() => setOpen(false)}>
          <div className="card">
            <ReviewPanel id={id} busy={busy} onSaved={() => undefined}
              onMark={async (a) => { setBusy(true); try { await act([id], a); setOpen(false); } finally { setBusy(false); } }} />
          </div>
        </Drawer>
      ) : null}
    </>
  );
}
