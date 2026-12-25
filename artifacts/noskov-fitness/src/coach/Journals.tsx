/**
 * Food journal (decision 0055). Without a client: the Beta dashboard, how it is used and what it costs. With one
 * (?a=): their journal with every estimate, alerts, what you send them, the call sheet and the full log. Only the
 * designated coach can open a journal; the dashboard has counts and costs, never what someone wrote.
 */
import { useState } from 'react';
import { Link, useSearch } from 'wouter';
import { useSetCompanionModel, type CoachCompanion, type CompanionClient, type CompanionCost } from '@workspace/api-client-react';
import { shortDay, since } from './format';
import { STATE, errText, useCompanion, useRefreshJournal } from './CompanionCard';
import { ClientJournal } from './JournalClient';

export const usd = (n: number) => (n > 0 && n < 0.005 ? 'under 1¢' : `$${n.toFixed(2)}`);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');

export default function Journals() {
  const a = new URLSearchParams(useSearch()).get('a');
  return a ? <ClientJournal key={a} athleteId={a} /> : <Dashboard />;
}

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

function Dashboard() {
  const [days, setDays] = useState(30);
  const { d, isError } = useCompanion(days);
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp"><h1>Food journal</h1><div className="tabs" role="group" aria-label="Period">{[7, 30, 90].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}</div></div>
      <div className="sub">Beta: who uses it, how, and what it costs. Turn it on for someone in <Link href="/members">Members</Link>.</div>
      {!d ? <p className="sub">{isError ? "Couldn't load. Try again in a moment." : 'Loading…'}</p> : <Loaded d={d} />}
    </div>
  );
}

function Loaded({ d }: { d: CoachCompanion }) {
  const on = d.clients.filter((c) => c.state === 'on'), sum = (f: (c: CompanionClient) => number) => d.clients.reduce((s, c) => s + f(c), 0);
  const cost = sum((c) => c.usage.costUsd), pace = on.map((c) => c.usage.monthCostUsd).filter((n): n is number => n !== null);
  const logged = sum((c) => c.usage.daysLogged), possible = sum((c) => c.usage.possibleDays);
  return (
    <>
      {d.clients.filter((c) => c.alerts).map((c) => (
        <div className="warnbox row sp" key={c.id} role="alert"><b>{c.name} needs you: {c.alerts} open alert{c.alerts === 1 ? '' : 's'}</b><Link className="b sm" href={`/journals?a=${c.id}`}>Open</Link></div>
      ))}
      <div className="kpi">
        <div><b>{on.length}</b><span className="sub">using it now</span></div>
        <div><b>{pct(logged, possible)}</b><span className="sub">of days with an entry ({logged} of {possible})</span></div>
        <div><b>{usd(cost)}</b><span className="sub">for AI in {d.days} days</span></div>
        <div><b>{pace.length ? usd(pace.reduce((s, n) => s + n, 0) / pace.length) : '–'}</b><span className="sub">{pace.length ? 'AI per client a month, at this pace' : 'per client a month, after 3 days of use'}</span></div>
      </div>
      <div className="card scroll">
        <h2>Clients</h2>
        {d.clients.length ? (
          <table className="t">
            <thead><tr><th>Name</th><th>Coach</th><th>Status</th><th>Days with entries</th><th>Entries</th><th>Last entry</th><th>Helpful</th><th>AI cost</th><th>A month</th><th /></tr></thead>
            <tbody>{d.clients.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b>{c.settings.workouts ? null : <div className="note">workouts off</div>}</td><td>{c.coachName ?? '–'}</td>
                <td><span className={`pill ${c.state === 'on' ? 'p-te' : c.state === 'waiting' ? 'p-or' : ''}`}>{STATE[c.state]}</span></td>
                <td>{c.usage.daysLogged} of {c.usage.possibleDays}</td><td>{c.usage.entries}</td><td>{c.usage.lastEntry ? since(c.usage.lastEntry) : '–'}</td>
                <td>{c.usage.helpful + c.usage.notHelpful ? `${c.usage.helpful} of ${c.usage.helpful + c.usage.notHelpful}` : '–'}</td>
                <td>{usd(c.usage.costUsd)}</td><td>{c.usage.monthCostUsd === null ? '–' : usd(c.usage.monthCostUsd)}</td>
                <td>{c.mine ? <Link className="b g sm" href={`/journals?a=${c.id}`}>Open</Link> : <span className="note">{c.state === 'start' ? 'opens after their OK' : c.state === 'off' ? '' : `only ${c.coachName?.split(' ')[0] ?? 'their coach'} can read`}</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <div className="note">No one yet. Open a client in Members, choose their coach and switch the Food journal on.</div>}
      </div>
      <div className="grid">
        <Bars title="Entries a day" days={d.daily.map((x) => ({ date: x.date, value: x.entries }))} show={(n) => `${n} ${n === 1 ? 'entry' : 'entries'}`} />
        <Bars title="AI cost a day" days={d.daily.map((x) => ({ date: x.date, value: x.costUsd }))} show={usd} />
      </div>
      <div className="grid">
        <div className="card"><h2>How they use it</h2><Usage u={d.clients.map((c) => c.usage)} /></div>
        <div className="card scroll"><h2>What the money goes to</h2>{d.costBy.length ? <><Costs rows={d.costBy} /><Costs rows={d.costByModel} /></> : <div className="note">Nothing spent in this period.</div>}
          <div className="note">Counted from the tokens of each request at Anthropic's list prices. Not in it: Stripe, email, hosting, and your time.</div></div>
      </div>
      {d.testers.length ? <div className="note">Members who started Food by themselves are counted on their own page: <Link href="/food-members">Food members</Link>.</div> : null}
      <Ai d={d} />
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

function Ai({ d }: { d: CoachCompanion }) {
  const save = useSetCompanionModel(), refresh = useRefreshJournal(), ai = d.ai;
  const [limit, setLimit] = useState(String(ai.monthLimitUsd));
  const left = ai.monthLimitUsd - ai.monthSpentUsd;
  return (
    <div className="card">
      <h2>Claude and the spending limit</h2>
      {ai.aiOn ? null : <div className="warnbox">Claude is not connected on this server (ANTHROPIC_API_KEY). Entries are saved, but nothing reads them.</div>}
      {ai.foodDataOn ? null : <div className="warnbox">USDA food values are not connected (USDA_API_KEY), so all estimates are Claude's own guess.</div>}
      {ai.emailOn ? null : <div className="warnbox">Email is not set up, so alerts only show in Needs you and there is no evening email.</div>}
      <label className="f">Model for new entries
        <select className="in" value={ai.model} disabled={!d.canSetUp || save.isPending} onChange={(e) => save.mutate({ data: { model: e.target.value } }, { onSuccess: refresh })}>{ai.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
      </label>
      <div className="note">To compare on real entries, open one and press "Compare models". The client never sees the comparison.</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); save.mutate({ data: { monthLimitUsd: Number(limit) } }, { onSuccess: refresh }); }}>
        <label className="f">Most to spend a month, in dollars<input className="in" style={{ width: 130 }} type="number" min={0} max={2000} required value={limit} disabled={!d.canSetUp} onChange={(e) => setLimit(e.target.value)} /></label>
        <button className="b t sm" type="submit" style={{ alignSelf: 'flex-end' }} disabled={!d.canSetUp || save.isPending || Number(limit) === ai.monthLimitUsd}>Save</button>
      </form>
      <div className={left <= 0 ? 'warnbox' : 'note'}>{usd(ai.monthSpentUsd)} spent this month. {left <= 0 ? 'The limit is reached: entries are saved, Claude is resting until next month or a higher limit.' : 'At the limit, entries are still saved and safety messages still work; Claude stops answering.'}</div>
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
    </div>
  );
}
