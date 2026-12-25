/** One client's food journal, for their designated coach (decision 0055). */
import { useState } from 'react';
import { Link } from 'wouter';
import { getGetCoachJournalQueryKey, useCoachJournalAction, useGetCoachJournal, type CoachJournal, type CoachJournalActionInput, type CoachJournalEntry, type CoachJournalReading } from '@workspace/api-client-react';
import { niceDate, shortDay, since } from './format';
import { CompanionCard, errText, useRefreshJournal } from './CompanionCard';
import { Usage, usd } from './Journals';
import { Misuse, TesterCard, TesterWeeks } from './FoodMembers';
import { BalanceView } from './BalanceView';

type Act = (i: Omit<CoachJournalActionInput, 'athleteId'>, done?: () => void) => void;
const r = (x: { low: number; high: number }) => (x.low === x.high ? `${x.low}` : `${x.low}–${x.high}`);
const SOURCE = { own: 'their usual', label: 'label', usda: 'USDA', guess: 'guess' } as const;
const LEVEL = ['', 'low', 'medium', 'high'];
const TABS = [['journal', 'Journal'], ['weeks', 'Your week'], ['call', 'Call sheet'], ['weight', 'Balance and weight'], ['use', 'Use and log'], ['settings', 'Settings']] as const;

export function ClientJournal({ athleteId }: { athleteId: string }) {
  const [days, setDays] = useState(14);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('journal');
  const params = { athleteId, days };
  const q = useGetCoachJournal(params, { query: { queryKey: getGetCoachJournalQueryKey(params), refetchInterval: (x) => ((x.state.data as CoachJournal | undefined)?.preparing || (x.state.data as CoachJournal | undefined)?.test?.writing === 'now' ? 4000 : 60000), retry: false } });
  const d = q.data as CoachJournal | undefined;
  const run = useCoachJournalAction(), refresh = useRefreshJournal();
  const act: Act = (i, done) => run.mutate({ data: { athleteId, ...i } }, { onSuccess: () => { done?.(); refresh(); } });
  if (!d) return <div className="x" style={{ display: 'contents' }}><Link href="/journals">‹ Food journal</Link><p className="sub">{q.isError ? errText(q.error, "Couldn't load. Try again in a moment.") : 'Loading…'}</p></div>;
  const name = d.client.name.split(' ')[0]!, open = d.alerts.filter((a) => !a.handledAt && !a.misuse), flags = d.alerts.filter((a) => !a.handledAt && a.misuse);
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div>{d.test ? <Link href="/food-members">‹ Food members</Link> : <Link href="/journals">‹ Food journal</Link>}</div>
      <div className="row sp"><h1>{d.client.name}</h1><Link className="b g sm" href={`/messages?athlete=${athleteId}`}>Messages</Link></div>
      <div className="sub">{d.settings.goal ? `${d.settings.goal}. ` : ''}{d.health.length ? `Know this: ${d.health.join('; ')}. ` : ''}{d.test ? `${d.test.readers.map((x) => x.name.split(' ')[0]).join(' and ')} read this journal.` : 'Only you can read this journal.'} All food values are estimates.</div>
      {run.isError ? <div className="warnbox" role="alert">{errText(run.error, 'That did not work. Try again.')}</div> : null}
      {open.map((a) => <Alert key={a.id} a={a} name={name} test={d.test} act={act} busy={run.isPending} />)}
      {flags.length ? <Misuse athleteId={athleteId} name={name} items={flags.map((a) => ({ id: a.id, label: a.label, text: a.detail, createdAt: a.createdAt }))} warnings={d.warnings} draft={d.draft} /> : null}
      {d.assistantOff ? (
        <div className="warnbox row sp"><span><b>The assistant is switched off for {name}.</b> {name} can write and everything is saved, but Claude reads nothing. What was written meanwhile stays unread.</span>
          <button className="b sm" type="button" disabled={run.isPending} onClick={() => act({ action: 'resume' })}>Switch it on again</button></div>
      ) : d.hold ? (
        <div className="warnbox row sp"><span><b>The {d.test ? 'assistant' : 'Companion'} is quiet with {name}{d.holdLabel ? ` (${d.holdLabel.toLowerCase()})` : ''}.</b> {name} can write and you can answer; no automatic replies, numbers or evening emails.</span>
          <button className="b sm" type="button" disabled={run.isPending || open.length > 0} title={open.length ? 'Close the alerts first' : undefined} onClick={() => act({ action: 'resume' })}>Start the Companion again</button></div>
      ) : null}
      <div className="tabs" role="group" aria-label="Show">{TABS.filter(([k]) => k !== 'weeks' || d.test).map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'journal' ? (
        <>
          <Send name={name} act={act} busy={run.isPending} />
          {d.notes.length ? (
            <div className="card"><h2>What you sent</h2>{d.notes.map((n) => (
              <div className="item" key={n.id}><div>{n.body}</div><div className="row sp"><span className="note">{n.kind === 'try' ? 'To try' : n.kind === 'agreed' ? 'Agreed' : 'Message'} · {since(n.createdAt)} · {n.outcome ? { helped: 'It helped', same: 'No change', not_tried: "Didn't try" }[n.outcome] ?? n.outcome : n.reply === 'yes' ? (n.kind === 'try' ? 'Will try it' : 'Seen') : n.reply === 'no' ? 'Not for them' : 'No answer yet'}</span><button className="b g sm" type="button" onClick={() => act({ action: 'closeNote', id: n.id })}>Take it down</button></div></div>
            ))}</div>
          ) : null}
          {d.days.map((day) => (
            <div className="card" key={day.date}>
              <div className="row sp"><h2>{niceDate(day.date)}</h2>{day.complete ? <span className="pill p-te">Whole day written</span> : <span className="note">may not be everything</span>}</div>
              {day.totals ? <div>About <b>{r(day.totals.kcal)} calories</b>, {r(day.totals.protein)} g protein, {r(day.totals.fiber)} g fiber, {r(day.totals.carbs)} g carbs, {r(day.totals.fat)} g fat <span className="note">(from what was written)</span></div> : null}
              {day.entries.map((e) => <Entry key={e.id} e={e} act={act} busy={run.isPending} />)}
            </div>
          ))}
          {!d.days.length ? <div className="card"><div className="note">Nothing written in the last {days} days.</div></div> : null}
          {days < 90 ? <div><button className="b g sm" type="button" onClick={() => setDays(days < 30 ? 30 : 90)}>Show {days < 30 ? 30 : 90} days</button></div> : null}
        </>
      ) : tab === 'weeks' && d.test ? <TesterWeeks d={d} /> : tab === 'call' ? <Sheets d={d} name={name} act={act} busy={run.isPending} />
        : tab === 'weight' ? <><BalanceView d={d} name={name} onSettings={() => setTab('settings')} /><Weights d={d} /></>
          : tab === 'use' ? (
            <div className="grid">
              <div className="card"><h2>Use, last 30 days</h2><Usage u={[d.usage]} /><div className="note">AI cost: {usd(d.usage.costUsd)}{d.usage.monthCostUsd !== null ? `, about ${usd(d.usage.monthCostUsd)} a month at this pace` : ''}.</div></div>
              <div className="card"><h2>Log</h2><div style={{ maxHeight: 640, overflowY: 'auto' }}><table className="t"><tbody>{d.log.map((l, i) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{new Date(l.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td>{l.actor === 'client' ? name : l.actor === 'coach' ? 'Coach' : l.actor === 'companion' ? 'Companion' : 'App'}</td><td>{l.text}</td></tr>)}</tbody></table></div></div>
            </div>
          ) : d.test ? <TesterCard d={d} /> : <CompanionCard athleteId={athleteId} name={name} inJournal />}
    </div>
  );
}

function Alert({ a, name, test, act, busy }: { a: CoachJournal['alerts'][number]; name: string; test: CoachJournal['test']; act: Act; busy: boolean }) {
  const [note, setNote] = useState('');
  return (
    <div className="card" role="alert" style={{ outline: a.level === 'watch' ? undefined : '2px solid var(--or)' }}>
      <div className="row sp"><h2>{a.level === 'urgent' ? 'Urgent: ' : ''}{a.label}</h2><span className="note">{since(a.createdAt)}{a.emailed ? test ? ' · emailed' : ' · emailed to you' : ''}</span></div>
      {a.detail ? <div>{a.detail}</div> : null}
      <div className="note">{a.level === 'urgent' ? `Call ${name} now. The app already showed ${name} who to call; ${test && test.readers.length > 1 ? `${test.readers.map((x) => x.name.split(' ')[0]).join(' and ')} both got this.` : 'nobody else has been told.'}` : `Talk with ${name}, in person or by phone if you can. You are not expected to treat this: it is fine to point to a doctor.`}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); act(test ? { action: 'talked', text: note } : { action: 'closeAlert', id: a.id, text: note }); }}>
        <input className="in" style={{ flex: 1, minWidth: 220 }} required={!test} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you did, for example: called, sees the doctor Tuesday" aria-label="What you did" />
        <button className="b sm" type="submit" disabled={busy || (!test && !note.trim())}>{test ? 'We talked' : 'I took care of it'}</button>
      </form>
    </div>
  );
}

function Send({ name, act, busy }: { name: string; act: Act; busy: boolean }) {
  const [kind, setKind] = useState<'try' | 'agreed' | 'message'>('try'), [text, setText] = useState('');
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); act({ action: 'send', kind, text }, () => setText('')); }}>
      <div className="row sp"><h2>Send to {name}'s journal</h2><div className="tabs" role="group" aria-label="Kind">{([['try', 'Something to try'], ['agreed', 'What we agreed'], ['message', 'A message']] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div></div>
      <textarea className="in" rows={2} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} aria-label="Text" placeholder={kind === 'try' ? 'One small thing for a week' : kind === 'agreed' ? 'What you two decided on the call' : 'Anything you want to say'} />
      <div className="row sp"><span className="note">{kind === 'try' ? `${name} says yes or no, and after a few days how it went.` : kind === 'agreed' ? 'The Companion keeps this in mind too.' : 'Shows at the top of the journal.'}</span><button className="b t sm" type="submit" disabled={busy || !text.trim()}>Send</button></div>
    </form>
  );
}

function Reading({ x }: { x: CoachJournalReading }) {
  return (
    <>
      {x.foods.length ? <table className="t"><tbody>{x.foods.map((f, i) => <tr key={i}><td>{f.name}{f.amount ? <span className="note"> · {f.amount}</span> : null}</td><td>{r(f.grams)} g</td><td>{r(f.kcal)} cal</td><td>{r(f.protein)} g protein</td><td><span className={`pill ${f.source === 'guess' ? '' : 'p-te'}`}>{SOURCE[f.source]}</span></td></tr>)}</tbody></table> : null}
      {x.reply ? <div><span className="note">Reply: </span>{x.reply}</div> : null}
      {x.question ? <div><span className="note">Asked: </span>{x.question}</div> : null}
      {x.noteForCoach ? <div className="okbox"><b>For you:</b> {x.noteForCoach}</div> : null}
    </>
  );
}
const costLine = (x: CoachJournalReading) => [x.model, x.costUsd === null ? null : `${(x.costUsd * 100).toFixed(1)}¢`, x.seconds === null ? null : `${x.seconds} s`].filter(Boolean).join(' · ');

function Entry({ e, act, busy }: { e: CoachJournalEntry; act: Act; busy: boolean }) {
  const [note, setNote] = useState<string | null>(null);
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return (
    <div className="item">
      <div className="row sp"><b>{e.kind === 'wrap' ? 'Evening wrap-up' : e.reading.title ?? (e.photos && !e.body ? 'Photo' : 'Entry')}</b>
        <span className="note">{new Date(e.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}{e.rating === 1 ? ' · 👍 helpful' : e.rating === -1 ? ' · 👎 not helpful' : ''}</span></div>
      {e.safety ? <div><span className="pill p-or">{e.safety}: fixed message shown</span></div> : null}
      {e.wrap ? <div>{([['Hunger', e.wrap.hunger], ['Energy', e.wrap.energy], ['Stress', e.wrap.stress]] as const).filter(([, v]) => v).map(([l, v]) => `${l} ${LEVEL[v!]}`).join(', ')}</div> : null}
      {e.photos ? <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>{Array.from({ length: e.photos }, (_, n) => {
        const src = `${base}/api/fitness/coach-journal/photo?id=${e.id}&n=${n}`, one = e.photos === 1;
        return <a key={n} href={src} target="_blank" rel="noreferrer"><img src={src} alt={one ? 'Photo of the food' : `Photo ${n + 1} of ${e.photos}`} loading="lazy" style={{ display: 'block', ...(one ? { maxWidth: 320, maxHeight: 240 } : { width: 160, height: 130 }), borderRadius: 12, objectFit: 'cover' }} /></a>;
      })}</div> : null}
      {e.body ? <div style={{ whiteSpace: 'pre-wrap' }}>{e.body}</div> : null}
      <Reading x={e.reading} />
      {e.answer ? <div><span className="note">Answered: </span>{e.answer}</div> : null}
      {e.coachNote ? <div style={{ borderLeft: '3px solid var(--or)', paddingLeft: 10 }}><span className="note">You: </span>{e.coachNote}</div> : null}
      {e.compare ? <div className="fj-cmp"><b>The other model on the same entry</b><Reading x={e.compare} /><span className="note">{costLine(e.compare)}</span></div> : null}
      {note === null ? (
        <div className="row">
          <button className="b g sm" type="button" onClick={() => setNote(e.coachNote ?? '')}>{e.coachNote ? 'Change your note' : 'Write a note on this'}</button>
          {e.status === 'failed' ? <button className="b g sm" type="button" disabled={busy} onClick={() => act({ action: 'readAgain', id: e.id })}>Read it again</button> : null}
          {e.kind === 'entry' && e.reading.model && !e.compare ? <button className="b g sm" type="button" disabled={busy} onClick={() => act({ action: 'compare', id: e.id })}>Compare models</button> : null}
          <span className="note">{costLine(e.reading)}{e.status === 'pending' ? 'being read' : e.status === 'failed' ? ' could not be read' : ''}</span>
        </div>
      ) : (
        <form className="row" onSubmit={(ev) => { ev.preventDefault(); act({ action: 'comment', id: e.id, text: note }, () => setNote(null)); }}>
          <input className="in" style={{ flex: 1, minWidth: 220 }} autoFocus maxLength={600} value={note} onChange={(ev) => setNote(ev.target.value)} aria-label="Your note on this entry" placeholder="The client sees this under the entry" />
          <button className="b t sm" type="submit" disabled={busy}>Save</button><button className="b g sm" type="button" onClick={() => setNote(null)}>Cancel</button>
        </form>
      )}
    </div>
  );
}

function Sheets({ d, name, act, busy }: { d: CoachJournal; name: string; act: Act; busy: boolean }) {
  const [days, setDays] = useState(7);
  const s = d.sheets[0];
  return (
    <>
      <div className="card">
        <h2>Before you talk with {name}</h2>
        <div className="note">Claude reads the last days and prepares what went well, patterns with their evidence, and ideas to try. Nothing goes to {name} until you send it.</div>
        <div className="row"><select className="in" style={{ width: 150 }} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">{[7, 14, 30].map((n) => <option key={n} value={n}>Last {n} days</option>)}</select>
          <button className="b sm" type="button" disabled={busy || d.preparing} onClick={() => act({ action: 'sheet', days })}>{d.preparing ? 'Preparing, about a minute…' : 'Prepare the call sheet'}</button></div>
        {d.sheetProblem ? <div className="warnbox">{d.sheetProblem}</div> : null}
      </div>
      {s ? (
        <div className="card">
          <div className="row sp"><h2>{shortDay(s.fromDay)} to {shortDay(s.toDay)}</h2><span className="note">{s.model} · {since(s.createdAt)}</span></div>
          <div>{s.summary}</div>
          {s.watch.length ? <div className="warnbox"><b>Watch</b><ul className="fj-ul">{s.watch.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
          {s.goingWell.length ? <div><b>Going well</b><ul className="fj-ul">{s.goingWell.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
          {s.patterns.length ? <div><b>Patterns</b><ul className="fj-ul">{s.patterns.map((x) => <li key={x.what}>{x.what} <span className="note">({x.evidence}; {x.sure})</span></li>)}</ul></div> : null}
          {s.questions.length ? <div><b>Good questions to ask</b><ul className="fj-ul">{s.questions.map((x) => <li key={x}>{x}</li>)}</ul></div> : null}
          {s.tries.length ? <div><b>Ideas to try, if you agree</b>{s.tries.map((x) => <Idea key={x.text} x={x} act={act} busy={busy} />)}</div> : null}
        </div>
      ) : null}
      {d.sheets.length > 1 ? <div className="card"><h2>Earlier</h2>{d.sheets.slice(1).map((x) => <details key={x.id}><summary>{shortDay(x.fromDay)} to {shortDay(x.toDay)}</summary><p>{x.summary}</p></details>)}</div> : null}
    </>
  );
}
function Idea({ x, act, busy }: { x: { text: string; why: string }; act: Act; busy: boolean }) {
  const [text, setText] = useState(x.text), [sent, setSent] = useState(false);
  return <div className="item" style={{ marginTop: 8 }}><textarea className="in" rows={2} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} aria-label="Idea, change it as you like" /><div className="row sp"><span className="note">{x.why}</span><button className="b t sm" type="button" disabled={busy || sent || !text.trim()} onClick={() => act({ action: 'send', kind: 'try', text, fromAi: true }, () => setSent(true))}>{sent ? 'Sent' : 'Send it'}</button></div></div>;
}

/** Each weigh-in as a dot, the goal as a dashed line. The trend is said in words, because one morning means little. */
function Weights({ d }: { d: CoachJournal }) {
  const [at, setAt] = useState<number | null>(null);
  const w = d.weights, goal = d.settings.goalWeight, unit = d.client.units;
  if (!w.length) return <div className="card"><h2>Weight</h2><div className="note">No weigh-ins yet.{d.settings.weight ? '' : ' Weight is switched off for this client.'}</div></div>;
  const all = [...w.map((x) => x.value), ...(goal ? [goal] : [])], lo = Math.min(...all) - 1, hi = Math.max(...all) + 1, t = (x: string) => Date.parse(`${x}T12:00:00`), t0 = t(w[0]!.date), t1 = t(w.at(-1)!.date);
  const W = 640, H = 200, x = (s: string) => (t1 === t0 ? W / 2 : 16 + ((t(s) - t0) / (t1 - t0)) * (W - 32)), y = (v: number) => 12 + ((hi - v) / (hi - lo)) * (H - 24);
  const p = at === null ? null : w[at]!, tr = d.trend;
  return (
    <div className="card">
      <div className="row sp"><h2>Weight, {unit}</h2><span className="note" aria-live="polite">{p ? `${shortDay(p.date)}: ${p.value} ${unit}` : `Last: ${w.at(-1)!.value} ${unit}, ${shortDay(w.at(-1)!.date)}`}</span></div>
      <div>{tr ? <><b>{Math.abs(tr.perWeek) < 0.2 ? 'Steady' : `${tr.perWeek > 0 ? 'Up' : 'Down'} about ${Math.abs(tr.perWeek)} ${unit} a week`}</b> over the last {tr.days} days{goal ? `, ${Math.abs(Math.round((tr.latest - goal) * 10) / 10)} ${unit} from the goal of ${goal}` : ''}.</> : <span className="note">The trend shows after at least 4 weigh-ins over 10 days.</span>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Weigh-ins from ${shortDay(w[0]!.date)} to ${shortDay(w.at(-1)!.date)}`} style={{ width: '100%', maxWidth: 760 }} onMouseLeave={() => setAt(null)}>
        <line x1="0" x2={W} y1={H - 1} y2={H - 1} stroke="var(--line)" />
        {goal ? <><line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--mute)" strokeDasharray="5 5" /><text x="4" y={y(goal) - 5} fontSize="12" fill="var(--mute)">Goal {goal}</text></> : null}
        <polyline points={w.map((v) => `${x(v.date)},${y(v.value)}`).join(' ')} fill="none" stroke="var(--bar)" strokeWidth="2" strokeLinejoin="round" />
        {w.map((v, i) => <g key={v.date} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)}><circle cx={x(v.date)} cy={y(v.value)} r="14" fill="transparent" /><circle cx={x(v.date)} cy={y(v.value)} r={at === i ? 6 : 4} fill="var(--bar)" stroke="var(--card)" strokeWidth="2" /></g>)}
      </svg>
      <details><summary className="note">Show as a table</summary><table className="t"><tbody>{[...w].reverse().map((v) => <tr key={v.date}><td>{shortDay(v.date)}</td><td>{v.value} {unit}</td></tr>)}</tbody></table></details>
    </div>
  );
}
