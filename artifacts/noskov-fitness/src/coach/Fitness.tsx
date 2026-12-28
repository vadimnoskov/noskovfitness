/**
 * Fitness and analysis (new console): one page with a person picker. Overview = how they're doing (conditioning,
 * lately, training days, recent results, benchmark bests, repeated workouts); Fitness details = the full fitness page
 * (curve, skills, weaknesses, measurements); Results = their history with search and edit; Program mix = the
 * programming analysis (the old Analysis page). Skill sliders and percentiles live only here (simplification 3).
 */
import { Link, useLocation, useSearch } from 'wouter';
import { useGetAthletePicture, getGetAthletePictureQueryKey, useGetHistory, getGetHistoryQueryKey } from '@workspace/api-client-react';
import { scoreText, workoutTitle } from '@workspace/fitness-core';
import { useMe, type Person } from '@/lib/session';
import { Body } from '@/pages/fitness';
import { HistoryList } from '@/pages/history';
import Analysis from '@/pages/analysis';
import { bestOf, type R } from '@/pages/benchmarks';
import type { ResultRow } from '@/components/ResultItem';
import { Legacy } from './Shell';
import { useBenchmarks } from './Benchmarks';
import { shortDay } from './format';

const TABS = [['overview', 'Overview'], ['details', 'Fitness details'], ['results', 'Results'], ['mix', 'Program mix']] as const;
type Tab = (typeof TABS)[number][0];
type Pic = {
  conditioning: { level: number | null; perWeek8: number; perWeekUsual: number; recentN: number } | null;
  readiness: { recent: number | null; recentN: number };
  repeats: { workoutId: string; name: string; rx: boolean; times: number; first: { date: string; sec: number }; best: { date: string; sec: number }; last: { date: string; sec: number }; lastVsFirst: number }[];
};
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const when = (d: string) => `${shortDay(d)}${d.slice(0, 4) !== new Date().toISOString().slice(0, 4) ? `, ${d.slice(0, 4)}` : ''}`;

export default function FitnessScreen({ tab: forced }: { tab?: Tab }) {
  const me = useMe();
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  if (!me) return <p className="sub">Loading…</p>;
  const tab: Tab = forced ?? ((TABS.some(([t]) => t === sp.get('tab')) ? sp.get('tab') : 'overview') as Tab);
  const person = me.logFor.find((p) => p.id === sp.get('a')) ?? me.logFor.find((p) => p.id === me.user.id) ?? me.user;
  const self = person.id === me.user.id;
  const go = (o: { a?: string; tab?: Tab }) => navigate(`/fitness?a=${o.a ?? person.id}&tab=${o.tab ?? tab}`);
  const programs = me.programs ?? [];
  const groups = programs.map((g) => ({ ...g, people: me.logFor.filter((p) => (p.program ?? 'family') === g.id) })).filter((g) => g.people.length);
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp"><h1>Fitness</h1></div>
      {tab !== 'mix' ? (
        <div className="fx-people">
          {(groups.length ? groups : [{ id: 'all', name: '', people: me.logFor }]).map((g) => (
            <div key={g.id} className="row">
              {g.name && groups.length > 1 ? <span className="note fx-g">{g.name}</span> : null}
              <div className="tabs" role="group" aria-label={g.name || 'People'}>
                {g.people.map((p) => <button key={p.id} type="button" aria-pressed={p.id === person.id} onClick={() => go({ a: p.id })}>{p.id === me.user.id ? `${p.name} (me)` : p.name}</button>)}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="tabs fx-tabs" role="tablist">{TABS.map(([t, label]) => <button key={t} type="button" role="tab" aria-selected={tab === t} aria-pressed={tab === t} onClick={() => go({ tab: t })}>{label}</button>)}</div>
      {tab === 'overview' ? <Overview key={person.id} person={person} self={self} onTab={(t) => go({ tab: t })} />
        : tab === 'details' ? <Legacy><Body key={person.id} athleteId={person.id} lengthUnit={person.units === 'kg' ? 'cm' : 'in'} weightUnit={person.units} /></Legacy>
        : tab === 'results' ? <Legacy><div className="phone-page"><HistoryList key={person.id} athlete={person} self={self} /></div></Legacy>
        : <><p className="sub">How the program's workouts are spread across movements, time domains and loads, against the draft targets.</p><Legacy><Analysis /></Legacy></>}
    </div>
  );
}

function Overview({ person, self, onTab }: { person: Person & { program?: string }; self: boolean; onTab: (t: Tab) => void }) {
  const pq = useGetAthletePicture({ athleteId: person.id }, { query: { queryKey: getGetAthletePictureQueryKey({ athleteId: person.id }) } });
  const hp = { ...(self ? {} : { athleteId: person.id }), limit: 8, offset: 0 };
  const hq = useGetHistory(hp, { query: { queryKey: getGetHistoryQueryKey(hp) } });
  const bq = useBenchmarks(person.program ?? 'family');
  const p = pq.data as Pic | undefined;
  const h = hq.data as { results: ResultRow[]; total: number } | undefined;
  const c = p?.conditioning;
  const bests = (bq.data?.rows ?? []).flatMap((w) => {
    const mine = (w.results as R[]).filter((r) => r.athleteId === person.id);
    if (!mine.length) return [];
    const best = bestOf(mine, w.score_type)!;
    return [{ id: w.id, name: w.benchmark.label ?? w.name, best, latest: mine[0]!, n: mine.length }];
  }).sort((a, b) => b.latest.date.localeCompare(a.latest.date)).slice(0, 10);
  return (
    <>
      <div className="kpi">
        <div><b>{c?.level == null ? '–' : c.level.toFixed(2)}</b><span className="sub">conditioning level (0–1)</span></div>
        <div><b>{p?.readiness.recent == null ? '–' : `${p.readiness.recent > 0 ? '+' : ''}${p.readiness.recent}%`}</b><span className="sub">last 3 weeks vs their usual</span></div>
        <div><b>{c ? c.perWeek8.toFixed(1) : '–'}</b><span className="sub">training days a week (usual {c ? c.perWeekUsual.toFixed(1) : '–'})</span></div>
        <div><b>{h ? h.total : '–'}</b><span className="sub">results logged</span></div>
      </div>
      <p className="note">Conditioning level compares recent results with their best 12 months, each against their usual power for that kind of workout. It sets how much volume their own version of each workout gets. Details and the starting estimate are under <a href="#" onClick={(e) => { e.preventDefault(); onTab('details'); }}>Fitness details</a>.</p>
      <div className="grid">
        <section className="card">
          <div className="row sp"><h2>Recent results</h2><button className="b g sm" type="button" onClick={() => onTab('results')}>All results</button></div>
          {!h ? <p className="note">Loading…</p> : !h.results.length ? <p className="note">Nothing logged yet.</p> : (
            <ul className="fx-list">{h.results.map((r) => (
              <li key={r.id}><span><Link href={`/workout/${r.workout.id}?a=${person.id}`}>{workoutTitle(r.workout)}</Link><span className="note"> · {when(r.date)}</span></span><b>{scoreText(r as never, r.workout)}{r.rx ? '' : <span className="note"> scaled</span>}</b></li>
            ))}</ul>
          )}
        </section>
        <section className="card">
          <div className="row sp"><h2>Benchmark bests</h2><Link className="b g sm" href={`/benchmarks?track=${encodeURIComponent(person.program && person.program !== 'family' ? 'Minimal Equipment' : 'Family')}`}>Benchmarks</Link></div>
          {!bq.data ? <p className="note">{bq.isError ? "Couldn't load." : 'Loading…'}</p> : !bests.length ? <p className="note">No benchmarks done yet.</p> : (
            <ul className="fx-list">{bests.map((b) => (
              <li key={b.id}><span><Link href={`/workout/${b.id}?a=${person.id}`}>{b.name}</Link><span className="note"> · best {when(b.best.date)}{b.n > 1 ? ` · ${b.n}×` : ''}</span></span><b>{scoreText(b.best)}{b.best.rx ? '' : <span className="note"> scaled</span>}</b></li>
            ))}</ul>
          )}
        </section>
      </div>
      {p?.repeats.length ? (
        <section className="card">
          <h2>Repeated workouts</h2>
          <p className="note">Same workout and loads, done for time more than once: the change in time is the change in power.</p>
          <table className="t cards">
            <thead><tr><th>Workout</th><th>Times</th><th>First</th><th>Best</th><th>Latest</th><th>Latest vs first</th></tr></thead>
            <tbody>{p.repeats.slice(0, 8).map((r) => (
              <tr key={`${r.workoutId}${r.first.date}`}>
                <td><Link href={`/workout/${r.workoutId}`}>{r.name}</Link>{r.rx ? '' : <span className="note"> scaled</span>}</td><td data-l="Times">{r.times}</td>
                <td data-l="First">{mmss(r.first.sec)} <span className="note">{r.first.date.slice(0, 7)}</span></td>
                <td data-l="Best">{mmss(r.best.sec)} <span className="note">{r.best.date.slice(0, 7)}</span></td>
                <td data-l="Latest">{mmss(r.last.sec)} <span className="note">{r.last.date.slice(0, 7)}</span></td>
                <td className="end"><b className={r.lastVsFirst >= 0 ? 'fx-up' : 'fx-down'}>{r.lastVsFirst > 0 ? '+' : ''}{r.lastVsFirst}%</b></td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      ) : null}
    </>
  );
}
