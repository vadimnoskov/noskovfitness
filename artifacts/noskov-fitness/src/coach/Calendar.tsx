/**
 * Calendar (new console): what was done and what is planned, a month or a week at a time, for either track. Past days
 * show everyone's results; future days show the plan (proposed ones marked). Click a day for the full workout, every
 * result, and links to change it in Program or log results for it. The old calendar (with its year view) stays at
 * /coach/calendar/full.
 */
import { useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { getFitnessPage } from '@workspace/api-client-react';
import { workoutTitle, scoreText } from '@workspace/fitness-core';
import type { Day } from '@/lib/data';
import { addDays, weekStart, DOW } from '@/lib/dates';
import { localToday } from '@/lib/session';
import { Drawer } from './Shell';
import { usePrograms, WorkoutBody, plainTags } from './Program';
import { niceDate, shortDay } from './format';

type Part = Day['parts'][number];
type CalendarData = { latestDate: string; days: [string, Day][] };
type View = 'month' | 'week';
const TRACKS = ['Family', 'Minimal Equipment'] as const;
type Track = (typeof TRACKS)[number];
const STATUS = { proposed: 'Proposed', approved: 'Planned', done: 'Done', skipped: 'Skipped' } as const;
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d\d-\d\d$/.test(s);

export const partTitle = (p: Part) => workoutTitle({ ...p.workout, name: p.name ?? undefined, benchmark: p.benchmark as never });
const isBench = (p: Part) => !!p.benchmark && p.benchmark.category !== 'lift';

/** The calendar screen for one program and date range (the program goes in its own X-Program header). */
export function useDays(program: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: ['cxcal', program, from, to],
    enabled: !!program && !!from,
    queryFn: async () => new Map((await (getFitnessPage({ screen: 'calendar', from, to }, { headers: { 'x-program': program! } }) as Promise<CalendarData>)).days),
  });
}

export default function CalendarScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const today = localToday();
  const anchor = isDate(sp.get('d')) ? sp.get('d')! : today;
  // A phone opens on the week; a month there is a list of days.
  const view: View = sp.get('view') === 'week' || (!sp.get('view') && window.matchMedia('(max-width: 640px)').matches) ? 'week' : 'month';
  const track: Track = sp.get('track') === 'Minimal Equipment' ? 'Minimal Equipment' : 'Family';
  const { family, home } = usePrograms();
  const program = track === 'Family' ? family : home;
  const monthStart = `${anchor.slice(0, 7)}-01`;
  const monthEnd = addDays(`${addDays(monthStart, 32).slice(0, 7)}-01`, -1);
  const [from, to] = view === 'month' ? [weekStart(monthStart), addDays(weekStart(monthEnd), 6)] : [weekStart(anchor), addDays(weekStart(anchor), 6)];
  const q = useDays(program?.id, from, to);
  const [open, setOpen] = useState<string | null>(null);
  const go = (o: { d?: string; view?: View; track?: Track }) => navigate(`/calendar?view=${o.view ?? view}&d=${o.d ?? anchor}&track=${encodeURIComponent(o.track ?? track)}`);
  const step = (n: number) => go({ d: view === 'month' ? `${addDays(monthStart, n > 0 ? 32 : -1).slice(0, 7)}-01` : addDays(anchor, 7 * n) });
  const label = view === 'month' ? new Date(`${monthStart}T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : `${shortDay(from)} – ${shortDay(to)}`;
  const days = q.data;
  const weeks = [];
  for (let w = from; w <= to; w = addDays(w, 7)) weeks.push(w);
  const inRange = (d: string) => d >= (view === 'month' ? monthStart : from) && d <= (view === 'month' ? monthEnd : to);
  const all = days ? [...days.values()].filter((d) => inRange(d.date)) : [];
  const trained = all.filter((d) => d.date <= today && d.parts.some((p) => p.results.length)).length;
  const proposed = all.filter((d) => d.date >= today && d.parts.some((p) => p.planStatus === 'proposed')).length;
  const openDay = open ? days?.get(open) : undefined;

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Calendar</h1>
        <Link className="b g sm" href="/calendar/full">Year view (old page)</Link>
      </div>
      <div className="row sp">
        <div className="tabs" role="group" aria-label="Track">{TRACKS.map((t) => <button key={t} type="button" aria-pressed={track === t} onClick={() => go({ track: t })}>{t}</button>)}</div>
        <div className="row">
          <div className="tabs" role="group" aria-label="Show">{(['month', 'week'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => go({ view: v })}>{v === 'month' ? 'Month' : 'Week'}</button>)}</div>
          <div className="cal-step">
            <button className="b g sm" type="button" onClick={() => step(-1)} aria-label="Earlier">←</button>
            <b style={{ minWidth: 150, textAlign: 'center' }}>{label}</b>
            <button className="b g sm" type="button" onClick={() => step(1)} aria-label="Later">→</button>
          </div>
          {!inRange(today) ? <button className="b g sm" type="button" onClick={() => go({ d: today })}>Today</button> : null}
        </div>
      </div>
      <p className="sub">
        Past days show what was done and everyone's results; days ahead show the plan{track === 'Minimal Equipment' ? ' for the home track' : ''}. Faded = proposed, not approved yet. Click a day for the details.
        {days ? <> This {view}: <b>{trained}</b> training {trained === 1 ? 'day' : 'days'} logged{proposed ? <>, <b>{proposed}</b> proposed {proposed === 1 ? 'day' : 'days'} to approve in <Link href={`/program?from=${weekStart(today)}`}>Program</Link></> : null}.</> : null}
      </p>
      {!program ? <p className="sub">{track === 'Minimal Equipment' ? 'There is no Minimal Equipment program yet.' : 'Loading…'}</p>
        : q.isError ? <div className="warnbox">Couldn't load the calendar.</div>
        : !days ? <p className="sub">Loading…</p>
        : view === 'month' ? (
          <div className="cal-month" role="grid" aria-label={label}>
            {DOW.map((d) => <div key={d} className="cal-hd" role="columnheader">{d}</div>)}
            {weeks.flatMap((w) => DOW.map((_, i) => {
              const date = addDays(w, i);
              const day = days.get(date);
              return <MonthCell key={date} date={date} day={day} out={!inRange(date)} today={date === today} onOpen={() => setOpen(date)} />;
            }))}
          </div>
        ) : (
          <div className="pg-week">
            {DOW.map((dow, i) => {
              const date = addDays(from, i);
              const day = days.get(date);
              return (
                <section key={date} className={`pg-day${date === today ? ' today' : ''}`} aria-label={niceDate(date)}>
                  <header><b>{dow}</b> <span className="note">{shortDay(date)}</span>{date === today ? <span className="pill p-or">Today</span> : null}</header>
                  {!day?.parts.length ? <div className="pg-tile rest"><span className="note">Rest</span></div> : day.parts.map((p) => (
                    <button key={p.workoutId} type="button" className={`pg-tile${p.planStatus === 'proposed' ? ' proposed' : ''}`} onClick={() => setOpen(date)}>
                      <div className="pg-meta">{p.planStatus && !p.results.length ? <span className={`pg-st ${p.planStatus}`}>{STATUS[p.planStatus]}</span> : null}</div>
                      <b>{isBench(p) ? <span className="pg-bm">★ </span> : null}{partTitle(p)}</b>
                      <WorkoutBody w={p.workout} />
                      {p.results.length ? <Results p={p} /> : null}
                    </button>
                  ))}
                </section>
              );
            })}
          </div>
        )}
      {open ? (
        <Drawer title={niceDate(open)} onClose={() => setOpen(null)}>
          <DayDetail date={open} day={openDay} track={track} today={today} />
        </Drawer>
      ) : null}
    </div>
  );
}

function MonthCell({ date, day, out, today, onOpen }: { date: string; day?: Day; out: boolean; today: boolean; onOpen: () => void }) {
  const parts = day?.parts ?? [];
  const logged = new Set(parts.flatMap((p) => p.results.map((r) => r.athleteId))).size;
  const allProposed = parts.length > 0 && parts.every((p) => p.planStatus === 'proposed');
  return (
    <button type="button" role="gridcell" className={`cal-cell${out ? ' out' : ''}${today ? ' today' : ''}${allProposed ? ' proposed' : ''}${parts.length ? '' : ' empty'}`} onClick={onOpen} aria-label={`${niceDate(date)}: ${parts.length ? parts.map(partTitle).join(' and ') : 'rest'}`}>
      <span className="cal-n"><span className="phone-only">{new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })} </span>{Number(date.slice(8))}</span>
      {parts.map((p) => <span key={p.workoutId} className="cal-w">{isBench(p) ? <span className="pg-bm">★ </span> : null}{partTitle(p)}</span>)}
      {logged ? <span className="cal-logged">{logged} logged</span> : allProposed ? <span className="cal-logged">Proposed</span> : null}
    </button>
  );
}

function Results({ p }: { p: Part }) {
  return (
    <ul className="cal-res">
      {p.results.map((r) => <li key={r.athleteId}><span>{r.athlete}</span><b>{scoreText(r, p.workout)}{r.rx ? '' : ' (scaled)'}</b></li>)}
    </ul>
  );
}

function DayDetail({ date, day, track, today }: { date: string; day?: Day; track: Track; today: string }) {
  const program = `/program?from=${weekStart(date)}&view=${encodeURIComponent(track)}`;
  return (
    <>
      <div className="row">
        {date >= today ? <Link className="b t sm" href={program}>Change it in Program</Link> : null}
        {date <= today ? <Link className="b sm" href={`/log?d=${date}`}>Log results for this day</Link> : null}
      </div>
      {!day?.parts.length ? <p className="sub">Nothing planned or logged{track === 'Minimal Equipment' ? ' on the home track' : ''}.</p> : day.parts.map((p, k) => (
        <div key={p.workoutId} className="card">
          <div className="row sp">
            <h2>{day.parts.length > 1 ? `${String.fromCharCode(65 + k)}. ` : ''}{isBench(p) ? <span className="pg-bm">★ </span> : null}{partTitle(p)}</h2>
            {p.planStatus ? <span className={`pg-st ${p.planStatus}`}>{STATUS[p.planStatus]}</span> : null}
          </div>
          <div className="note">{plainTags(p.tags)}</div>
          <WorkoutBody w={p.workout} />
          {p.results.length ? <><b>Results ({p.results.length})</b><Results p={p} /></> : <p className="note">{date <= today ? 'No results logged yet.' : 'Not done yet.'}</p>}
        </div>
      ))}
    </>
  );
}
