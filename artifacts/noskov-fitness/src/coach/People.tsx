/**
 * People (decision 0082): everyone we know, in the app or not yet. Search, open someone to see what happened, and bring in
 * a list from a file. Members stay in Members; this page links there.
 */
import { useDeferredValue, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useSearch } from 'wouter';
import { useGetCoachPeople, getGetCoachPeopleQueryKey, useGetCoachPerson, getGetCoachPersonQueryKey, useSaveCoachPerson, useCoachPersonAction, useCoachFollowUpAction, useImportCoachPeople,
  type CoachPerson, type CoachPeopleImport, type SaveCoachPersonInput, type ImportCoachPeopleInput } from '@workspace/api-client-react';
import { decodeFile, guessColumns, parsePeopleFile, showPhone, sortPeople, type PeopleColumn, type PeopleColumns, type PeopleTable } from '@workspace/fitness-core';
import { Drawer } from './Shell';

const STAGE = { known: ['Not in the app', ''], signedup: ['Signed up, no card', ' p-or'], nocard: ['Trying it, no card', ' p-or'], trial: ['Trying it', ' p-te'], paying: ['Paying', ' p-te'], free: ['Member, free', ' p-te'], problem: ['Card problem', ' p-or'], left: ['Left', ''], archived: ['Archived', ''] } as const;
export const KIND = { trained: 'Trained with us before', coached: 'Coached online before', asked: 'Asked about training', client: "Olga's client now" } as const;
const STOPPED: Record<string, string> = { bounced: 'Address stopped working', complained: 'Marked us as spam' };
const count = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'person' : 'people'}`;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(new Date(iso).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
export const errorOf = (e: unknown) => { const d = e && typeof e === 'object' && 'data' in e ? (e as { data: unknown }).data : null; return d && typeof d === 'object' && 'error' in d ? String((d as { error: unknown }).error) : "That didn't work. Try again in a minute."; };
const nameOf = (p: CoachPerson) => p.name || p.email || 'No name';

export default function People() {
  const client = useQueryClient(), [, go] = useLocation(), linked = new URLSearchParams(useSearch()).get('p');
  const [find, setFind] = useState(''), [list, setList] = useState('all'), [page, setPage] = useState(0), [open, setOpen] = useState<string | null>(linked), [said, setSaid] = useState<string | null>(null);
  const params = { find: useDeferredValue(find), list, page };
  const q = useGetCoachPeople(params, { query: { queryKey: getGetCoachPeopleQueryKey(params), staleTime: 0, placeholderData: (x) => x } }), d = q.data;
  const act = useCoachPersonAction();
  const refresh = () => void client.invalidateQueries({ queryKey: [getGetCoachPeopleQueryKey()[0]] });
  const undo = async (id: string, name: string) => {
    if (!window.confirm(`Undo "${name}"? People who came only with this list are removed, unless they already got an email or have a note.`)) return;
    try { const r = await act.mutateAsync({ data: { action: 'undoList', id } }); setSaid(r.message); setList('all'); setPage(0); refresh(); } catch (e) { setSaid(errorOf(e)); }
  };
  if (!d) return <><h1>People</h1><p className="sub">{q.isError ? "Couldn't load it. Try again in a minute." : 'Loading…'}</p></>;
  const from = page * d.pageSize;
  return (
    <>
      <div className="row sp"><h1>People</h1><div className="row"><button type="button" className="b g" onClick={() => setOpen('import')}>Bring in a list</button><button type="button" className="b" onClick={() => setOpen('new')}>Add a person</button></div></div>
      <p className="sub">Everyone who trained with us, joined, or asked about it.</p>
      {said ? <div className="okbox" aria-live="polite">{said}</div> : null}
      <div className="grid">
        <label className="f">Find someone<input className="in" type="search" placeholder="Name, email or phone" value={find} onChange={(e) => { setFind(e.target.value); setPage(0); }} /></label>
        <label className="f">Show<select className="in" value={list} onChange={(e) => { setList(e.target.value); setPage(0); }}>
          <option value="all">Everyone</option><option value="app">In the app</option><option value="notapp">Not in the app</option>
          {d.challenges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          <option value="stopped">No emails from us</option>
          {d.lists.length ? <optgroup label="Lists you brought in">{d.lists.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.people})</option>)}</optgroup> : null}</select></label>
      </div>
      <section className="card scroll">
        <p className="note">{count(d.total)}</p>
        <table className="t cards">
          <thead><tr><th>Person</th><th>Now</th><th>Last thing they did</th><th>Came from</th></tr></thead>
          <tbody>{d.people.map((p) => (
            <tr key={p.key} className="click" tabIndex={0} onClick={() => setOpen(p.key)} onKeyDown={(k) => { if (k.key === 'Enter') setOpen(p.key); }}>
              <td><b>{nameOf(p)}</b><div className="note">{[p.name ? p.email : null, p.phone && !p.email ? showPhone(p.phone) : null].filter(Boolean).join(' · ')}</div></td>
              <td className="end"><span className={`pill${STAGE[p.stage][1]}`}>{STAGE[p.stage][0]}</span>{p.stopped ? <div className="note">{STOPPED[p.stopped] ?? 'No emails from us'}</div> : null}</td>
              <td data-l="Last">{p.last ? <>{p.last.what}<span className="note">, {day(p.last.at)}</span></> : <span className="note">Nothing yet</span>}</td>
              <td data-l="From">{p.from ?? (p.kind ? KIND[p.kind] : <span className="note">Not known</span>)}</td>
            </tr>
          ))}</tbody>
        </table>
        {!d.people.length ? <p className="note">Nobody here.</p> : null}
        {d.total > d.pageSize ? <div className="row"><button type="button" className="b g sm" disabled={!page} onClick={() => setPage(page - 1)}>Back</button><span className="note">{from + 1} to {Math.min(from + d.pageSize, d.total)}</span><button type="button" className="b g sm" disabled={from + d.pageSize >= d.total} onClick={() => setPage(page + 1)}>More</button></div> : null}
      </section>
      {d.lists.length ? (
        <section className="card"><h2>Lists you brought in</h2>
          {d.lists.map((l) => <div key={l.id} className="row sp"><div><b>{l.name}</b><div className="note">{count(l.people)}, {day(l.at)}</div></div><button type="button" className="b g sm" disabled={act.isPending} onClick={() => void undo(l.id, l.name)}>Undo</button></div>)}
        </section>
      ) : null}
      {open === 'import' ? <Import onClose={() => setOpen(null)} onDone={(m) => { setSaid(m); setOpen(null); refresh(); }} />
        : open === 'new' ? <Drawer title="Add a person" onClose={() => setOpen(null)}><PersonForm onSaved={(k) => { refresh(); setOpen(k); }} /></Drawer>
          : open ? <Person key={open} id={open} onClose={() => { setOpen(null); if (linked) go('/people', { replace: true }); }} onChange={refresh} /> : null}
    </>
  );
}

function PersonForm({ p, onSaved }: { p?: CoachPerson; onSaved: (key: string) => void }) {
  const save = useSaveCoachPerson(), [wrong, setWrong] = useState<string | null>(null);
  const [f, setF] = useState<SaveCoachPersonInput>({ ...(p ? { key: p.key } : {}), name: p?.name ?? '', email: p?.email ?? '', phone: p?.phone ? showPhone(p.phone) : '', lang: p?.lang ?? 'en', kind: p?.kind ?? 'asked' });
  const set = (x: Partial<SaveCoachPersonInput>) => { setF({ ...f, ...x }); setWrong(null); };
  return (
    <form onSubmit={async (e) => { e.preventDefault(); try { onSaved((await save.mutateAsync({ data: f })).person.key); } catch (x) { setWrong(errorOf(x)); } }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label className="f">Name<input className="in" maxLength={80} required value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="f">Email<input className="in" type="email" maxLength={200} value={f.email} onChange={(e) => set({ email: e.target.value })} /></label>
      <label className="f">Phone<input className="in" type="tel" maxLength={40} value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
      <label className="f">How we know them<select className="in" value={f.kind} onChange={(e) => set({ kind: e.target.value as SaveCoachPersonInput['kind'] })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="f">Language<select className="in" value={f.lang} onChange={(e) => set({ lang: e.target.value as 'en' })}><option value="en">English</option><option value="ru">Russian</option></select></label>
      {wrong ? <div className="warnbox" role="alert">{wrong}</div> : null}
      <div className="row"><button type="submit" className="b" disabled={save.isPending}>Save</button></div>
    </form>
  );
}

function Person({ id, onClose, onChange }: { id: string; onClose: () => void; onChange: () => void }) {
  const client = useQueryClient(), key = getGetCoachPersonQueryKey({ key: id });
  const q = useGetCoachPerson({ key: id }, { query: { queryKey: key, staleTime: 0 } }), act = useCoachPersonAction(), plan = useCoachFollowUpAction(), d = q.data;
  const [date, setDate] = useState(''), [note, setNote] = useState(''), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), [editing, setEditing] = useState(false);
  if (!d) return <Drawer title="Person" onClose={onClose}><p className="sub">{q.isError ? errorOf(q.error) : 'Loading…'}</p></Drawer>;
  const p = d.person;
  const run = async (action: 'note' | 'removeNote' | 'stop' | 'remove', more: object = {}) => {
    try { const r = await act.mutateAsync({ data: { action, key: id, ...more } }); if (r.detail) client.setQueryData(key, r.detail); onChange(); if (action === 'remove') { onClose(); return; } if (action === 'note') setNote(''); setSaid({ ok: true, text: r.message }); }
    catch (e) { setSaid({ ok: false, text: errorOf(e) }); }
  };
  if (editing) return <Drawer title={nameOf(p)} onClose={() => setEditing(false)}><PersonForm p={p} onSaved={() => { setEditing(false); void client.invalidateQueries({ queryKey: key }); onChange(); }} /></Drawer>;
  return (
    <Drawer title={nameOf(p)} onClose={onClose}>
      <div className="row"><span className={`pill${STAGE[p.stage][1]}`}>{STAGE[p.stage][0]}</span>{p.kind ? <span className="pill">{KIND[p.kind]}</span> : null}{p.stopped ? <span className="pill p-or">{STOPPED[p.stopped] ?? 'No emails from us'}</span> : null}</div>
      <div>{p.email ? <div><a href={`mailto:${p.email}`}>{p.email}</a></div> : null}{p.phone ? <div><a href={`tel:${p.phone}`}>{showPhone(p.phone)}</a></div> : null}<div className="note">{p.lang === 'ru' ? 'Russian' : 'English'}{p.from ? ` · From: ${p.from}` : ''}</div></div>
      <div className="row">
        {p.memberId ? <Link href={`/members?m=${encodeURIComponent(p.memberId)}`} className="b g">Open in Members</Link> : <button type="button" className="b g" onClick={() => setEditing(true)}>Change</button>}
        {p.email && !p.stopped ? <button type="button" className="b g" disabled={act.isPending} onClick={() => { if (window.confirm(`Stop emails to ${nameOf(p)}? This can't be undone here.`)) void run('stop'); }}>Stop emails</button> : null}
        {!p.memberId ? <button type="button" className="b g" disabled={act.isPending} onClick={() => { if (window.confirm(`Remove ${nameOf(p)} and everything we know about them?`)) void run('remove'); }}>Remove</button> : null}
      </div>
      <div aria-live="polite">{said ? <div className={said.ok ? 'okbox' : 'warnbox'}>{said.text}</div> : null}</div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); void run('note', { note }); }}>
        <label className="f">Add a note<textarea className="in" rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="row"><button type="submit" className="b sm" disabled={!note.trim() || act.isPending}>Save the note</button></div>
      </form>
      <form className="card" onSubmit={async (e) => { e.preventDefault(); try { await plan.mutateAsync({ data: { key: id, action: 'plan', date, note } }); setDate(''); setNote(''); setSaid({ ok: true, text: "They'll be in Follow up on that day." }); void client.invalidateQueries({ queryKey: key }); } catch (x) { setSaid({ ok: false, text: errorOf(x) }); } }}>
        <label className="f">Remind me to write on<input className="in" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
        {note.trim() ? <p className="note">What you wrote above becomes the reminder.</p> : null}
        <div className="row"><button type="submit" className="b g sm" disabled={!date || plan.isPending}>Put it in Follow up</button></div>
      </form>
      <section className="card"><h2>What happened</h2>
        {d.history.map((h, i) => (
          <div key={i} className="ppl-h"><span className="note">{day(h.at)}</span><div>{h.kind === 'note' ? <><div style={{ whiteSpace: 'pre-wrap' }}>{h.what}</div><div className="note">Note{h.by ? ` by ${h.by}` : ''} <button type="button" className="b g sm" onClick={() => void run('removeNote', { id: h.noteId! })}>Remove</button></div></> : h.what}</div></div>
        ))}
        {!d.history.length ? <p className="note">Nothing yet.</p> : null}
      </section>
    </Drawer>
  );
}

const COLUMNS: [PeopleColumn, string][] = [['email', 'Email'], ['first', 'First name'], ['last', 'Last name'], ['name', 'Full name'], ['phone', 'Phone'], ['no', 'Said no to emails']];
function Import({ onClose, onDone }: { onClose: () => void; onDone: (message: string) => void }) {
  const go = useImportCoachPeople();
  const [t, setT] = useState<PeopleTable | null>(null), [c, setC] = useState<PeopleColumns | null>(null), [name, setName] = useState(''), [kind, setKind] = useState<ImportCoachPeopleInput['kind'] | ''>(''), [lang, setLang] = useState<'en' | 'ru'>('en');
  const [sum, setSum] = useState<CoachPeopleImport | null>(null), [wrong, setWrong] = useState<string | null>(null);
  useEffect(() => { setSum(null); setWrong(null); }, [t, c, name, kind, lang]);
  const sorted = t && c && c.email >= 0 ? sortPeople(t, c) : null, no = kind === 'no';
  const read = async (file: File | undefined) => {
    if (!file) return;
    if (/\.(xlsx?|numbers|ods)$/i.test(file.name)) { setT(null); setWrong('This is a spreadsheet. Open it and save it as CSV first: in Excel, File, Save As, CSV UTF-8. In Google Sheets, File, Download, Comma-separated values.'); return; }
    if (file.size > 30e6) { setT(null); setWrong('This file is too big. Split it in two.'); return; }
    const x = parsePeopleFile(decodeFile(new Uint8Array(await file.arrayBuffer())));
    setT(x); setC(guessColumns(x)); if (!name) setName(file.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 80));
  };
  const run = async (save: boolean) => {
    if (!sorted || !kind) return;
    try {
      const r = await go.mutateAsync({ data: { name, kind, lang, save, people: no ? [] : sorted.people, no: no ? [...sorted.people.map((p) => p.email), ...sorted.no] : sorted.no } });
      if (save) onDone(no ? `${count(r.no)} won't get emails from us.` : `"${name}" is in: ${count(r.added)} added.`); else setSum(r);
    } catch (e) { setWrong(errorOf(e)); }
  };
  const Line = ({ n, children }: { n: number; children: string }) => (n ? <div className="row sp ppl-l"><span>{children}</span><b>{n.toLocaleString()}</b></div> : null);
  return (
    <Drawer title="Bring in a list" onClose={onClose}>
      <p className="sub">Choose a CSV file from GoHighLevel, gym software or a spreadsheet. Nothing is saved until you've seen the summary.</p>
      <label className="f">File<input className="in" type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv" onChange={(e) => void read(e.target.files?.[0])} /></label>
      {t && c ? <>
        <label className="f">Who are they?<select className="in" value={kind} onChange={(e) => setKind(e.target.value as ImportCoachPeopleInput['kind'])}><option value="" disabled>Choose</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="no">Never email them (unsubscribed, bounced, spam)</option></select></label>
        {!no ? <div className="grid"><label className="f">Name of the list<input className="in" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="f">Language<select className="in" value={lang} onChange={(e) => setLang(e.target.value as 'en')}><option value="en">English</option><option value="ru">Russian</option></select></label></div> : null}
        <details open={c.email < 0}><summary className="note">{t.rows.length.toLocaleString()} rows. Columns: {COLUMNS.filter(([k]) => c[k] >= 0).map(([k]) => t.headers[c[k]]).join(', ') || 'no email column found'}</summary>
          <div className="grid">{COLUMNS.map(([k, label]) => <label key={k} className="f">{label}<select className="in" value={c[k]} onChange={(e) => setC({ ...c, [k]: Number(e.target.value) })}><option value={-1}>Not in the file</option>{t.headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}{t.rows[0]?.[i] ? `: ${t.rows[0][i]!.slice(0, 24)}` : ''}</option>)}</select></label>)}</div></details>
        {sum && sorted ? <section className="card"><h2>{no ? 'Never email' : 'Summary'}</h2>
          {no ? <Line n={sum.no}>Addresses we won't write to</Line> : <>
            <Line n={sum.added}>New people</Line><Line n={sum.filled}>Already here, empty details filled in</Line><Line n={sum.inApp}>Already in the app</Line>
            <Line n={sum.stopped + sum.no}>Left out: said no, or the address stopped working</Line><Line n={sum.dead}>Left out: their mail company doesn't exist</Line></>}
          <Line n={sorted.badEmail}>Left out: not a real address</Line><Line n={sorted.noEmail}>Left out: no email</Line><Line n={sorted.twice}>Twice in the file</Line>
          <div className="row"><button type="button" className="b" disabled={go.isPending || (no ? !sum.no : !(sum.added + sum.filled + sum.no))} onClick={() => void run(true)}>{go.isPending ? 'Saving…' : no ? 'Save' : sum.added ? `Add ${count(sum.added)}` : 'Save'}</button><button type="button" className="b g" onClick={onClose}>Cancel</button></div>
          {!no ? <p className="note">You can undo the whole list later.</p> : null}</section>
          : <div className="row"><button type="button" className="b" disabled={go.isPending || !kind || !sorted || (!no && !name.trim())} onClick={() => void run(false)}>{go.isPending ? 'Checking addresses…' : 'Show the summary'}</button></div>}
      </> : null}
      {wrong ? <div className="warnbox" role="alert">{wrong}</div> : null}
    </Drawer>
  );
}
