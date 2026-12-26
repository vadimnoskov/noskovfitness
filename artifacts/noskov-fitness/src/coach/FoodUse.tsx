/** How the journals of 1:1 clients are used and what they cost (decision 0055): counts, never what someone wrote. On the Food page, and for one client in their journal. */
import { useState } from 'react';
import type { CoachCompanion, CompanionClient, CompanionCost } from '@workspace/api-client-react';
import { shortDay } from './format';

export const usd = (n: number) => (n > 0 && n < 0.005 ? 'under 1¢' : `$${n.toFixed(2)}`);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');

/** One measure per day. Hover or focus a bar for its day; the same numbers are in the table underneath. */
function Bars({ title, days, show }: { title: string; days: { date: string; value: number }[]; show: (n: number) => string }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.value), 0), sum = days.reduce((s, d) => s + d.value, 0), day = at === null ? null : days[at];
  return (
    <div className="card">
      <div className="row sp"><h2>{title}</h2><span className="note" aria-live="polite">{day ? `${shortDay(day.date)}: ${show(day.value)}` : `${show(sum)} in ${days.length} days`}</span></div>
      <div className="fj-plot">
        <span className="note">{max ? show(max) : ''}</span>
        <div className="fj-bars" onMouseLeave={() => setAt(null)}>
          {days.map((d, i) => <button key={d.date} type="button" tabIndex={-1} aria-label={`${shortDay(d.date)}: ${show(d.value)}`} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}><i style={{ height: max ? `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%` : 0 }} /></button>)}
        </div>
        <div className="row sp note"><span>{shortDay(days[0]!.date)}</span><span>{shortDay(days.at(-1)!.date)}</span></div>
      </div>
      <details><summary className="note">Show as a table</summary><div className="scroll" style={{ maxHeight: 220 }}><table className="t"><tbody>{[...days].reverse().map((d) => <tr key={d.date}><td>{shortDay(d.date)}</td><td>{show(d.value)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}

const Costs = ({ rows }: { rows: CompanionCost[] }) => (
  <table className="t"><thead><tr><th>For</th><th>Requests</th><th>Cost</th><th>Each</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.key}><td>{r.key}</td><td>{r.runs}</td><td>{usd(r.costUsd)}</td><td>{((r.costUsd / r.runs) * 100).toFixed(1)}¢</td></tr>)}</tbody></table>
);

/** For the last d.days days. */
export function CoachingUse({ d, onDays }: { d: CoachCompanion; onDays: (n: number) => void }) {
  const sum = (f: (c: CompanionClient) => number) => d.clients.reduce((s, c) => s + f(c), 0), logged = sum((c) => c.usage.daysLogged), possible = sum((c) => c.usage.possibleDays);
  return (
    <>
      <div className="row sp"><h2>How 1:1 clients use it</h2><div className="tabs" role="group" aria-label="Period">{[7, 30, 90].map((n) => <button key={n} type="button" aria-pressed={d.days === n} onClick={() => onDays(n)}>{n} days</button>)}</div></div>
      <div className="sub">An entry on {pct(logged, possible)} of days ({logged} of {possible}). {usd(sum((c) => c.usage.costUsd))} for AI in {d.days} days.</div>
      <div className="grid">
        <Bars title="Entries a day" days={d.daily.map((x) => ({ date: x.date, value: x.entries }))} show={(n) => `${n} ${n === 1 ? 'entry' : 'entries'}`} />
        <Bars title="AI cost a day" days={d.daily.map((x) => ({ date: x.date, value: x.costUsd }))} show={usd} />
      </div>
      <div className="grid">
        <div className="card"><h2>In numbers</h2><Usage u={d.clients.map((c) => c.usage)} /></div>
        <div className="card scroll"><h2>What the money goes to</h2>{d.costBy.length ? <><Costs rows={d.costBy} /><Costs rows={d.costByModel} /></> : <div className="note">Nothing spent in this period.</div>}
          <div className="note">Counted from the tokens of each request at Anthropic's list prices. Not in it: Stripe, email, hosting, and your time.</div></div>
      </div>
    </>
  );
}

/** Counts of how the journal is used, for everyone together or for one client. */
export function Usage({ u }: { u: CompanionClient['usage'][] }) {
  const s = (k: keyof CompanionClient['usage']) => u.reduce((n, x) => n + ((x[k] as number | null) ?? 0), 0);
  const src = (k: 'own' | 'label' | 'usda' | 'guess') => u.reduce((n, x) => n + x.sources[k], 0), foods = src('own') + src('label') + src('usda') + src('guess');
  const range = (k: 'medianSeconds' | 'medianAiSeconds' | 'spreadPercent', unit: string) => { const v = u.map((x) => x[k]).filter((x): x is number => x !== null); return v.length ? (Math.min(...v) === Math.max(...v) ? `${Math.round(v[0]!)}${unit}` : `${Math.round(Math.min(...v))}–${Math.round(Math.max(...v))}${unit}`) : '–'; };
  const rows: [string, string][] = [
    ['Entries', `${s('texts')} written or spoken, ${s('photos')} photos, ${s('usuals')} one tap`],
    ['Time to write one (typical)', range('medianSeconds', ' s')], ['Wait for the reply (typical)', range('medianAiSeconds', ' s')],
    ['Evening wrap-ups', `${s('wraps')}, ${s('completeDays')} days called complete`], ['Weigh-ins', String(s('weighIns'))], ['Times opened', String(s('opens'))],
    ['Questions answered', `${s('answered')} of ${s('questions')}`], ['Entries corrected', String(s('corrections'))], ['Replies rated', `${s('helpful')} helpful, ${s('notHelpful')} not`],
    ['Evening emails', `${s('emails')} sent, ${s('emailsAnswered')} led to an entry that evening`], ['Things to try', `${s('triesSent')} sent, ${s('triesAccepted')} accepted, ${s('triesHelped')} helped`],
    ['Where food values come from', foods ? `${pct(src('usda'), foods)} USDA, ${pct(src('label') + src('own'), foods)} labels, ${pct(src('guess'), foods)} Claude's guess` : '–'],
    ['Calorie estimates, give or take', range('spreadPercent', '%')], ['Requests that failed', `${s('failedRuns')} of ${s('runs')}`], ['Coach opened the journal', String(s('coachReads'))], ['Photos stored', `${s('photoMb').toFixed(1)} MB`],
  ];
  return <table className="t"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td><b style={{ fontWeight: 600 }}>{v}</b></td></tr>)}</tbody></table>;
}
