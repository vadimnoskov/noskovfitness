/**
 * Emails (decision 0081): write one, choose who gets it and when, and see what came of it. The welcome series is the same
 * thing, several emails under one name. Nothing goes out until someone presses Schedule and confirms the number of people.
 */
import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCoachEmails, getGetCoachEmailsQueryKey, useGetCoachEmail, getGetCoachEmailQueryKey, useSaveCoachEmail, useCoachEmailAction,
  type CoachEmail, type CoachEmails, type CoachEmailDetail, type SaveCoachEmailInput } from '@workspace/api-client-react';
import { emailProblems, renderEmail, type EmailLang } from '@workspace/fitness-core';
import { errorOf, KIND } from './People';
import { Drawer } from './Shell';

const WHO = { all: 'Everyone', in: 'Have been in the app', out: "Haven't got in yet", card: 'Have a card on file', nocard: 'No card on file' } as const;
/** People who aren't in the app are chosen by how we know them. */
const KNOWN = { all: "Everyone, except Olga's clients", ...KIND } as const;
const outside = (list: string) => list === 'people' || list === 'people_list';
const STATUS = { draft: ['Draft', ''], scheduled: ['Scheduled', ' p-te'], sending: ['Going out now', ' p-or'], sent: ['Sent', ' p-te'], missed: ['Not sent in time', ' p-or'] } as const;
const count = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'No day yet');
/** A date and time box works in the coach's own time zone. */
const toBox = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const fromBox = (v: string) => (v ? new Date(v).toISOString() : null);
const open = (e: CoachEmail) => e.status === 'draft' || e.status === 'missed';
const BLANK: SaveCoachEmailInput = { series: null, subject: '', body: 'Hi {name}!\n\n\n\nOlga', subjectRu: '', bodyRu: '', list: 'challenge', challengeId: null, peopleListId: null, who: 'all', sendAt: null };

export default function Emails() {
  const q = useGetCoachEmails({ query: { queryKey: getGetCoachEmailsQueryKey(), staleTime: 0 } });
  const d = q.data as CoachEmails | undefined;
  const [at, setAt] = useState<string | null>(null);
  if (!d) return <><h1>Emails</h1><p className="sub">{q.isError ? "Couldn't load it. Try again in a minute." : 'Loading…'}</p></>;
  const list = (c: { list: string; challengeId: string | null; peopleListId: string | null; who: CoachEmail['who'] }) => `${c.list === 'members' ? 'All members' : c.list === 'people' ? 'People not in the app' : c.list === 'people_list' ? d.peopleLists.find((x) => x.id === c.peopleListId)?.name ?? 'A list that was undone' : d.challenges.find((x) => x.id === c.challengeId)?.name ?? 'A deleted challenge'}${c.who === 'all' ? '' : `: ${({ ...WHO, ...KIND } as Record<string, string>)[c.who]!.toLowerCase()}`}`;
  const series = [...new Set(d.emails.map((e) => e.series).filter((s): s is string => !!s))], single = d.emails.filter((e) => !e.series);
  const Row = ({ e }: { e: CoachEmail }) => {
    const r = e.results, go = () => setAt(e.id);
    return (
      <tr className="click" tabIndex={0} onClick={go} onKeyDown={(k) => { if (k.key === 'Enter') go(); }}>
        <td><b>{e.subject || 'No subject yet'}</b><div className="note">{list(e)}{e.people === null ? '' : ` · ${count(e.people)} now`}</div></td>
        <td className="end"><span className={`pill${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span></td>
        <td data-l="When">{when(e.sentAt ?? e.sendAt)}</td>
        {r ? <><td data-l="Got it">{r.sent}{r.failed ? <div className="note">{r.failed} failed</div> : null}</td><td data-l="Clicked">{r.clicked}</td>{outside(e.list) ? <><td data-l="Joined">{r.joined}</td><td className="wide-only" /></> : <><td data-l="Opened the app">{r.openedApp}</td><td data-l="Trained">{r.trained}</td></>}</>
          : <><td className="wide-only" /><td className="wide-only" /><td className="wide-only" /><td className="wide-only" /></>}
      </tr>
    );
  };
  const Table = ({ rows }: { rows: CoachEmail[] }) => (
    <table className="t cards">
      <thead><tr><th>Email</th><th>Status</th><th>When</th><th>Got it</th><th>Clicked</th><th>Opened the app, or joined</th><th>Trained</th></tr></thead>
      <tbody>{rows.map((e) => <Row key={e.id} e={e} />)}</tbody>
    </table>
  );
  return (
    <>
      <div className="row sp"><h1>Emails</h1><button type="button" className="b" onClick={() => setAt('new')}>Write an email</button></div>
      <p className="sub">From {d.from}. Answers go to Olga.{d.unsubscribed ? ` ${count(d.unsubscribed)} asked to stop, and won't get any.` : ''}</p>
      {!d.canSend ? <div className="warnbox">Email isn't set up on this server, so nothing can go out yet.</div> : null}
      {series.map((s) => (
        <section className="card scroll" key={s}>
          <h2>{s}</h2>
          <p className="note">Each email has its own day. Open one to read it, change it and schedule it. People who join later get the ones still to come.</p>
          <Table rows={d.emails.filter((e) => e.series === s)} />
        </section>
      ))}
      <section className="card scroll">
        <h2>One-time emails</h2>
        {single.length ? <Table rows={single} /> : <p className="note">None yet.</p>}
      </section>
      <p className="note">"Opened the app" and "Trained" count people who did it within three days of the email. "Joined" is for people who weren't in the app, within two weeks. They may have done it anyway, so compare emails with each other.</p>
      {at ? <Editor key={at} id={at === 'new' ? null : at} d={d} onClose={() => setAt(null)} onMade={setAt} /> : null}
    </>
  );
}

function Editor({ id, d, onClose, onMade }: { id: string | null; d: CoachEmails; onClose: () => void; onMade: (id: string) => void }) {
  const q = useGetCoachEmail({ id: id ?? '' }, { query: { enabled: !!id, queryKey: getGetCoachEmailQueryKey({ id: id ?? '' }), staleTime: 0 } });
  const one = q.data as CoachEmailDetail | undefined;
  if (id && !one) return <Drawer title="Email" onClose={onClose} wide><p className="sub">{q.isError ? errorOf(q.error) : 'Loading…'}</p></Drawer>;
  // A fresh form when the email leaves or returns to draft, so it never shows an older text than what would go out.
  return <Form key={one?.email.status ?? 'new'} one={one} d={d} onClose={onClose} onMade={onMade} />;
}

function Form({ one, d, onClose, onMade }: { one: CoachEmailDetail | undefined; d: CoachEmails; onClose: () => void; onMade: (id: string) => void }) {
  const client = useQueryClient(), e = one?.email;
  const start = useMemo<SaveCoachEmailInput>(() => (e ? { series: e.series, subject: e.subject, body: e.body, subjectRu: e.subjectRu, bodyRu: e.bodyRu, list: e.list, challengeId: e.challengeId, peopleListId: e.peopleListId, who: e.who, sendAt: e.sendAt }
    : { ...BLANK, challengeId: d.challenges[0]?.id ?? null, list: d.challenges.length ? 'challenge' : 'members' }), []);
  const [f, setF] = useState(start), [saved, setSaved] = useState(start), [lang, setLang] = useState<EmailLang>('en');
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), [asking, setAsking] = useState(false);
  const save = useSaveCoachEmail(), act = useCoachEmailAction(), busy = save.isPending || act.isPending;
  const canEdit = !e || open(e), dirty = canEdit && (!e || JSON.stringify(f) !== JSON.stringify(saved));
  const set = (x: Partial<SaveCoachEmailInput>) => { setF({ ...f, ...x }); setSaid(null); setAsking(false); };
  const refresh = (x: CoachEmailDetail | null) => { if (x) client.setQueryData(getGetCoachEmailQueryKey({ id: x.email.id }), x); void client.invalidateQueries({ queryKey: getGetCoachEmailsQueryKey() }); };
  const ru = lang === 'ru', subject = ru ? f.subjectRu : f.subject, body = ru ? f.bodyRu : f.body;
  const people = one?.people ?? [], russian = people.filter((p) => p.lang === 'ru').length, noRussian = !f.bodyRu.trim() || !f.subjectRu.trim();
  const wrong = subject.trim() || body.trim() || !ru ? emailProblems(subject, body) : [];
  const preview = useMemo(() => renderEmail({ subject, body, name: 'Anna', lang, known: outside(f.list) }, { unsubscribe: '#' }), [subject, body, lang, f.list]);
  useEffect(() => { if (!dirty) return; const warn = (x: BeforeUnloadEvent) => x.preventDefault(); window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);

  const doSave = async () => {
    try { const x = await save.mutateAsync({ data: { ...f, ...(e ? { id: e.id } : {}) } }); setSaved(f); refresh(x); if (!e) onMade(x.email.id); else setSaid({ ok: true, text: 'Saved.' }); return x; }
    catch (err) { setSaid({ ok: false, text: errorOf(err) }); return null; }
  };
  const run = async (action: 'schedule' | 'unschedule' | 'test' | 'delete' | 'stop', more: object = {}) => {
    try {
      const r = await act.mutateAsync({ data: { id: e!.id, action, ...more } });
      setAsking(false); setSaid({ ok: true, text: r.message }); refresh(r.detail ?? null); if (action === 'delete') onClose();
    } catch (err) { setAsking(false); setSaid({ ok: false, text: errorOf(err) }); void client.invalidateQueries({ queryKey: getGetCoachEmailQueryKey({ id: e!.id }) }); }
  };
  const close = () => { if (dirty && (f.subject !== start.subject || f.body !== start.body || f.subjectRu !== start.subjectRu || f.bodyRu !== start.bodyRu || e) && !asking) { setSaid({ ok: false, text: 'Not saved yet. Save it, or press Close again to leave without saving.' }); setAsking(true); return; } onClose(); };
  const ask = asking && !dirty;
  return (
    <Drawer title={e ? f.subject || 'Email' : 'New email'} onClose={close} wide>
      {e ? <div className="row"><span className={`pill${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span><span className="sub">{when(e.sentAt ?? e.sendAt)}</span></div> : null}
      {e?.status === 'missed' ? <div className="warnbox">The server wasn't awake at that time, so nothing went out. Choose a new time.</div> : null}
      {e?.results ? (
        <div className="kpi">
          <div><b>{e.results.sent}</b><span className="sub">got it{e.results.failed ? ` · ${e.results.failed} failed` : ''}</span></div>
          <div><b>{e.results.clicked}</b><span className="sub">clicked</span></div>
          {outside(e.list) ? <div><b>{e.results.joined}</b><span className="sub">joined the app within 2 weeks</span></div> : <>
            <div><b>{e.results.openedApp}</b><span className="sub">opened the app within 3 days</span></div>
            <div><b>{e.results.trained}</b><span className="sub">trained within 3 days</span></div></>}
          <div><b>{e.results.unsubscribed}</b><span className="sub">unsubscribed</span></div>
        </div>
      ) : null}

      {canEdit ? (
        <div className="grid">
          <label className="f">List<select className="in" value={f.list === 'challenge' ? f.challengeId ?? '' : f.list === 'people_list' ? f.peopleListId ?? '' : f.list} onChange={(x) => { const v = x.target.value, l = d.challenges.some((c) => c.id === v) ? 'challenge' : v === 'members' || v === 'people' ? v : 'people_list'; set({ list: l, challengeId: l === 'challenge' ? v : null, peopleListId: l === 'people_list' ? v : null, ...(outside(l) === outside(f.list) ? {} : { who: 'all' }) }); }}>
            <optgroup label="In the app">{d.challenges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="members">All members</option></optgroup>
            <optgroup label="Not in the app"><option value="people">Everyone we know who isn't in the app</option>{d.peopleLists.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
            {(f.list === 'challenge' && !f.challengeId) || (f.list === 'people_list' && !f.peopleListId) ? <option value="">Choose a list</option> : null}</select></label>
          <label className="f">Who on it<select className="in" value={f.who} onChange={(x) => set({ who: x.target.value as SaveCoachEmailInput['who'] })}>{Object.entries(outside(f.list) ? KNOWN : WHO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="f">When (your time)<input className="in" type="datetime-local" value={toBox(f.sendAt)} onChange={(x) => set({ sendAt: fromBox(x.target.value) })} /></label>
          <label className="f">Part of a series (optional)<input className="in" maxLength={80} value={f.series ?? ''} onChange={(x) => set({ series: x.target.value || null })} /></label>
        </div>
      ) : null}

      <div className="tabs em-lang" role="group" aria-label="Language"><button type="button" aria-pressed={!ru} onClick={() => setLang('en')}>English</button><button type="button" aria-pressed={ru} onClick={() => setLang('ru')}>Russian{noRussian ? ' (empty)' : ''}</button></div>
      <div className="grid em-two">
        {canEdit ? (
          <div className="em-write">
            <label className="f">Subject<input className="in" maxLength={200} value={subject} onChange={(x) => set(ru ? { subjectRu: x.target.value } : { subject: x.target.value })} /></label>
            <label className="f">Email<textarea className="in" rows={18} maxLength={20000} value={body} onChange={(x) => set(ru ? { bodyRu: x.target.value } : { body: x.target.value })} /></label>
            {wrong.map((w) => <div key={w} className="warnbox">{w}</div>)}
            <details><summary className="note">Bold, links and buttons</summary><div className="note">
              <div><code>{'{name}'}</code> becomes the first name.</div><div><code>**bold**</code></div><div><code>[this link](https://…)</code></div>
              <div><code>[[Open my workout]](https://…)</code> on its own line is an orange button.</div><div>Lines that start with <code>-</code> or <code>1.</code> become a list. An empty line starts a new paragraph.</div></div></details>
          </div>
        ) : null}
        <div className="em-write"><div className="note">How it looks for someone named Anna</div>
          <div className="em-view"><div className="em-subject"><b>Olga Noskov</b><div>{preview.subject || 'No subject yet'}</div></div><iframe title="Preview of the email" sandbox="" srcDoc={preview.html} /></div></div>
      </div>

      {canEdit && d.mailboxMax !== null && people.length > d.mailboxMax ? <div className="warnbox">This list has {count(people.length)}. The app's mailbox can send to {d.mailboxMax} at most; a bigger list needs the Amazon sending service.</div> : null}
      {canEdit && russian && noRussian ? <div className="warnbox">{count(russian)} on this list {russian === 1 ? 'uses' : 'use'} the app in Russian and will get the English version. Write the Russian one to change that.</div> : null}
      <div aria-live="polite">{said ? <div className={said.ok ? 'okbox' : 'warnbox'}>{said.text}</div> : null}</div>
      {ask && e ? (
        <div className="card"><b>Send this to {count(people.length)}, {when(f.sendAt)}?</b><div className="row">
          <button type="button" className="b" disabled={busy} onClick={() => void run('schedule', { sendAt: f.sendAt, people: people.length })}>Yes, schedule it</button>
          <button type="button" className="b g" disabled={busy} onClick={() => setAsking(false)}>Not yet</button></div></div>
      ) : (
        <div className="row">
          {canEdit ? <button type="button" className={dirty ? 'b' : 'b g'} disabled={busy || !dirty} onClick={() => void doSave()}>{dirty ? 'Save' : 'Saved'}</button> : null}
          {e && canEdit ? <button type="button" className={dirty ? 'b g' : 'b'} disabled={busy || dirty || !f.sendAt || !people.length || !d.canSend || (d.mailboxMax !== null && people.length > d.mailboxMax)} onClick={() => { setSaid(null); setAsking(true); }}>Schedule for {count(people.length)}</button> : null}
          {e ? <button type="button" className="b g" disabled={busy || dirty} onClick={() => void run('test', { lang })}>Send me a test{ru ? ' in Russian' : ''}</button> : null}
          {e?.status === 'scheduled' ? <button type="button" className="b t" disabled={busy} onClick={() => void run('unschedule')}>Take it off the schedule</button> : null}
          {e && canEdit ? <button type="button" className="b g" disabled={busy} onClick={() => { if (window.confirm('Delete this draft?')) void run('delete'); }}>Delete</button> : null}
        </div>
      )}
      {e && canEdit && !f.sendAt ? <p className="note">Choose a day and time to schedule it.</p> : null}

      {e ? (
        <section className="card scroll">
          <h2>{e.results ? 'Who got it' : `Who gets it: ${count(people.length)}`}</h2>
          {dirty ? <p className="note">Save to see the list for your changes.</p> : null}
          <table className="t cards"><tbody>
            {people.slice(0, 200).map((p) => (
              <tr key={p.id}>
                <td><b>{p.name || 'No name'}</b><div className="note">{p.lang === 'ru' ? 'Russian' : 'English'}</div></td>
                {p.status ? <td>{p.status === 'failed' ? <><span className="pill p-or">Not sent</span><div className="note">{p.problem}</div></> : p.status === 'sending' ? 'Going out' : p.unsubscribed ? 'Unsubscribed' : p.joined ? <span className="pill p-te">Joined the app</span> : p.trained ? <span className="pill p-te">Trained</span> : p.openedApp ? 'Opened the app' : p.clicked ? 'Clicked' : <span className="note">Nothing yet</span>}</td> : null}
                <td className="end"><button type="button" className="b g sm" disabled={busy} onClick={() => { if (window.confirm(`Stop these emails for ${p.name}?`)) void run('stop', { athleteId: p.id }); }}>Stop emails</button></td>
              </tr>
            ))}
            {!people.length ? <tr><td className="note">Nobody right now.</td></tr> : null}
          </tbody></table>
          {people.length > 200 ? <p className="note">And {count(people.length - 200)} more. Find anyone in People.</p> : null}
        </section>
      ) : null}
    </Drawer>
  );
}
