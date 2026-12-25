/**
 * Food for members without a private coach (decisions 0057 and 0060): who needs a call, messages that don't belong here,
 * how everyone is doing, what they say gets in their way, the limits, and the patterns "Your week" looks for. Both
 * readers see everything.
 */
import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetCoachFoodTestQueryKey, useCoachJournalAction, useGetCoachFoodTest, useSetCoachFoodIdea, useSetCoachFoodPattern, useSetCoachFoodTest, useSetCoachFoodTester, type CoachFoodTest, type CoachFoodTestLimitsInput, type CoachJournal } from '@workspace/api-client-react';
import { niceDate, shortDay, since } from './format';
import { STATE, Switch, errText, useRefreshJournal } from './CompanionCard';

const usd = (n: number) => (n > 0 && n < 0.005 ? 'under 1¢' : `$${n.toFixed(2)}`);
const GRAPH = { gathering: 'Growing', pattern: 'Line started', early: 'Taking shape', ready: 'Clear', fading: 'Fading', resting: 'Resting' } as const;
const GOAL = { lose: 'Lose body fat', stay: 'Stay', gain: 'Gain slowly' } as const;
type Tester = CoachFoodTest['testers'][number];

/** The page comes back from every change, so it is put in place without loading again. */
function usePage() {
  const qc = useQueryClient(), refresh = useRefreshJournal();
  const q = useGetCoachFoodTest({ query: { queryKey: getGetCoachFoodTestQueryKey(), refetchInterval: 60000, retry: false } });
  const done = { onSuccess: (d: unknown) => { if (d && typeof d === 'object' && 'testers' in d) qc.setQueryData(getGetCoachFoodTestQueryKey(), d); else void qc.invalidateQueries({ queryKey: getGetCoachFoodTestQueryKey() }); refresh(); } };
  return { q, d: q.data as CoachFoodTest | undefined, done };
}

const quietDays = (t: Tester) => (t.state === 'on' && t.days > 3 ? Math.floor((Date.now() - (t.lastEntry ? Date.parse(t.lastEntry) : 0)) / 86400000) : 0);
function status(t: Tester): [string, string] {
  if (t.state === 'waiting') return ['Talk with them first', 'p-or'];
  if (t.alerts.length || t.hold) return t.state === 'closed' ? ['Health answer: not in this version', ''] : [t.hold ? 'Paused, please contact' : 'Please contact', 'p-or'];
  const q = quietDays(t);
  if (t.state === 'on') return q >= 3 ? [t.lastEntry ? `Quiet for ${q} days` : 'Nothing written yet', ''] : ['On', 'p-te'];
  return [t.state === 'start' ? 'Has not finished the questions' : STATE[t.state], ''];
}

export default function FoodMembers() {
  const { q, d, done } = usePage();
  return (
    <div className="x" style={{ display: 'contents' }}>
      <h1>Food members</h1>
      <div className="sub">The same food journal, for members without a private coach. They start by themselves from a card on Today; you both see everything they write.</div>
      {!d ? <p className="sub">{q.isError ? errText(q.error, "Couldn't load. Try again in a moment.") : 'Loading…'}</p> : <Loaded d={d} done={done} />}
    </div>
  );
}

type Done = ReturnType<typeof usePage>['done'];
function Loaded({ d, done }: { d: CoachFoodTest; done: Done }) {
  const talk = useCoachJournalAction(), l = d.limits;
  const need = d.testers.filter((t) => t.canRead && (t.alerts.length || t.state === 'waiting'));
  const on = d.testers.filter((t) => t.state === 'on').length;
  return (
    <>
      {!d.aiOn ? <div className="warnbox">Claude is not connected on this server (ANTHROPIC_API_KEY). Entries are saved, but nothing reads them.</div> : null}
      {!l.coachId ? <div className="warnbox">Not open yet. Under Limits, choose who talks with people and who is the backup, then switch on "New people can join".</div>
        : !l.open ? <div className="warnbox">New people can't join: the card on Today is off. You switch it on under Limits.</div> : null}
      {d.coaches.some((c) => (c.id === l.coachId || c.id === l.backupId) && !c.hasEmail) ? <div className="warnbox">{d.coaches.filter((c) => (c.id === l.coachId || c.id === l.backupId) && !c.hasEmail).map((c) => c.name).join(' and ')} has no email in the app, so alerts only show here and in Needs you. Add one in Members.</div> : null}
      {need.map((t) => (
        <div className="warnbox row sp" role="alert" key={t.id}>
          <span><b>{t.alerts.some((a) => a.level === 'urgent') ? `Urgent: contact ${t.name} now.` : `Please contact ${t.name}.`}</b> {t.alerts.map((a) => a.label).join('; ')}{t.alerts[0] ? `, ${since(t.alerts[0].createdAt)}` : ''}. {t.hold ? `The assistant is paused for ${t.name.split(' ')[0]}. "We talked" starts it again.` : '"We talked" closes this.'}</span>
          <span className="row"><Link className="b g sm" href={`/journals?a=${t.id}`}>Open</Link><button className="b sm" type="button" disabled={talk.isPending} onClick={() => talk.mutate({ data: { athleteId: t.id, action: 'talked' } }, done)}>We talked</button></span>
        </div>
      ))}
      {[...new Set(d.flags.map((f) => f.athleteId))].map((id) => { const items = d.flags.filter((f) => f.athleteId === id), f = items[0]!; return <Misuse key={id} athleteId={id} name={f.name.split(' ')[0]!} full={f.name} items={items} warnings={f.warnings} draft={f.draft} />; })}
      {talk.isError ? <div className="warnbox" role="alert">{errText(talk.error, 'That did not work. Try again.')}</div> : null}
      <div className="kpi">
        <div><b>{on}</b><span className="sub">using it now</span></div>
        <div><b>{l.taken} of {l.places}</b><span className="sub">places taken</span></div>
        <div><b>{usd(l.spentUsd)}</b><span className="sub">of ${l.monthLimitUsd} for AI this month</span></div>
        <div><b>{d.answers.length}</b><span className="sub">answers to "What got in your way?"</span></div>
      </div>
      <div className="card scroll">
        <h2>Members</h2>
        {d.testers.length ? (
          <table className="t">
            <thead><tr><th>Name</th><th>Status</th><th>Full days</th><th>Weigh-ins</th><th>Goal</th><th>Graph</th><th>AI cost</th><th>Free until</th><th /></tr></thead>
            <tbody>{d.testers.map((t) => { const [label, tone] = status(t); return (
              <tr key={t.id}>
                <td><b>{t.name}</b></td><td><span className={`pill ${tone}`}>{label}</span></td>
                <td>{t.days ? `${t.fullDays} of ${t.days}` : '–'}</td><td>{t.days ? t.weighIns : '–'}</td><td>{t.goal ? GOAL[t.goal] : '–'}{t.lowWeight ? <div className="note" style={{ color: 'inherit', fontWeight: 700 }}>Low weight, talk with them</div> : null}</td><td>{t.graph ? GRAPH[t.graph] : '–'}</td>
                <td>{t.costUsd ? usd(t.costUsd) : '–'}</td><td>{shortDay(t.until)}{t.ownUntil ? <div className="note">set for them</div> : null}</td>
                <td>{t.canRead ? <Link className="b g sm" href={`/journals?a=${t.id}`}>{t.state === 'waiting' ? 'Answers' : 'Journal'}</Link> : null}</td>
              </tr>
            ); })}</tbody>
          </table>
        ) : <div className="note">Nobody has started yet.</div>}
      </div>
      <div className="card">
        <h2>What people say got in their way</h2>
        <div className="note">Every answer from "Your week", newest first.</div>
        {d.answers.map((a) => <div className="item" key={a.id}><div style={{ whiteSpace: 'pre-wrap' }}>{a.text}</div><div className="note"><Link href={`/journals?a=${a.athleteId}`}>{a.name}</Link> · week of {shortDay(a.week)}</div></div>)}
        {!d.answers.length ? <div className="note">Nothing yet. The first "Your week" comes on the Monday after someone has written on three days.</div> : null}
      </div>
      <Limits key={JSON.stringify(l)} d={d} done={done} />
      <Patterns d={d} done={done} />
    </>
  );
}

function Limits({ d, done }: { d: CoachFoodTest; done: Done }) {
  const save = useSetCoachFoodTest(), invite = useSetCoachFoodTester(), l = d.limits;
  const [f, setF] = useState({ monthLimitUsd: String(l.monthLimitUsd), personLimitUsd: String(l.personLimitUsd), places: String(l.places), until: l.until });
  const [who, setWho] = useState('');
  const off = !d.canChange || save.isPending, put = (data: CoachFoodTestLimitsInput) => save.mutate({ data }, done);
  const changed = f.monthLimitUsd !== String(l.monthLimitUsd) || f.personLimitUsd !== String(l.personLimitUsd) || f.places !== String(l.places) || f.until !== l.until;
  const field = (k: keyof typeof f, label: string, type: 'number' | 'date', max?: number) => <label className="f">{label}<input className="in" type={type} min={type === 'number' ? 0 : undefined} max={max} required value={f[k]} disabled={off} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <div className="card">
      <h2>Limits, change them any time</h2>
      <Switch label="New people can join" note={l.open ? `Everyone who came through the challenge's WhatsApp link sees the card on Today, until ${niceDate(l.until)}.` : 'Off: nobody new sees the card. People who already started go on.'} on={l.open} disabled={off || (!l.open && !l.coachId)} onChange={(open) => put({ open })} />
      <div className="grid">
        <label className="f">Reads everything and talks with people<select className="in" value={l.coachId ?? ''} disabled={off} onChange={(e) => put({ coachId: e.target.value })}><option value="" disabled>Choose</option>{d.coaches.map((c) => <option key={c.id} value={c.id} disabled={c.id === l.backupId}>{c.name}</option>)}</select></label>
        <label className="f">Backup: reads everything, gets a copy of alerts<select className="in" value={l.backupId ?? ''} disabled={off} onChange={(e) => put({ backupId: e.target.value || null })}><option value="">Nobody</option>{d.coaches.map((c) => <option key={c.id} value={c.id} disabled={c.id === l.coachId}>{c.name}</option>)}</select></label>
      </div>
      <div className="note">People agree to these two by name, so a change here is for people who start from now on.</div>
      <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); put({ monthLimitUsd: Number(f.monthLimitUsd), personLimitUsd: Number(f.personLimitUsd), places: Number(f.places), until: f.until }); }}>
        <div className="grid">
          {field('monthLimitUsd', 'AI limit for everyone together, dollars a month', 'number', 5000)}{field('personLimitUsd', 'AI limit per person, dollars a month', 'number', 200)}
          {field('places', 'Places', 'number', 1000)}{field('until', 'Free until, for everyone', 'date')}
        </div>
        <div className="note">You both get an email at 80% of the limit, before anything stops. At a limit people can still write, and safety messages still work. Private clients have their own limit.</div>
        <div><button className="b t sm" type="submit" disabled={off || !changed}>Save the limits</button></div>
      </form>
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
      {d.canChange ? (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (who) invite.mutate({ data: { athleteId: who, invite: true } }, { onSuccess: (x) => { setWho(''); done.onSuccess(x); } }); }}>
          <label className="f" style={{ flex: 1, minWidth: 220 }}>Show the card to one person, also while joining is off<select className="in" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose a person</option>{d.others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <button className="b g sm" type="submit" style={{ alignSelf: 'flex-end' }} disabled={!who || !l.coachId || invite.isPending}>Show it</button>
        </form>
      ) : null}
      {d.invited.length ? <div className="note">Card shown by hand, not started yet: {d.invited.map((p) => p.name).join(', ')}.</div> : null}
      {invite.isError ? <div className="warnbox" role="alert">{errText(invite.error, 'Could not save.')}</div> : null}
    </div>
  );
}

type Pattern = CoachFoodTest['patterns'][number];
const EMPTY = { name: '', sees: '', whyEn: '', whyRu: '' };
function Patterns({ d, done }: { d: CoachFoodTest; done: Done }) {
  const save = useSetCoachFoodPattern(), [adding, setAdding] = useState(false);
  return (
    <div className="card">
      <div className="row sp"><h2>What "Your week" looks for</h2>{d.canChange && !adding ? <button className="b g sm" type="button" onClick={() => setAdding(true)}>Add a pattern</button> : null}</div>
      <div className="note">Every Monday the assistant looks for these patterns in the last seven days. The first one that clearly fits wins, so the order matters. The person sees what was noticed, why it matters, and two of the ideas to choose from. If nothing fits, there is no suggestion that week.</div>
      {!d.patterns.some((p) => p.active) ? <div className="warnbox">No pattern is on yet, so "Your week" comes without a suggestion.</div> : null}
      {adding ? <PatternForm start={EMPTY} busy={save.isPending} onCancel={() => setAdding(false)} onSave={(v) => save.mutate({ data: v }, { onSuccess: (x) => { setAdding(false); done.onSuccess(x); } })} /> : null}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
      {d.patterns.map((p, n) => <PatternItem key={p.id} p={p} n={n} canChange={d.canChange} done={done} />)}
    </div>
  );
}

function PatternForm({ start, busy, onSave, onCancel, onRemove }: { start: typeof EMPTY; busy: boolean; onSave: (v: typeof EMPTY) => void; onCancel: () => void; onRemove?: () => void }) {
  const [v, setV] = useState(start);
  const area = (k: 'sees' | 'whyEn' | 'whyRu', label: string, max: number) => <label className="f">{label}<textarea className="in" rows={k === 'sees' ? 3 : 2} required maxLength={max} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <form className="item" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <label className="f">Name, only for you<input className="in" required maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
      {area('sees', 'What we see (for the assistant, English only)', 500)}
      <div className="grid">{area('whyEn', 'Why it matters, English (the person reads this)', 250)}{area('whyRu', 'Why it matters, Russian', 250)}</div>
      <div className="row"><button className="b t sm" type="submit" disabled={busy}>Save</button><button className="b g sm" type="button" onClick={onCancel}>Cancel</button>
        {onRemove ? <button className="b g sm" type="button" disabled={busy} onClick={() => { if (window.confirm('Remove this pattern and its ideas?')) onRemove(); }}>Remove it</button> : null}</div>
    </form>
  );
}

function PatternItem({ p, n, canChange, done }: { p: Pattern; n: number; canChange: boolean; done: Done }) {
  const save = useSetCoachFoodPattern(), idea = useSetCoachFoodIdea();
  const [open, setOpen] = useState(false), [editing, setEditing] = useState(false), [ed, setEd] = useState<{ id?: string; en: string; ru: string } | null>(null);
  const busy = save.isPending || idea.isPending, put = (data: Omit<Parameters<typeof save.mutate>[0]['data'], 'id'>, then?: () => void) => save.mutate({ data: { id: p.id, ...data } }, { onSuccess: (x) => { then?.(); done.onSuccess(x); } });
  const putIdea = (data: Parameters<typeof idea.mutate>[0]['data'], then?: () => void) => idea.mutate({ data }, { onSuccess: (x) => { then?.(); done.onSuccess(x); } });
  const form = ed ? (
    <form className="item" onSubmit={(e) => { e.preventDefault(); putIdea(ed.id ? ed : { patternId: p.id, ...ed }, () => setEd(null)); }}>
      <label className="f">English<input className="in" required maxLength={200} value={ed.en} onChange={(e) => setEd({ ...ed, en: e.target.value })} /></label>
      <label className="f">Russian<input className="in" required maxLength={200} value={ed.ru} onChange={(e) => setEd({ ...ed, ru: e.target.value })} /></label>
      <div className="row"><button className="b t sm" type="submit" disabled={busy}>Save</button><button className="b g sm" type="button" onClick={() => setEd(null)}>Cancel</button>
        {ed.id ? <button className="b g sm" type="button" disabled={busy} onClick={() => putIdea({ id: ed.id, remove: true }, () => setEd(null))}>Remove it</button> : null}</div>
    </form>
  ) : null;
  return (
    <div className="item">
      <div className="row sp">
        <div style={{ flex: 1, minWidth: 220 }}><Switch label={`${n + 1}. ${p.name}`} note={`${p.ideas.length} ${p.ideas.length === 1 ? 'idea' : 'ideas'}${p.shown ? ` · came up ${p.shown} ${p.shown === 1 ? 'time' : 'times'}` : ''}`} on={p.active} disabled={!canChange || busy} onChange={(active) => put({ active })} /></div>
        <span className="row">{canChange && n > 0 ? <button className="b g sm" type="button" disabled={busy} aria-label={`Move up: ${p.name}`} onClick={() => put({ up: true })}>Move up</button> : null}<button className="b g sm" type="button" aria-expanded={open} aria-label={`${open ? 'Close' : 'Open'}: ${p.name}`} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Open'}</button></span>
      </div>
      {save.isError || idea.isError ? <div className="warnbox" role="alert">{errText(save.error ?? idea.error, 'Could not save.')}</div> : null}
      {!open ? null : editing ? <PatternForm start={{ name: p.name, sees: p.sees, whyEn: p.whyEn, whyRu: p.whyRu }} busy={busy} onCancel={() => setEditing(false)} onSave={(v) => put(v, () => setEditing(false))} onRemove={() => put({ remove: true })} /> : (
        <>
          <div><div className="note">What we see (for the assistant)</div>{p.sees}</div>
          <div><div className="note">Why it matters (the person reads this)</div>{p.whyEn}<div className="note">{p.whyRu}</div></div>
          {canChange ? <div><button className="b g sm" type="button" onClick={() => setEditing(true)}>Change these texts</button></div> : null}
          <b>Ideas</b>
          <div className="note">The person gets the first two that fit how they eat. The assistant sees that from their journal and from what they told us they never eat.</div>
          {p.ideas.map((i, k) => (ed?.id === i.id ? <div key={i.id}>{form}</div> : (
            <div className="row sp" key={i.id}>
              <div style={{ flex: 1, minWidth: 220 }}><b>{i.en}</b><div className="note">{i.ru}{i.shown ? ` · offered ${i.shown}, chosen ${i.accepted}` : ''}</div></div>
              {canChange ? <span className="row">{k > 0 ? <button className="b g sm" type="button" disabled={busy} aria-label={`Move up: ${i.en}`} onClick={() => putIdea({ id: i.id, up: true })}>Move up</button> : null}<button className="b g sm" type="button" aria-label={`Change: ${i.en}`} onClick={() => setEd({ id: i.id, en: i.en, ru: i.ru })}>Change</button></span> : null}
            </div>
          )))}
          {ed && !ed.id ? form : canChange && !ed ? <div><button className="b g sm" type="button" onClick={() => setEd({ en: '', ru: '' })}>Add an idea</button></div> : null}
        </>
      )}
    </div>
  );
}

/** Messages that don't belong in a food journal: it's fine, a warning, or the assistant off. The app already answered politely. */
export function Misuse({ athleteId, name, full, items, warnings, draft }: { athleteId: string; name: string; full?: string; items: { id: string; label: string; text: string | null; createdAt: string }[]; warnings: number; draft: string }) {
  const { done } = usePage(), act = useCoachJournalAction();
  const [text, setText] = useState<string | null>(null);
  const go = (data: { action: 'closeAlert' | 'warn' | 'switchOff'; id?: string; text?: string }, then?: () => void) => act.mutate({ data: { athleteId, ...data } }, { onSuccess: (x) => { then?.(); done.onSuccess(x); } });
  return (
    <div className="card" role="alert">
      <div className="row sp"><h2>{full ? `Messages to check: ${full}` : 'Messages to check'}</h2><span className={`pill ${warnings ? 'p-or' : ''}`}>{warnings ? `Warned ${warnings === 1 ? 'once' : `${warnings} times`}` : 'No warning yet'}</span></div>
      <div className="note">The app gave a short, polite answer and nothing else. Claude can misread a message, so please look before you warn anyone.</div>
      {items.map((i) => (
        <div className="item" key={i.id}><div className="row sp">
          <div style={{ flex: 1, minWidth: 220 }}><div style={{ whiteSpace: 'pre-wrap' }}>{i.text ?? '(the entry was deleted)'}</div><div className="note">{i.label}, {since(i.createdAt)}</div></div>
          <button className="b g sm" type="button" disabled={act.isPending} onClick={() => go({ action: 'closeAlert', id: i.id, text: 'Nothing wrong with it' })}>It's fine</button>
        </div></div>
      ))}
      {text === null ? (
        <div className="row"><button className="b sm" type="button" onClick={() => setText(draft)}>Write a warning</button><button className="b g sm" type="button" disabled={act.isPending} onClick={() => { if (window.confirm(`Switch the assistant off for ${name}? They can still write, but Claude won't read or answer. You can switch it on again in their journal.`)) go({ action: 'switchOff' }); }}>Switch the assistant off</button><Link className="b g sm" href={`/journals?a=${athleteId}`}>Open the journal</Link></div>
      ) : (
        <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); go({ action: 'warn', text }, () => setText(null)); }}>
          <label className="f">Your warning to {name}<textarea className="in" rows={4} required maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="note">Only {name} sees it, at the top of Food.</div>
          <div className="row"><button className="b sm" type="submit" disabled={act.isPending || !text.trim()}>Send the warning</button><button className="b g sm" type="button" onClick={() => setText(null)}>Cancel</button></div>
        </form>
      )}
      {act.isError ? <div className="warnbox" role="alert">{errText(act.error, 'That did not work. Try again.')}</div> : null}
    </div>
  );
}

/** In one person's journal, in place of the private client's settings. */
export function TesterCard({ d }: { d: CoachJournal }) {
  const { done } = usePage(), save = useSetCoachFoodTester(), t = d.test!, name = d.client.name.split(' ')[0]!;
  const [until, setUntil] = useState(t.until);
  const put = (data: { until?: string | null; goal?: 'lose' | 'stay' | 'gain' }) => save.mutate({ data: { athleteId: d.client.id, ...data } }, done);
  return (
    <div className="card">
      <h2>Food, members' version</h2>
      <div className="note">{t.readers.map((r) => r.name.split(' ')[0]).join(' and ')} read this. {name} chose the goal and can pause or stop at any time.{t.heightCm ? ` Height ${Math.floor(Math.round(t.heightCm / 2.54) / 12)}' ${Math.round(t.heightCm / 2.54) % 12}" (${Math.round(t.heightCm)} cm).` : ''}</div>
      <label className="f">Goal<select className="in" value={d.settings.goalBand ?? ''} disabled={save.isPending} onChange={(e) => put({ goal: e.target.value as 'stay' })}><option value="" disabled>None</option><option value="lose">Lose body fat slowly</option><option value="stay">Stay as they are</option><option value="gain">Gain slowly</option></select></label>
      <form className="row" onSubmit={(e) => { e.preventDefault(); put({ until }); }}>
        <label className="f">Free until<input className="in" type="date" required value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <button className="b t sm" type="submit" style={{ alignSelf: 'flex-end' }} disabled={save.isPending || until === t.until}>Save</button>
        {t.ownUntil ? <button className="b g sm" type="button" style={{ alignSelf: 'flex-end' }} disabled={save.isPending} onClick={() => save.mutate({ data: { athleteId: d.client.id, until: null } }, { onSuccess: (x) => { done.onSuccess(x); const me = x.testers.find((y) => y.id === d.client.id); if (me) setUntil(me.until); } })}>Same as everyone</button> : null}
      </form>
      <div className="note">{t.ownUntil ? 'This date is only for them.' : 'The date for everyone. A date you save here is only for them.'} The app itself still needs a membership after the challenge.</div>
      {save.isSuccess ? <div className="okbox" role="status">Saved.</div> : null}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
    </div>
  );
}

export function TesterWeeks({ d }: { d: CoachJournal }) {
  const { done } = usePage(), save = useSetCoachFoodTester();
  const t = d.test!, name = d.client.name.split(' ')[0]!, writing = t.writing === 'now', choice = (w: (typeof t.weeks)[number], n: number) => w.ideaReply === (n ? 'second' : 'yes');
  return (
    <>
      <div className="card">
        <div className="row sp"><h2>Your week</h2><button className="b g sm" type="button" disabled={save.isPending || writing || t.state !== 'on' || d.hold} onClick={() => save.mutate({ data: { athleteId: d.client.id, week: true } }, done)}>{writing ? 'Writing…' : 'Write it now'}</button></div>
        <div className="note">It comes on Mondays after a week with at least three days written. "Write it now" uses the last seven days, today included, takes the place of this week's, and {name} sees it at once.</div>
        {writing ? <div className="okbox" role="status">Being written, this takes up to a minute.</div> : t.writing === 'failed' ? <div className="warnbox">The last one could not be written.</div> : null}
        {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'That did not work. Try again.')}</div> : null}
      </div>
      {t.weeks.map((w) => (
        <div className="card" key={w.id}>
          <h2>Monday, {shortDay(w.week)}</h2>
          <div><span className="note">What went well: </span>{w.well}</div>
          {w.standsOut ? <div><span className="note">What we noticed: </span>{w.standsOut}</div> : null}
          {w.why ? <div><span className="note">Why it matters: </span>{w.why}</div> : null}
          {w.ideas.map((idea, n) => <div key={idea}><span className="note">To choose: </span>{idea} {choice(w, n) ? <span className="pill p-te">Will try it</span> : null}</div>)}
          {!w.ideas.length ? <div className="note">No suggestion: no pattern that is on fit these days.</div> : w.ideaReply === 'no' ? <div className="note">Chose neither.</div> : !w.ideaReply ? <div className="note">No answer yet.</div> : null}
          {w.blocker ? <div className="okbox"><b>What got in {name}'s way:</b> {w.blocker}</div> : null}
        </div>
      ))}
    </>
  );
}
