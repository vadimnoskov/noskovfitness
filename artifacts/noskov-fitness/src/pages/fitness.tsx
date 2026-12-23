import { useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useGetAthletePicture, getGetAthletePictureQueryKey, useGetMeasurements, getGetMeasurementsQueryKey, useSaveMeasurements, useImportWeights, useSetConditioningPrior, useSetWeaknesses, usePeopleAction, getGetFitnessPageQueryKey } from '@workspace/api-client-react';
import { useMe, localToday, isCoaching } from '@/lib/session';
import { AthletePicker } from '@/pages/today';

type Curve = { minutes: number; power: number | null }[];
type Picture = {
  athlete: { id: string; name: string }; hasDims: boolean;
  coverage: { timed: number; counted: number; missing: { what: string; n: number }[] };
  allTime: (Curve[number] & { from: { date: string; name?: string; id: string } | null })[];
  byYear: { year: string; curve: Curve; points: number; area: number | null }[]; commonMinutes: number[];
  repeats: { workoutId: string; name: string; rx: boolean; times: number; first: { date: string; sec: number }; best: { date: string; sec: number }; last: { date: string; sec: number }; lastVsFirst: number; bestVsFirst: number }[];
  grid: Grid; weaknesses?: Weak; starter?: StarterInfo; levels?: Levels | null; weights?: Weights; skills?: SkillRow[];
  conditioning: { level: number | null; fromData: number | null; recentN: number; recentDays: number; prior: number | null; best: { from: string; to: string; n: number } | null; perWeek8: number; perWeekUsual: number };
  readiness: { recent: number | null; recentN: number; checkIns: number; checkIn: { pairs: number; correlation: number | null; used: boolean; today: number | null; suggests: number | null } };
  model: { family: string; basis: 'source' | 'derived' | 'assumed' | 'machine'; rule: string }[];
};
type Cell = { row: string; col: string; n: number; vsCurve: number | null; recent: number | null; prior: number | null; done12m: number; share12m: number;
  confidence: 'good' | 'some' | 'too few'; flag: 'weak' | 'rare' | null; why?: string; examples: { id: string; name?: string; date: string; minutes: number; vsCurve: number }[] };
type Grid = { from: string; to: string; fit: { a: number; b: number } | null; cells: Cell[]; counted: number; done12m: number };
type Meas = { kinds: { kind: string; label: string; how: string }[]; latest: Record<string, { date: string; value: number; unit: string } | null>; counts?: Record<string, number>; range?: Record<string, string> };

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const watts = (p: number) => Math.round(p * 1.3558);
// Categorical slots 1–3 (validated); older years recede to gray, all-time in the primary text ink.
const SERIES = ['#257de0', '#f47230', '#00b894'];
const OLD = '#c8c8c8', INK = '#191919';

/** Fitness: each person's power over duration (L1: fitness is the area under this curve) and the same curve by year (health). */
export default function FitnessPage() {
  const me = useMe();
  const sp = Object.fromEntries(new URLSearchParams(useSearch())) as { a?: string };
  const [, navigate] = useLocation();
  if (!me) return <p className="empty">Loading…</p>;
  const athlete = (isCoaching(me) ? me.logFor.find((p) => p.id === sp.a) : undefined) ?? me.user;
  return (
    <>
      <h1>{athlete.id === me.user.id ? 'My fitness' : `${athlete.name}'s fitness`}</h1>
      {isCoaching(me) ? <AthletePicker value={athlete.id} onChange={(a) => navigate(a === me.user.id ? '/fitness' : `/fitness?a=${a}`)} /> : null}
      <Body athleteId={athlete.id} lengthUnit={athlete.units === 'kg' ? 'cm' : 'in'} weightUnit={athlete.units} />
    </>
  );
}

export function Body({ athleteId, lengthUnit, weightUnit }: { athleteId: string; lengthUnit: 'in' | 'cm'; weightUnit: 'lb' | 'kg' }) {
  const q = useGetAthletePicture({ athleteId }, { query: { queryKey: getGetAthletePictureQueryKey({ athleteId }) } });
  const p = q.data as Picture | undefined;
  if (q.isLoading) return <p className="empty">Loading…</p>;
  if (!p) return <p className="warn">Couldn't load this page.</p>;
  return (
    <>
      <p className="small">Work is force × distance: your bodyweight times how far your centre of mass travels, plus the load times how far it travels. Power is work divided by time. Fitness is the area under your best power across durations; health is that curve holding up over the years. These are the definitions in the CrossFit Level 1 guide.</p>
      <Measurements athleteId={athleteId} lengthUnit={lengthUnit} weightUnit={weightUnit} open={!p.hasDims} />
      {!p.hasDims ? <p className="kopen">Runs and rows are counted without measurements. Enter all six measurements above to count the other movements.</p> : null}
      {p.conditioning ? <Condition p={p} athleteId={athleteId} /> : null}
      {p.grid ? <GridSection g={p.grid} /> : null}
      {p.weights ? <WeightsSection w={p.weights} /> : null}
      {p.levels !== undefined ? <LevelsSection l={p.levels} athleteId={athleteId} chosen={p.weaknesses?.chosen ?? []} /> : null}
      {p.skills ? <SkillsSection rows={p.skills} athleteId={athleteId} /> : null}
      {p.starter ? <StarterSection s={p.starter} athleteId={athleteId} /> : null}
      {p.weaknesses ? <WeaknessSection w={p.weaknesses} athleteId={athleteId} /> : null}
      {p.coverage.counted ? <CurveSection p={p} /> : null}
      <Repeats p={p} />
      <Model p={p} />
    </>
  );
}

function Measurements({ athleteId, lengthUnit, weightUnit, open }: { athleteId: string; lengthUnit: 'in' | 'cm'; weightUnit: 'lb' | 'kg'; open: boolean }) {
  const q = useGetMeasurements({ athleteId }, { query: { queryKey: getGetMeasurementsQueryKey({ athleteId }) } });
  const save = useSaveMeasurements();
  const imp = useImportWeights();
  const [impMsg, setImpMsg] = useState<string | null>(null);
  // Open on first view when measurements are missing; never folded away by a save or an import.
  const [startOpen] = useState(open);
  const qc = useQueryClient();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [date, setDate] = useState(localToday());
  const [ok, setOk] = useState(false);
  const m = q.data as Meas | undefined;
  if (!m) return null;
  const err = save.error as { data?: { error?: string } } | null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = Object.fromEntries(Object.entries(vals).filter(([, v]) => v.trim()).map(([k, v]) => [k, Number(v)]));
    save.mutate({ data: { athleteId, date, lengthUnit, weightUnit, values } }, { onSuccess: () => {
      setOk(true); setVals({});
      qc.invalidateQueries({ queryKey: getGetMeasurementsQueryKey({ athleteId }) });
      qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) });
    } });
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    setImpMsg(`Reading ${f.name}…`);
    imp.mutate({ data: { athleteId, csv: await f.text() } }, {
      onSuccess: (r) => { const x = r as { imported: number; from: string; to: string }; setImpMsg(`Imported ${x.imported} weights, ${x.from} to ${x.to}.`); qc.invalidateQueries({ queryKey: getGetMeasurementsQueryKey({ athleteId }) }); qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }); },
      onError: (e) => setImpMsg((e as { data?: { error?: string } }).data?.error ?? 'Could not import that file.'),
    });
  };
  return (
    <details className="card" open={startOpen}>
      <summary><b>Body measurements</b> <span className="small">({m.kinds.filter((k) => m.latest[k.kind]).length} of 6 entered)</span></summary>
      <p className="small">Used only to compute work and power; kept in the app's database. Re-enter bodyweight when it changes; the heights rarely change for adults.</p>
      <form onSubmit={submit} className="measform">
        <label>Date <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {m.kinds.map((k) => {
          const cur = m.latest[k.kind];
          return (
            <label key={k.kind}>{k.label} ({k.kind === 'weight' ? weightUnit : lengthUnit})
              <input type="number" step="0.1" inputMode="decimal" value={vals[k.kind] ?? ''} placeholder={cur ? `${cur.value} ${cur.unit}` : ''}
                onChange={(e) => { setOk(false); setVals({ ...vals, [k.kind]: e.target.value }); }} />
              <span className="small">{k.how}{cur ? ` Last: ${cur.value} ${cur.unit} on ${cur.date}.` : ''}</span>
            </label>
          );
        })}
        <div className="row wrap"><button type="submit" className="btn primary" disabled={save.isPending || !Object.values(vals).some((v) => v.trim())}>Save</button></div>
        {err ? <p className="warn" role="alert">{err.data?.error ?? 'Could not save.'}</p> : null}
        {ok ? <p className="ok">Saved.</p> : null}
      </form>
      <label className="small" style={{ display: 'block', marginTop: 10 }}>Or import bodyweight history from a BTWB measurements export (.csv):{' '}
        <input type="file" accept=".csv,text/csv,text/plain,text/comma-separated-values,application/vnd.ms-excel" disabled={imp.isPending} onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {impMsg ? <p className="small" role="status">{impMsg}</p> : null}
      <p className="small">Bodyweights stored: {m.counts?.weight ?? 0}{m.counts?.weight ? ` (${m.range?.weight})` : ''}.</p>
    </details>
  );
}

const W = 640, H = 320, L = 52, R = 70, T = 16, B = 40;
function CurveSection({ p }: { p: Picture }) {
  const recent = p.byYear.slice(-3);
  const older = p.byYear.slice(0, -3);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...p.allTime.map((c) => c.power ?? 0));
  const yMax = Math.ceil(max / 50) * 50;
  const lx = (t: number) => L + (Math.log(t) / Math.log(60)) * (W - L - R);
  const ly = (v: number) => T + (1 - v / yMax) * (H - T - B);
  // Smoothed through the measured points (monotone: never overshoots them); the area under the all-time curve is shaded.
  const path = (c: Curve) => smoothPath(c.filter((x) => x.power !== null).map((x) => [lx(x.minutes), ly(x.power!)] as [number, number]));
  const allPts = p.allTime.filter((x) => x.power !== null);
  const area = allPts.length > 1 ? `${path(p.allTime)} L${lx(allPts.at(-1)!.minutes).toFixed(1)},${ly(0).toFixed(1)} L${lx(allPts[0]!.minutes).toFixed(1)},${ly(0).toFixed(1)} Z` : '';
  const last = (c: Curve) => [...c].reverse().find((x) => x.power !== null);
  const ticks = [1, 2, 4, 8, 12, 20, 30, 60];
  const pct = p.coverage.timed ? Math.round((p.coverage.counted / p.coverage.timed) * 100) : 0;
  const h = hover !== null ? p.allTime[hover] : null;
  return (
    <section>
      <h2 className="sec">Power over duration</h2>
      <p className="small">Best average power held for at least each duration. Computed for {p.coverage.counted} of {p.coverage.timed} timed and AMRAP results ({pct}%); the rest include movements with no distance rule (most often: {p.coverage.missing.slice(0, 4).map((m) => `${m.what} ${m.n}`).join(', ')}).</p>
      <div className="row wrap small" aria-label="Legend">
        <span><svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke={INK} strokeWidth="2" strokeDasharray="4 3" /></svg> All time</span>
        {recent.map((y, i) => <span key={y.year}><svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke={SERIES[i]} strokeWidth="2" /></svg> {y.year}</span>)}
        {older.length ? <span><svg width="18" height="8"><line x1="0" y1="4" x2="18" y2="4" stroke={OLD} strokeWidth="2" /></svg> {older[0]!.year}–{older[older.length - 1]!.year}</span> : null}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Power versus duration, all time and by year" onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={ly(yMax * f)} y2={ly(yMax * f)} stroke="#e6e6e6" /><text x={L - 6} y={ly(yMax * f) + 4} textAnchor="end" fontSize="11" fill="#666">{Math.round(yMax * f)}</text></g>)}
        {ticks.map((t) => <text key={t} x={lx(t)} y={H - B + 16} textAnchor="middle" fontSize="11" fill="#666">{t}</text>)}
        <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#666">minutes (log scale)</text>
        <text x={12} y={T + 4} fontSize="11" fill="#666" transform={`rotate(-90 12 ${T + 4})`} textAnchor="end">ft-lb/s</text>
        {area ? <path d={area} fill={INK} opacity={0.07} /> : null}
        {older.map((y) => <path key={y.year} d={path(y.curve)} fill="none" stroke={OLD} strokeWidth="1.5" />)}
        {recent.map((y, i) => <path key={y.year} d={path(y.curve)} fill="none" stroke={SERIES[i]} strokeWidth="2" />)}
        <path d={path(p.allTime)} fill="none" stroke={INK} strokeWidth="2" strokeDasharray="5 4" />
        {recent.map((y) => { const e = last(y.curve); return e ? <text key={y.year} x={lx(e.minutes) + 6} y={ly(e.power!) + 4} fontSize="11" fill={INK}>{y.year}</text> : null; })}
        {p.allTime.map((c, i) => c.power !== null ? (
          <g key={c.minutes} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}>
            <rect x={lx(c.minutes) - 14} y={T} width={28} height={H - T - B} fill="transparent" />
            <circle cx={lx(c.minutes)} cy={ly(c.power)} r={hover === i ? 5 : 4} fill={INK} stroke="#fff" strokeWidth="2" />
          </g>) : null)}
        {h && h.power !== null ? <line x1={lx(h.minutes)} x2={lx(h.minutes)} y1={T} y2={H - B} stroke="#999" strokeDasharray="2 3" /> : null}
      </svg>
      <p className="small" aria-live="polite" style={{ minHeight: '1.4em' }}>{h && h.power !== null && h.from
        ? <>At {h.minutes} min: <b>{h.power} ft-lb/s</b> ({watts(h.power)} W), from <Link href={`/workout/${h.from.id}`}>{h.from.name ?? 'a workout'}</Link> on {h.from.date}.</>
        : 'Hover or tab to a point to see the effort behind it.'}</p>
      <table className="ktable">
        <thead><tr><th>Year</th><th>Results counted</th><th>Area ({p.commonMinutes.length >= 2 ? `${p.commonMinutes[0]}–${p.commonMinutes[p.commonMinutes.length - 1]} min` : 'not comparable'})</th>{[1, 4, 12, 30].map((t) => <th key={t}>{t} min</th>)}</tr></thead>
        <tbody>{[...p.byYear].reverse().map((y) => (
          <tr key={y.year}><td>{y.year}</td><td>{y.points}</td><td>{y.area ?? '–'}</td>{[1, 4, 12, 30].map((t) => <td key={t}>{y.curve.find((c) => c.minutes === t)?.power ?? '–'}</td>)}</tr>
        ))}</tbody>
      </table>
      <p className="small">The area compares years only over the durations every year reached, so it is like for like. A year with few results counted can look weaker than it was.</p>
      <HealthChart years={p.byYear} common={p.commonMinutes} />
    </section>
  );
}

/** A monotone cubic path through points sorted by x (Fritsch–Carlson): smooth, and it never overshoots a point. */
function smoothPath(pts: [number, number][]): string {
  if (pts.length < 3) return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const n = pts.length, d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1]![1] - pts[i]![1]) / (pts[i + 1]![0] - pts[i]![0]));
  m.push(d[0]!);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1]! * d[i]! <= 0 ? 0 : (d[i - 1]! + d[i]!) / 2);
  m.push(d[n - 2]!);
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i]! / d[i]!, b = m[i + 1]! / d[i]!, s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]!; m[i + 1] = t * b * d[i]!; }
  }
  let out = `M${pts[0]![0].toFixed(1)},${pts[0]![1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!, h = (x1 - x0) / 3;
    out += ` C${(x0 + h).toFixed(1)},${(y0 + m[i]! * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - m[i + 1]! * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return out;
}

/** Health (L1: fitness that holds up over the years): each year's area under its curve, over the durations every year reached. */
function HealthChart({ years, common }: { years: Picture['byYear']; common: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = years.filter((y) => y.area !== null);
  if (pts.length < 2 || common.length < 2) return null;
  const w = 640, h = 200, l = 52, r = 20, t = 16, b = 32;
  const max = Math.max(...pts.map((y) => y.area!)), yMax = Math.ceil(max / 100) * 100 || 1;
  // Placed by year, so a year without results shows as a gap in the axis, not hidden.
  const y0 = Number(pts[0]!.year), y1 = Number(pts.at(-1)!.year);
  const x = (i: number) => l + ((Number(pts[i]!.year) - y0) / Math.max(1, y1 - y0)) * (w - l - r);
  const thisYear = String(new Date().getFullYear());
  const y = (v: number) => t + (1 - v / yMax) * (h - t - b);
  const sel = hover !== null ? pts[hover]! : null;
  return (
    <>
      <h3 className="sec">Health: fitness over the years</h3>
      <p className="small">Each year's area under its curve over {common[0]}–{common[common.length - 1]} min (the durations every year reached). Health is this holding up, or rising, as the years go by (L1, What Is Fitness? Part 2).</p>
      <svg viewBox={`0 0 ${w} ${h}`} className="chart" role="img" aria-label="Area under the power curve by year" onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={l} x2={w - r} y1={y(yMax * f)} y2={y(yMax * f)} stroke="#e6e6e6" /><text x={l - 6} y={y(yMax * f) + 4} textAnchor="end" fontSize="11" fill="#666">{Math.round(yMax * f)}</text></g>)}
        {pts.map((p, i) => <text key={p.year} x={x(i)} y={h - b + 16} textAnchor="middle" fontSize="11" fill="#666">{pts.length > 12 && i % 2 ? '' : p.year}</text>)}
        {/* A year with no results breaks the line instead of being drawn through. */}
        <path d={pts.map((p, i) => `${i && Number(p.year) - Number(pts[i - 1]!.year) === 1 ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.area!).toFixed(1)}`).join(' ')} fill="none" stroke={SERIES[0]} strokeWidth="2" />
        {pts.map((p, i) => (
          <g key={p.year} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}>
            <rect x={x(i) - 14} y={t} width={28} height={h - t - b} fill="transparent" />
            <circle cx={x(i)} cy={y(p.area!)} r={hover === i ? 5 : 4} fill={SERIES[0]} stroke="#fff" strokeWidth="2" />
          </g>
        ))}
      </svg>
      <p className="small" aria-live="polite" style={{ minHeight: '1.4em' }}>{sel ? <>{sel.year}{sel.year === thisYear ? ' (so far)' : ''}: area <b>{sel.area}</b> from {sel.points} results.</> : 'Hover or tab to a year. The numbers are in the table above.'}</p>
    </>
  );
}

function Repeats({ p }: { p: Picture }) {
  if (!p.repeats.length) return null;
  return (
    <section>
      <h2 className="sec">Repeated workouts</h2>
      <p className="small">Same workout, same loads, finished for time. The work is the same each time, so the change in power is the ratio of the times (L1 guide); no measurements needed.</p>
      <table className="ktable">
        <thead><tr><th>Workout</th><th>Times</th><th>First</th><th>Best</th><th>Latest</th><th>Latest vs first</th></tr></thead>
        <tbody>{p.repeats.map((r) => (
          <tr key={`${r.workoutId}${r.first.date}`}>
            <td><Link href={`/workout/${r.workoutId}`}>{r.name}</Link>{r.rx ? '' : <span className="small"> (scaled)</span>}</td><td>{r.times}</td>
            <td>{mmss(r.first.sec)} <span className="small">{r.first.date.slice(0, 7)}</span></td>
            <td>{mmss(r.best.sec)} <span className="small">{r.best.date.slice(0, 7)}</span></td>
            <td>{mmss(r.last.sec)} <span className="small">{r.last.date.slice(0, 7)}</span></td>
            <td><b>{r.lastVsFirst > 0 ? '+' : ''}{r.lastVsFirst}%</b> power</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
}

const BASIS = { machine: 'Concept2’s published formula (BTWB uses it too)', source: 'as in the L1 / Fran tables', derived: 'same rule, from the five heights', assumed: 'needs an assumption (review)' } as const;
function Model({ p }: { p: Picture }) {
  return (
    <details className="card">
      <summary><b>How each movement's work is counted</b></summary>
      <p className="small">Movements not listed (single-unders, toes-to-bar, carries, swimming…) have no distance rule, so a result that includes them gets no power number rather than a guessed one.</p>
      <table className="ktable"><thead><tr><th>Movement</th><th>Rule</th><th>Basis</th></tr></thead>
        <tbody>{p.model.map((m) => <tr key={m.family}><td>{m.family}</td><td className="small">{m.rule}</td><td className="small">{BASIS[m.basis]}</td></tr>)}</tbody></table>
    </details>
  );
}

const ROWS = [['short', 'Short', 'under 5 min'], ['medium', 'Medium', '5–10 min'], ['long', 'Long', '11–20 min'], ['endurance', 'Endurance', 'over 20 min']] as const;
const COLS = [['G', 'Gymnastics'], ['W', 'Weightlifting'], ['M', 'Run, row, bike'], ['mixed', 'Mixed']] as const;
const signed = (x: number) => `${x > 0 ? '+' : ''}${x}%`;
/** Weaknesses with evidence: each cell compares results with the person's own usual power at that duration. */
function GridSection({ g }: { g: Grid }) {
  const [open, setOpen] = useState<string | null>(null);
  const cell = (r: string, c: string) => g.cells.find((x) => x.row === r && x.col === c)!;
  const sel = open ? g.cells.find((x) => `${x.row}|${x.col}` === open) : undefined;
  const flagged = g.cells.filter((c) => c.flag);
  return (
    <section>
      <h2 className="sec">Strengths and weaknesses</h2>
      <p className="small">Last 3 years ({g.from} to {g.to}), {g.counted} results with a power number. The big number compares that kind of workout with your usual power for the same modality at the same duration (+5% = 5% above your usual). It is for information only: within one modality it mixes you with how the modality is measured. Cells are flagged only on two things the data shows directly: <b>Declining</b>, 10 points or more lower in the last 12 months than in the 2 years before; and <b>Rarely trained</b>, done at most once in the last 12 months though it was part of your training before.</p>
      {!g.fit ? <p className="kopen">Not enough results with a power number yet (8 needed).</p> : (
        <>
          <div className="gridwrap"><table className="wgrid">
            <thead><tr><th></th>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead>
            <tbody>{ROWS.map(([r, label, sub]) => (
              <tr key={r}><th scope="row">{label}<div className="small">{sub}</div></th>
                {COLS.map(([c]) => {
                  const x = cell(r, c);
                  const k = `${r}|${c}`;
                  return (
                    <td key={c} className={`wc ${x.flag ? `w-${x.flag}` : ''} ${x.confidence === 'too few' ? 'w-thin' : ''}`}>
                      <button type="button" aria-pressed={open === k} onClick={() => setOpen(open === k ? null : k)}
                        aria-label={`${label} ${c}: ${x.vsCurve === null || x.confidence === 'too few' ? 'not enough data' : signed(x.vsCurve)}, ${x.n} results${x.flag ? `, ${x.flag === 'weak' ? 'declining' : 'rarely trained'}` : ''}`}>
                        <b>{x.confidence === 'too few' || x.vsCurve === null ? '–' : signed(x.vsCurve)}</b>
                        <span className="small">{x.n} result{x.n === 1 ? '' : 's'} · {x.done12m} in 12 mo</span>
                        {x.recent !== null && x.prior !== null ? <span className="small">trend {signed(x.prior)} → {signed(x.recent)}</span> : null}
                        {x.flag ? <span className={`wflag`}>{x.flag === 'weak' ? 'Declining' : 'Rarely trained'}</span> : null}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}</tbody>
          </table></div>
          {flagged.length ? (
            <ul className="small">{flagged.map((c) => <li key={`${c.row}${c.col}`}><b>{ROWS.find((r) => r[0] === c.row)![1]} {COLS.find((x) => x[0] === c.col)![1].toLowerCase()}</b>: {c.flag === 'weak' ? 'declining' : 'rarely trained'}, {c.why}.</li>)}</ul>
          ) : <p className="small">Nothing is declining or has dropped out of training.</p>}
          {sel ? (
            <div className="card">
              <b>{ROWS.find((r) => r[0] === sel.row)![1]} · {COLS.find((x) => x[0] === sel.col)![1]}</b>
              <span className="small"> — {sel.n} results, confidence: {sel.confidence}{sel.recent !== null ? `; last 12 months ${signed(sel.recent)}` : ''}{sel.prior !== null ? `, before ${signed(sel.prior)}` : ''}</span>
              {sel.examples.length ? <ul className="small">{sel.examples.map((e) => <li key={e.id + e.date}><Link href={`/workout/${e.id}`}>{e.name ?? 'Workout'}</Link> · {e.date} · {e.minutes} min · {signed(e.vsCurve)}</li>)}</ul> : <p className="small">No results here in the last 3 years.</p>}
            </div>
          ) : <p className="small">Tap a cell to see the workouts behind it.</p>}
          <p className="small">The planner leans a little toward declining and rarely trained cells (for the family, averaged over everyone) (the "weakness focus" weight in Settings); balance across the targets still comes first.</p>
        </>
      )}
    </section>
  );
}

/** Conditioning level (0–1) and readiness, with how each was worked out. */
function Condition({ p, athleteId }: { p: Picture; athleteId: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const set = useSetConditioningPrior();
  const [val, setVal] = useState('');
  const c = p.conditioning, r = p.readiness;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const v = val.trim() === '' ? null : Number(val);
    set.mutate({ data: { athleteId, prior: v } }, { onSuccess: () => { setVal(''); qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }); } });
  };
  return (
    <section>
      <h2 className="sec">Conditioning and readiness</h2>
      <div className="row wrap" style={{ gap: 24 }}>
        <div><div className="small">Conditioning level</div><div className="bignum">{c.level === null ? '–' : c.level.toFixed(2)}</div></div>
        <div><div className="small">Lately (last 3 weeks)</div><div className="bignum">{r.recent === null ? '–' : `${r.recent > 0 ? '+' : ''}${r.recent}%`}</div></div>
        <div><div className="small">Training days per week</div><div className="bignum">{c.perWeek8.toFixed(1)}</div><div className="small">usual {c.perWeekUsual.toFixed(1)}</div></div>
      </div>
      <ul className="small">
        <li><b>Conditioning level</b> (0–1): {c.fromData !== null && c.best
          ? <>your results in the last {c.recentDays} days ({c.recentN}) are at {pct(c.fromData)} of your best 12 months ({c.best.from} to {c.best.to}, {c.best.n} results), each compared with your usual power for that kind of workout and duration.</>
          : <>not enough recent results with a power number to measure it.</>}
          {c.prior !== null ? <> The coach's starting estimate, {c.prior.toFixed(2)}, counts as 3 results{c.fromData !== null ? `; with ${Math.min(c.recentN, 10)} recent results the blend is ${c.level?.toFixed(2)}` : ''}.</> : null}
          {' '}It will set how much volume and complexity your own version of each workout gets (Individual Rx, Phase 7).</li>
        <li><b>Lately</b>: your last 3 weeks of results ({r.recentN}) against your usual over the past year{r.recent === null ? ' (needs at least 2 results)' : ''}.</li>
        <li><b>Check-in</b> ("How do you feel today?" on Today): {r.checkIns} so far; {r.checkIn.pairs} on days with a result.{' '}
          {r.checkIn.used
            ? <>It predicts your results (correlation {r.checkIn.correlation}), so it is used{r.checkIn.suggests !== null ? `: today's answer suggests about ${r.checkIn.suggests > 0 ? '+' : ''}${r.checkIn.suggests}% vs your usual` : ''}.</>
            : <>Not used yet: it counts once at least 10 check-ins match a result that day and they line up (correlation 0.2 or more{r.checkIn.correlation !== null ? `; now ${r.checkIn.correlation}` : ''}).</>}</li>
      </ul>
      {me?.user.isCoach || (isCoaching(me) && athleteId !== me?.user.id) ? (
        <form className="row wrap" onSubmit={save}>
          <label className="small">Coach's starting estimate (0–1){c.prior !== null ? `, now ${c.prior.toFixed(2)}` : ''}: <input type="number" min={0} max={1} step={0.05} value={val} onChange={(e) => setVal(e.target.value)} placeholder={c.prior === null ? 'e.g. 0.75' : String(c.prior)} style={{ width: 90 }} /></label>
          <button type="submit" className="btn sm" disabled={set.isPending}>{val.trim() === '' && c.prior !== null ? 'Clear' : 'Save'}</button>
        </form>
      ) : null}
    </section>
  );
}

type Weak = { chosen: string[]; list: { key: string; name: string; why: string; from: 'coach' | 'results' }[]; options: { key: string; name: string }[];
  suggestions: { key: string; name: string; why: string; recent: boolean }[] };
/** Skill weaknesses for warm-up weakness work: the coach's list, what the results show, and suggestions. */
function WeaknessSection({ w, athleteId }: { w: Weak; athleteId: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const set = useSetWeaknesses();
  const [pick, setPick] = useState('');
  const coach = !!me?.user.isCoach || (isCoaching(me) && athleteId !== me?.user.id);
  const save = (keys: string[]) => set.mutate({ data: { athleteId, keys } }, { onSuccess: () => { setPick(''); qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }); } });
  const left = w.options.filter((o) => !w.chosen.includes(o.key));
  const older = w.suggestions.filter((s) => !s.recent);
  return (
    <section>
      <h2 className="sec">Weakness work</h2>
      <p className="small">One of these goes into the warm-up on Today, about 5 minutes, rotating day to day. It is skipped when the workout already has that movement or one like it, so it never tires you for the workout (L2: weakness work belongs in the warm-up).</p>
      {w.list.length ? <ul>{w.list.map((x) => (
        <li key={x.key}><b>{x.name}</b> <span className="small">({x.why})</span>
          {coach && x.from === 'coach' ? <> <button type="button" className="btn sm" disabled={set.isPending} onClick={() => save(w.chosen.filter((k) => k !== x.key))}>Remove</button></> : null}</li>))}</ul>
        : <p className="small">None yet.</p>}
      {older.length ? (
        <>
          <p className="small">Older evidence (more than 2 years ago; not used unless the coach adds it):</p>
          <ul className="small">{older.map((s) => (
            <li key={s.key}>{s.name}: {s.why}
              {coach ? <> <button type="button" className="btn sm" disabled={set.isPending} onClick={() => save([...w.chosen, s.key])}>Add</button></> : null}</li>))}</ul>
        </>
      ) : null}
      {!w.list.some((x) => x.from === 'results') ? <p className="small">The last 2 years of results show no skill movement whose workouts were modified much more often than usual.</p> : null}
      {coach ? (
        <form className="row wrap" onSubmit={(e) => { e.preventDefault(); if (pick) save([...w.chosen, pick]); }}>
          <label className="small">Add a weakness: <select value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Choose a movement</option>{left.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}</select></label>
          <button type="submit" className="btn sm" disabled={!pick || set.isPending}>Add</button>
        </form>
      ) : null}
    </section>
  );
}

type Mark = 'good' | 'needs-work' | 'not-here';
type StarterInfo = {
  starter: { from?: string; beginner?: boolean; screen?: Record<string, Mark>; screenDate?: string } | null;
  rules: { halfVolumeDays: number; noSingleMaxDays: number; conditioningTestsFrom: number };
  tests: { key: string; label: string; what: string; last?: { date: string; text: string }; due: boolean; dueOn?: string; level?: string }[];
  scheduled: { id: string; date: string; status: string; test: string; name: string }[];
  movements: { key: string; name: string; pages: string }[];
};
const MARKS: { v: Mark; label: string }[] = [{ v: 'good', label: 'good' }, { v: 'needs-work', label: 'needs work' }, { v: 'not-here', label: 'not here' }];

/** Starter tests: the movement check, the test schedule, and each test's last result and quarterly re-test. */
function StarterSection({ s, athleteId }: { s: StarterInfo; athleteId: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const act = usePeopleAction();
  const coach = !!me?.user.isCoach || (isCoaching(me) && athleteId !== me?.user.id);
  const [from, setFrom] = useState(localToday());
  const [beginner, setBeginner] = useState(s.starter?.beginner ?? true);
  const [marks, setMarks] = useState<Record<string, Mark>>(s.starter?.screen ?? {});
  const [screenDate, setScreenDate] = useState(s.starter?.screenDate ?? localToday());
  const [msg, setMsg] = useState<string | null>(null);
  const run = (action: 'scheduleStarter' | 'saveScreen' | 'clearStarter', data: Record<string, string>, ok: (r: Record<string, unknown>) => string) => {
    setMsg(null);
    act.mutate({ action, data: { athleteId, ...data } }, {
      onSuccess: (r) => { setMsg(ok(r as Record<string, unknown>)); qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }); qc.invalidateQueries({ queryKey: getGetFitnessPageQueryKey() }); },
      onError: (e) => setMsg((e as { data?: { error?: string } }).data?.error ?? 'Could not save.'),
    });
  };
  const upcoming = s.scheduled.filter((d) => d.date >= localToday() && d.status !== 'done');
  const due = s.tests.filter((t) => t.due);
  const st = s.starter;
  return (
    <details className="card" open={coach && (!st?.from || upcoming.length > 0)}>
      <summary><b>Starter tests</b> <span className="small">({s.tests.length - due.length} of {s.tests.length} done in the last 3 months)</span></summary>
      <p className="small">A new athlete's first weeks: mechanics first, then consistency, then intensity. A movement check of the nine foundational movements; heavy 5s (no single-rep max); strict pull-ups, push-ups and dips for max reps; and three conditioning tests. Each one is re-tested every 3 months and kept here on one page (L1: Scaling, Gymnastics, Movement Guide; L2: benchmarks).</p>
      {st?.from ? <p className="small">Started {st.from}{st.beginner ? `. Beginner: half volume until day ${s.rules.halfVolumeDays}, no single-rep max until day ${s.rules.noSingleMaxDays} (Individual Rx shows it on Today).` : '.'}</p> : null}
      <table className="equip small"><thead><tr><th>Test</th><th>Last</th><th>Next</th></tr></thead><tbody>
        {s.tests.map((t) => (
          <tr key={t.key}><td>{t.label}<br /><span className="small">{t.what}</span></td>
            <td>{t.last ? <>{t.last.text} <span className="small">({t.last.date})</span>{t.level ? <><br /><span className="small">{t.level}</span></> : null}</> : '—'}</td>
            <td>{t.due ? <b>due</b> : t.dueOn}</td></tr>))}
      </tbody></table>
      {upcoming.length ? (
        <>
          <p className="small"><b>Scheduled:</b></p>
          <ul className="small">{upcoming.map((d) => <li key={d.id}>{d.date}: {d.name}</li>)}</ul>
        </>
      ) : null}
      {coach ? (
        <form className="row wrap" onSubmit={(e) => { e.preventDefault(); run('scheduleStarter', { from, beginner: beginner ? '1' : '0' }, (r) => {
          const n = (r.scheduled as unknown[]).length, no = r.notPossible as { test: string; why: string }[];
          return `Scheduled ${n} tests as approved days on the program; the open days around them were re-planned.${no.length ? ` Not scheduled: ${no.map((x) => `${x.test} (${x.why})`).join('; ')}.` : ''}`;
        }); }}>
          <label>From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label><input type="checkbox" checked={beginner} onChange={(e) => setBeginner(e.target.checked)} /> New to this training (half volume for 2 weeks; conditioning tests from week 3)</label>
          <button type="submit" className="btn" disabled={act.isPending}>{upcoming.length ? 'Re-schedule starter tests' : 'Schedule starter tests'}</button>
          {st?.from ? <button type="button" className="btn sm" disabled={act.isPending} onClick={() => run('clearStarter', { today: localToday() }, () => 'Removed the upcoming starter days and the beginner rules.')}>Stop</button> : null}
        </form>
      ) : null}
      <h3 className="sec">Movement check</h3>
      <p className="small">Watch each movement against its points of performance (Movement Guide pages in brackets) and mark it. Overhead and barbell movements a location cannot do are "not here".{st?.screenDate ? ` Last checked ${st.screenDate}.` : ''}</p>
      <ul className="screen">{s.movements.map((m) => (
        <li key={m.key}>{me?.user.isCoach ? <Link href={`/knowledge/movements/${m.key}`}>{m.name}</Link> : m.name} <span className="small">(pp. {m.pages})</span>{' '}
          {coach ? <div className="marks">{MARKS.map((x) => (
            <label key={x.v} className="small"><input type="radio" name={`scr-${m.key}`} checked={marks[m.key] === x.v} onChange={() => setMarks({ ...marks, [m.key]: x.v })} /> {x.label} </label>
          ))}</div> : <span className="small">{marks[m.key] ? MARKS.find((x) => x.v === marks[m.key])!.label : 'not checked'}</span>}
        </li>))}</ul>
      {coach ? (
        <form className="row wrap" onSubmit={(e) => { e.preventDefault(); run('saveScreen', { date: screenDate, marks: JSON.stringify(marks) }, () => 'Movement check saved.'); }}>
          <label>Date <input type="date" value={screenDate} onChange={(e) => setScreenDate(e.target.value)} /></label>
          <button type="submit" className="btn" disabled={act.isPending || !Object.keys(marks).length}>Save the check</button>
        </form>
      ) : null}
      {msg ? <p className="small" role="status">{msg}</p> : null}
    </details>
  );
}

type WL = { workout: string; level?: number; under20?: boolean; date: string; value: number; source?: string };
type Levels = {
  fitness: { level?: number; categories: { key: string; name: string; level?: number; open: boolean; results: WL[]; missing: string[] }[] };
  imbalances: { key: string; name: string; note?: string; status: 'major' | 'minor' | 'balanced' | 'not enough'; spread?: number; lowest?: string; missing: string[];
    members: { name: string; level?: number; under20?: boolean; from?: string; date?: string; source?: string }[] }[];
  workouts: WL[]; tables: number; suggest: { key: string; name: string; why: string }[];
};
const lvText = (w: { level?: number; under20?: boolean }) => (w.under20 ? 'under 20' : String(w.level));
const STATUS: Record<string, string> = { major: 'Major imbalance', minor: 'Minor imbalance', balanced: 'Balanced', 'not enough': 'Not enough results' };

/** Levels (percentile of everyone's best results), Fitness Level and imbalances, from the coach's percentile tables. */
function LevelsSection({ l, athleteId, chosen }: { l: Levels | null; athleteId: string; chosen: string[] }) {
  const me = useMe();
  const qc = useQueryClient();
  const act = usePeopleAction();
  const set = useSetWeaknesses();
  const [msg, setMsg] = useState<string | null>(null);
  const coach = !!me?.user.isCoach || (isCoaching(me) && athleteId !== me?.user.id);
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setMsg(`Reading ${f.name}…`);
    act.mutate({ action: 'savePercentiles', data: { tsv: await f.text() } }, {
      onSuccess: (r) => { const x = r as { tables: number; workouts: number }; setMsg(`Loaded ${x.workouts} workouts (${x.tables} tables).`); qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }); },
      onError: (e) => setMsg((e as { data?: { error?: string } }).data?.error ?? 'Could not read that file.'),
    });
  };
  if (!l) {
    return me?.user.isCoach ? (
      <details className="card"><summary><b>Levels and imbalances</b> <span className="small">(needs the percentile tables)</span></summary>
        <p className="small">Upload the percentile tables file (btwb_percentiles.tsv, in Drive → 05 Workout and results data). It stays in the app's database.</p>
        <input type="file" accept=".tsv,.txt,text/plain,text/tab-separated-values" disabled={act.isPending} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
        {msg ? <p className="small" role="status">{msg}</p> : null}
      </details>
    ) : null;
  }
  const open = l.fitness.categories.filter((c) => c.open).length;
  const flagged = l.imbalances.filter((g) => g.status === 'major' || g.status === 'minor');
  return (
    <details className="card" open>
      <summary><b>Levels</b> <span className="small">{l.fitness.level !== undefined ? `Fitness Level ${l.fitness.level}` : `${open} of 8 categories open`}{flagged.length ? ` · ${flagged.length} imbalance${flagged.length > 1 ? 's' : ''}` : ''}</span></summary>
      <p className="small">A level is where your best prescribed result of the last year falls among everyone's best results on that workout: 75 means better than 75% of them. A category opens with 2 results; Fitness Level is the average of all 8 categories. Levels under 20 aren't estimated. A lift's best set from any lifting workout counts (a set of 5 against 5-rep maxes); a working set reads lower than a true max. (The method and tables are from BTWB; they compare with adults.)</p>
      <table className="equip small"><thead><tr><th>Category</th><th>Level</th><th>From</th></tr></thead><tbody>
        {l.fitness.categories.map((c) => (
          <tr key={c.key}><td>{c.name}</td><td>{c.open ? <b>{c.level}</b> : `${c.results.length} of 2`}</td>
            <td>{c.results.map((r) => `${r.workout.replace(' : 1 Rep Max', ' 1RM').replace(' : 3 Rep Max', ' 3RM').replace(' : 5 Rep Max', ' 5RM')} ${lvText(r)}`).join(', ') || '—'}
              {c.missing.length && !c.open ? <div className="small">Log one of: {c.missing.slice(0, 4).join(', ')}</div> : null}</td></tr>))}
      </tbody></table>
      <h3 className="sec">Imbalances</h3>
      <p className="small">Levels compared inside each group, best result of the last year each: 10+ levels apart is a major imbalance, 5–9 minor. A big gap points to strength, mobility or technique holding the lower one back.</p>
      {l.imbalances.map((g) => (
        <div key={g.key} className={`imb ${g.status.replace(' ', '-')}`}>
          <b>{g.name}</b> <span className="small">{STATUS[g.status]}{g.spread !== undefined ? ` (${g.spread} levels${g.lowest ? `; lowest: ${g.lowest.toLowerCase()}` : ''})` : ''}</span>
          <ul className="bars">{g.members.map((m) => (
            <li key={m.name}><span className="lbl">{m.name}</span>
              <span className="trk"><span className="fill" style={{ width: m.from ? `${m.level ?? 10}%` : 0 }} /></span>
              <span className="small">{m.from ? lvText(m) : 'missing'}</span>
              {m.from ? <span className="small src">{m.source ? `best set in ${m.source}` : m.from}, {m.date}</span> : null}</li>))}</ul>
          {g.note && g.status !== 'not enough' ? <p className="small">{g.note}</p> : null}
          {g.missing.length ? <p className="small">Missing results for: {g.missing.join(', ')}.</p> : null}
        </div>
      ))}
      {coach && l.suggest.length ? (
        <div className="kopen">{l.suggest.map((s) => (
          <p key={s.key} className="small"><b>{s.name}</b>: {s.why}. <button type="button" className="btn sm" disabled={set.isPending || chosen.includes(s.key)}
            onClick={() => set.mutate({ data: { athleteId, keys: [...chosen, s.key] } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }) })}>Add to weakness work</button></p>))}</div>
      ) : null}
      {me?.user.isCoach ? (
        <label className="small" style={{ display: 'block', marginTop: 8 }}>Replace the percentile tables: <input type="file" accept=".tsv,.txt,text/plain" disabled={act.isPending} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
      ) : null}
      {msg ? <p className="small" role="status">{msg}</p> : null}
    </details>
  );
}

type LF = { factor: number; n: number; from: string; to: string; name: string };
type Weights = { coach: Record<string, number> | null; learned: { byFamily: Record<string, LF>; byKind: Record<string, LF> } };
const KIND_LABEL: Record<string, string> = { barbell: 'Barbell', dumbbell: 'Dumbbell', kettlebell: 'Kettlebell', medball: 'Medicine ball' };

/** What the person's weights have learned from their results, and which ones the coach set. */
function WeightsSection({ w }: { w: Weights }) {
  const kinds = ['barbell', 'dumbbell', 'kettlebell', 'medball'];
  const fams = Object.entries(w.learned.byFamily).sort((a, b) => b[1].n - a[1].n);
  const pct = (f: number) => `${Math.round(f * 100)}%`;
  return (
    <details className="card">
      <summary><b>Weights</b> <span className="small">(learned from results)</span></summary>
      <p className="small">Each person's version of a workout uses the weights they actually used lately: the middle of their last 6 months of conditioning results, as a share of the standard Rx for their sex (heavy days and max lifts don't count; at least 3 results). Each new result moves it. A movement with its own results uses those; otherwise its implement. The coach's setting on Account wins.</p>
      <table className="equip small"><thead><tr><th>Implement</th><th>Used</th><th>Basis</th></tr></thead><tbody>
        {kinds.map((k) => {
          const c = w.coach?.[k], l = w.learned.byKind[k];
          return <tr key={k}><td>{KIND_LABEL[k]}</td><td>{c !== undefined ? <b>{pct(c)}</b> : l ? pct(l.factor) : '100%'}</td>
            <td>{c !== undefined ? `set by the coach${l ? ` (results say ${pct(l.factor)})` : ''}` : l ? `${l.n} results, ${l.from} to ${l.to}` : 'standard Rx (fewer than 3 results)'}</td></tr>;
        })}
      </tbody></table>
      {fams.length ? (
        <>
          <p className="small"><b>By movement</b> (used when the coach hasn't set the implement):</p>
          <ul className="small">{fams.map(([f, l]) => <li key={f}>{l.name}: {pct(l.factor)} of Rx ({l.n} results, last {l.to})</li>)}</ul>
        </>
      ) : null}
    </details>
  );
}

type SkillRow = { key: string; name: string; by: 'training' | 'practice' | 'both'; rated: boolean; evidence?: string;
  lines: { line?: string; test?: string; why?: string; last?: { date: string; text: string }; due: boolean; dueOn?: string }[];
  reading?: { recent: number; best: number; pct: number; band: [number, number] }; rating?: { rating: number; date: string; note?: string } };
const BY: Record<string, string> = { training: 'by training', practice: 'by practice', both: 'training and practice' };
const shortName = (n: string) => n.replace(' : 1 Rep Max', ' 1RM').replace(' : 5 Rep Max', ' 5RM').replace(' : Max Set', ', max set').replace(' : Max Distance', ', max distance');

/** The ten general physical skills: each person's tests (by location and ability), what results say, the coach's ratings. */
function SkillsSection({ rows, athleteId }: { rows: SkillRow[]; athleteId: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const act = usePeopleAction();
  const [msg, setMsg] = useState<string | null>(null);
  const coach = !!me?.user.isCoach || (isCoaching(me) && athleteId !== me?.user.id);
  const due = rows.flatMap((r) => r.lines).filter((l) => l.test && l.due).length;
  const rate = (skill: string, rating: number, note: string) => act.mutate({ action: 'rateSkill', data: { athleteId, skill, rating: String(rating), note, date: localToday() } }, {
    onSuccess: () => { setMsg('Saved.'); qc.invalidateQueries({ queryKey: getGetAthletePictureQueryKey({ athleteId }) }); },
    onError: (e) => setMsg((e as { data?: { error?: string } }).data?.error ?? 'Could not save.'),
  });
  return (
    <details className="card">
      <summary><b>Ten skills</b> <span className="small">({due ? `${due} test${due > 1 ? 's' : ''} due` : 'nothing due'})</span></summary>
      <p className="small">The ten general physical skills (L1). Each has tests in the coach's order of preference; this person gets the first one their location and what they can already do allow, re-tested every 3 months. Endurance, stamina and speed also show what the results say: the best power in a duration band over the last 12 months, as a share of the person's best ever (an estimate; the bands are the app's choice). Practice skills (and flexibility) are the coach's rating, 1–5: type the test or a note, then press the rating.</p>
      {rows.map((r) => (
        <div key={r.key} className="skill">
          <b>{r.name}</b> <span className="small">({BY[r.by]})</span>
          {r.lines.map((l, i) => (
            <div key={i} className="small">{l.line ? `${l.line}: ` : 'Test: '}
              {l.test ? <>{shortName(l.test)} · {l.last ? `${l.last.text} (${l.last.date})` : 'not done yet'} · {l.due ? <b>due</b> : `next ${l.dueOn}`}</> : 'no test possible here'}
              {l.why ? <span className="why"> ({l.why})</span> : null}</div>
          ))}
          {r.reading ? <div className="small">Results ({r.reading.band[0]}–{r.reading.band[1]} min): {r.reading.pct}% of best ever ({r.reading.recent} vs {r.reading.best} ft-lb/s)</div> : null}
          {r.evidence ? <div className="small">{r.evidence}</div> : null}
          {r.rated ? (
            <div className="small">Coach's rating: {r.rating ? <b>{r.rating.rating} / 5</b> : 'not rated'}{r.rating ? ` (${r.rating.date}${r.rating.note ? `; ${r.rating.note}` : ''})` : ''}
              {coach ? <RateSkill skill={r.key} current={r.rating?.rating} note={r.rating?.note ?? ''} onSave={rate} pending={act.isPending} /> : null}</div>
          ) : null}
        </div>
      ))}
      {msg ? <p className="small" role="status">{msg}</p> : null}
    </details>
  );
}

function RateSkill({ skill, current, note, onSave, pending }: { skill: string; current?: number; note: string; onSave: (skill: string, rating: number, note: string) => void; pending: boolean }) {
  const [n, setN] = useState(note);
  return (
    <span className="rate"> {[1, 2, 3, 4, 5].map((x) => (
      <button key={x} type="button" className={`btn sm${current === x ? ' primary' : ''}`} disabled={pending} onClick={() => onSave(skill, x, n)} aria-label={`Rate ${x} of 5`}>{x}</button>))}
      <input type="text" value={n} onChange={(e) => setN(e.target.value)} placeholder="test or note (optional)" maxLength={300} aria-label="Note" />
      {current ? <button type="button" className="btn ghost sm" disabled={pending} onClick={() => onSave(skill, 0, '')}>Clear</button> : null}
    </span>
  );
}
