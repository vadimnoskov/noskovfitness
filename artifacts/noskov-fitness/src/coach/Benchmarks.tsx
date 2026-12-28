/**
 * Benchmarks (new console): one table, benchmarks down the side and people across the top. Each cell shows the
 * person's best (Rx first) and when they did it; a newer result that isn't the best shows under it. "Due" = nobody in
 * the program has tested it within its retest interval. For either track; the old page stays at /coach/benchmarks/full.
 */
import { useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQuery } from '@tanstack/react-query';
import { getFitnessPage } from '@workspace/api-client-react';
import { scoreText, workoutLines } from '@workspace/fitness-core';
import { bestOf, type R, type BenchmarkRow, type BenchmarksData } from '@/pages/benchmarks';
import { usePrograms } from './Program';
import { shortDay } from './format';

const CATS = [['girl', 'The Girls'], ['hero', 'Heroes'], ['test', 'Tests'], ['lift', 'Lifts'], ['open', 'Open']] as const;
type Cat = (typeof CATS)[number][0];
const TRACKS = ['Family', 'Minimal Equipment'] as const;
const ago = (today: string, d: string) => Math.round((Date.parse(today) - Date.parse(d)) / 86400000);
const when = (today: string, d: string) => (d.slice(0, 4) === today.slice(0, 4) ? shortDay(d) : `${shortDay(d)}, ${d.slice(0, 4)}`);

export function useBenchmarks(program: string | undefined) {
  return useQuery({
    queryKey: ['cxbench', program],
    enabled: !!program,
    queryFn: () => getFitnessPage({ screen: 'benchmarks' }, { headers: { 'x-program': program! } }) as Promise<BenchmarksData>,
  });
}

export default function BenchmarksScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const track = sp.get('track') === 'Minimal Equipment' ? 'Minimal Equipment' : 'Family';
  const cat = (CATS.some(([c]) => c === sp.get('cat')) ? sp.get('cat') : 'girl') as Cat;
  const { family, home } = usePrograms();
  const program = track === 'Family' ? family : home;
  const q = useBenchmarks(program?.id);
  const [done, setDone] = useState(true);
  const [text, setText] = useState('');
  const go = (o: { track?: string; cat?: string }) => navigate(`/benchmarks?track=${encodeURIComponent(o.track ?? track)}&cat=${o.cat ?? cat}`);
  const d = q.data;
  const rows = (d?.rows ?? []).filter((r) => r.benchmark.category === cat)
    .filter((r) => !done || (r.results as R[]).some((x) => d!.athletes.some((a) => a.id === x.athleteId)))
    .filter((r) => !text.trim() || (r.benchmark.label ?? r.name).toLowerCase().includes(text.trim().toLowerCase()));
  const count = (c: Cat) => (d?.rows ?? []).filter((r) => r.benchmark.category === c && (r.results as R[]).some((x) => d!.athletes.some((a) => a.id === x.athleteId))).length;

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Benchmarks</h1>
        <Link className="b g sm" href="/benchmarks/full">All columns (old page)</Link>
      </div>
      <div className="row sp">
        <div className="tabs" role="group" aria-label="Track">{TRACKS.map((t) => <button key={t} type="button" aria-pressed={track === t} onClick={() => go({ track: t })}>{t}</button>)}</div>
        <div className="row">
          <label className="row note"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Only ones someone has done</label>
          <input className="in" style={{ width: 200 }} placeholder="Find a benchmark" value={text} onChange={(e) => setText(e.target.value)} aria-label="Find a benchmark" />
        </div>
      </div>
      <div className="tabs" role="group" aria-label="Kind">{CATS.map(([c, label]) => <button key={c} type="button" aria-pressed={cat === c} onClick={() => go({ cat: c })}>{label}{d ? ` · ${count(c)}` : ''}</button>)}</div>
      <p className="sub">Each cell is the person's best (Rx results first) and when they did it. A newer result that isn't their best shows underneath. "Due" means nobody in this program has done it within its retest interval.</p>
      {!program ? <p className="sub">{track === 'Minimal Equipment' ? 'There is no Minimal Equipment program yet.' : 'Loading…'}</p>
        : q.isError ? <div className="warnbox">Couldn't load the benchmarks.</div>
        : !d ? <p className="sub">Loading…</p>
        : !d.athletes.length ? <p className="sub">Nobody is in this program yet.</p>
        : !rows.length ? <p className="sub">{done ? 'Nobody here has done one of these yet. Untick "Only ones someone has done" to see them all.' : 'No benchmarks match.'}</p>
        : (
          <div className="card scroll">
            <table className="t bm-t cards">
              <thead><tr><th>Benchmark</th><th>Retest</th>{d.athletes.map((a) => <th key={a.id}>{a.name}</th>)}</tr></thead>
              <tbody>{rows.map((w) => <Row key={w.id} w={w} d={d} />)}</tbody>
            </table>
          </div>
        )}
    </div>
  );
}

function Row({ w, d }: { w: BenchmarkRow; d: BenchmarksData }) {
  const res = (w.results as R[]).filter((r) => d.athletes.some((a) => a.id === r.athleteId));
  const last = res[0]?.date;
  const left = last ? w.benchmark.retestEveryDays - ago(d.today, last) : -1;
  const lines = workoutLines(w as never);
  return (
    <tr>
      <td className="bm-name">
        <Link href={`/workout/${w.id}`}><b>{w.benchmark.label ?? w.name}</b></Link>
        <div className="note" title={lines.join('\n')}>{lines[0]} {lines.slice(1, 4).join(' · ')}{lines.length > 4 ? ' …' : ''}</div>
      </td>
      <td className="end">{left < 0 ? <span className="pill p-or">Due</span> : <span className="note">in {left} d</span>}</td>
      {d.athletes.map((a) => {
        const mine = res.filter((r) => r.athleteId === a.id);
        if (!mine.length) return <td key={a.id} className="note wide-only">–</td>;
        const best = bestOf(mine, w.score_type)!;
        const latest = mine[0]!;
        return (
          <td key={a.id} data-l={a.name}>
            <b>{scoreText(best)}</b>{best.rx ? '' : <span className="note"> scaled</span>}
            <div className="note">{when(d.today, best.date)}{mine.length > 1 ? ` · ${mine.length}×` : ''}</div>
            {latest !== best ? <div className="note">latest {scoreText(latest)}{latest.rx ? '' : ' scaled'} · {when(d.today, latest.date)}</div> : null}
          </td>
        );
      })}
    </tr>
  );
}
