/**
 * The food assistant for the challenge's WhatsApp group (decision 0057): who needs a call, how everyone is doing, what
 * they say gets in their way, the limits, and the ideas "Your week" may suggest. Both readers see everything.
 */
import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetCoachFoodTestQueryKey, useCoachJournalAction, useGetCoachFoodTest, useSetCoachFoodIdea, useSetCoachFoodTest, useSetCoachFoodTester, type CoachFoodTest, type CoachFoodTestLimitsInput, type CoachJournal } from '@workspace/api-client-react';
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

export default function FoodTest() {
  const { q, d, done } = usePage();
  return (
    <div className="x" style={{ display: 'contents' }}>
      <h1>Food test</h1>
      <div className="sub">The food assistant for the challenge's WhatsApp group. People start by themselves from a card on Today; you both see everything they write.</div>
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
      {talk.isError ? <div className="warnbox" role="alert">{errText(talk.error, 'That did not work. Try again.')}</div> : null}
      <div className="kpi">
        <div><b>{on}</b><span className="sub">using it now</span></div>
        <div><b>{l.taken} of {l.places}</b><span className="sub">places taken</span></div>
        <div><b>{usd(l.spentUsd)}</b><span className="sub">of ${l.monthLimitUsd} for AI this month</span></div>
        <div><b>{d.answers.length}</b><span className="sub">answers to "What got in your way?"</span></div>
      </div>
      <div className="card scroll">
        <h2>Testers</h2>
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
      <Ideas d={d} done={done} />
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
          {field('monthLimitUsd', 'AI limit for the test, dollars a month', 'number', 5000)}{field('personLimitUsd', 'AI limit per person, dollars a month', 'number', 200)}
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

function Ideas({ d, done }: { d: CoachFoodTest; done: Done }) {
  const save = useSetCoachFoodIdea();
  const [edit, setEdit] = useState<{ id?: string; en: string; ru: string } | null>(null);
  const off = !d.canChange || save.isPending;
  const form = edit ? (
    <form className="item" onSubmit={(e) => { e.preventDefault(); save.mutate({ data: { ...edit, ...(edit.id ? {} : { active: true }) } }, { onSuccess: (x) => { setEdit(null); done.onSuccess(x); } }); }}>
      <label className="f">English<input className="in" required maxLength={200} value={edit.en} onChange={(e) => setEdit({ ...edit, en: e.target.value })} /></label>
      <label className="f">Russian<input className="in" required maxLength={200} value={edit.ru} onChange={(e) => setEdit({ ...edit, ru: e.target.value })} /></label>
      <div className="row"><button className="b t sm" type="submit" disabled={off}>Save</button><button className="b g sm" type="button" onClick={() => setEdit(null)}>Cancel</button>
        {edit.id ? <button className="b g sm" type="button" disabled={off} onClick={() => save.mutate({ data: { id: edit.id, remove: true } }, { onSuccess: (x) => { setEdit(null); done.onSuccess(x); } })}>Remove it</button> : null}</div>
    </form>
  ) : null;
  return (
    <div className="card">
      <div className="row sp"><h2>Ideas the assistant may suggest</h2>{d.canChange && !edit ? <button className="b g sm" type="button" onClick={() => setEdit({ en: '', ru: '' })}>Add an idea</button> : null}</div>
      <div className="note">Olga switches on the ones she likes. The assistant can only pick from those, one a week per person, and never one they said no to.</div>
      {!d.ideas.some((i) => i.active) ? <div className="warnbox">No idea is on yet, so "Your week" comes without one.</div> : null}
      {edit && !edit.id ? form : null}
      {d.ideas.map((i) => (edit?.id === i.id ? <div key={i.id}>{form}</div> : (
        <div className="row sp" key={i.id}>
          <div style={{ flex: 1, minWidth: 220 }}><Switch label={i.en} note={`${i.ru}${i.shown ? ` · suggested ${i.shown}, accepted ${i.accepted}` : ''}`} on={i.active} disabled={off} onChange={(active) => save.mutate({ data: { id: i.id, active } }, done)} /></div>
          {d.canChange ? <button className="b g sm" type="button" aria-label={`Change: ${i.en}`} onClick={() => setEdit({ id: i.id, en: i.en, ru: i.ru })}>Change</button> : null}
        </div>
      )))}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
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
      <h2>Food test</h2>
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
  const weeks = d.test!.weeks, name = d.client.name.split(' ')[0]!;
  if (!weeks.length) return <div className="card"><h2>Your week</h2><div className="note">None yet. It comes on Mondays after a week with at least three days written.</div></div>;
  return <>{weeks.map((w) => (
    <div className="card" key={w.id}>
      <h2>Monday, {shortDay(w.week)}</h2>
      <div><span className="note">What went well: </span>{w.well}</div>
      {w.standsOut ? <div><span className="note">What stands out: </span>{w.standsOut}</div> : null}
      {w.idea ? <div><span className="note">To try: </span>{w.idea} <span className={`pill ${w.ideaReply === 'yes' ? 'p-te' : ''}`}>{w.ideaReply === 'yes' ? 'Will try it' : w.ideaReply === 'no' ? 'Not for them' : 'No answer yet'}</span></div> : null}
      {w.blocker ? <div className="okbox"><b>What got in {name}'s way:</b> {w.blocker}</div> : null}
    </div>
  ))}</>;
}
