/**
 * Workout library review (decision 0040). Every workout loads at once (no "load more"), so search and filters are
 * instant. Source is the colored dot (crossfit.com, your history, coach and drafts); status is the pill. Click a row
 * for the review panel: the original text next to what the planner reads, the text check, an edit box, and Mark
 * reviewed / Hide / Delete. Tick many rows for bulk marks. Keys: J next, K back, R reviewed, H hide, E edit.
 * The planner proposes only Reviewed workouts. "Add a workout" lets the planner read a new text before it is saved.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachLibrary, getGetCoachLibraryQueryKey, useGetCoachLibraryWorkout, getGetCoachLibraryWorkoutQueryKey,
  readCoachLibraryText, saveCoachLibraryWorkout, coachLibraryAction,
  type CoachLibrary, type CoachLibraryItem, type CoachLibraryWorkout, type CoachLibraryReading, type CoachLibraryActionInputAction,
} from '@workspace/api-client-react';
import type { WorkoutTags } from '@workspace/fitness-core';
import { Drawer } from './Shell';
import { plainTags } from './Program';

type Item = CoachLibraryItem;
type Act = CoachLibraryActionInputAction;
type StatusF = 'todo' | 'reviewed' | 'hidden' | 'all';
const STATUS_F: [StatusF, string][] = [['todo', 'Needs review'], ['reviewed', 'Reviewed'], ['hidden', 'Hidden'], ['all', 'All']];
const SOURCES: [Item['source'], string][] = [['cf', 'crossfit.com'], ['mine', 'My history'], ['coach', 'Coach and drafts']];
const KINDS: [Item['kind'] | 'all', string][] = [['all', 'All kinds'], ['girl', 'Girls'], ['hero', 'Heroes'], ['open', 'Open'], ['test', 'Tests and max efforts'], ['lift', 'Lifts'], ['metcon', 'Metcons']];
const KIND_WORD: Record<Item['kind'], string> = { girl: 'Girl', hero: 'Hero', open: 'Open', test: 'Test', lift: 'Lift', metcon: 'Metcon' };
const STATUS_WORD = { todo: 'Needs review', reviewed: 'Reviewed', hidden: 'Hidden' } as const;
const SORTS = [['new', 'Newest first'], ['old', 'Oldest first'], ['name', 'Name'], ['done', 'Done most']] as const;
type Sort = (typeof SORTS)[number][0];
const ROW = 56;
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? (e instanceof Error && e.message ? e.message : fallback);
const dateWithYear = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const cfLink = (d: string) => `https://www.crossfit.com/workout/${d.slice(0, 4)}/${d.slice(5, 7)}/${d.slice(8, 10)}`;
const lineList = (t: string) => t.split('\n').map((l) => l.trim()).filter(Boolean);
const typing = (e: KeyboardEvent | ReactKeyboardEvent) => { const t = e.target as HTMLElement; return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable; };

/** Marks many at once; the list updates right away, then reloads. */
export function useLibraryAct() {
  const qc = useQueryClient();
  return async (ids: string[], action: Act) => {
    const r = await coachLibraryAction({ ids, action });
    const to = action === 'review' ? 'reviewed' : action === 'hide' ? 'hidden' : action === 'delete' ? null : 'todo';
    qc.setQueryData<CoachLibrary>(getGetCoachLibraryQueryKey(), (old) => old && {
      workouts: to === null ? old.workouts : old.workouts.map((w) => (ids.includes(w.id) ? { ...w, status: to, ...(to === 'reviewed' ? { reference: false } : {}) } : w)),
    });
    void qc.invalidateQueries({ queryKey: getGetCoachLibraryQueryKey() });
    for (const id of ids.slice(0, 20)) void qc.invalidateQueries({ queryKey: getGetCoachLibraryWorkoutQueryKey({ id }) });
    void qc.invalidateQueries({ queryKey: ['cxprog'] });
    return r;
  };
}

export default function Library() {
  const q = useGetCoachLibrary({ query: { queryKey: getGetCoachLibraryQueryKey(), staleTime: 60000 } });
  const all = (q.data as CoachLibrary | undefined)?.workouts;
  const act = useLibraryAct();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<StatusF>('todo');
  const [sources, setSources] = useState<Set<Item['source']>>(new Set(['cf', 'mine', 'coach']));
  const [check, setCheck] = useState<'any' | 'differs' | 'match'>('any');
  const [kind, setKind] = useState<Item['kind'] | 'all'>('all');
  const [use, setUse] = useState<'any' | 'plan' | 'reference'>('plan');
  const [sort, setSort] = useState<Sort>('new');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [cur, setCur] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const list = useMemo(() => {
    if (!all) return [];
    const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const out = all.filter((w) => (status === 'all' || w.status === status) && sources.has(w.source)
      && (check === 'any' || w.check === check) && (kind === 'all' || w.kind === kind)
      && (use === 'any' || (use === 'reference') === w.reference)
      && (!words.length || words.every((t) => `${w.name ?? ''} ${w.text}`.toLowerCase().includes(t))));
    const by = { new: (a: Item, b: Item) => b.date.localeCompare(a.date), old: (a: Item, b: Item) => a.date.localeCompare(b.date),
      name: (a: Item, b: Item) => (a.name ?? a.text).localeCompare(b.name ?? b.text), done: (a: Item, b: Item) => b.done - a.done || b.date.localeCompare(a.date) }[sort];
    return out.sort(by);
  }, [all, text, status, sources, check, kind, use, sort]);

  // Keep the selection to what is shown, so "Mark reviewed" never touches rows the coach can't see.
  useEffect(() => { setSel((s) => { const shown = new Set(list.map((w) => w.id)); const n = new Set([...s].filter((id) => shown.has(id))); return n.size === s.size ? s : n; }); }, [list]);

  const idx = cur ? list.findIndex((w) => w.id === cur) : -1;
  const step = (d: number) => { const i = Math.min(list.length - 1, Math.max(0, (idx < 0 ? -1 : idx) + d)); if (list[i]) setCur(list[i]!.id); };
  /** After a mark on the open workout, move to the next one in the list (it may leave the filtered list). */
  const markCurrent = async (action: Act) => {
    if (!cur) return;
    const next = list[idx + 1]?.id ?? list[idx - 1]?.id ?? null;
    setBusy(true); setMsg(null);
    try {
      const r = await act([cur], action);
      if (action === 'delete' && r.kept) setMsg({ ok: false, text: 'Not deleted: someone has done or planned it. Hide it instead.' });
      else setCur(next);
    } catch (e) { setMsg({ ok: false, text: errText(e, "That change couldn't be saved.") }); } finally { setBusy(false); }
  };
  const bulk = async (action: Act) => {
    const ids = [...sel];
    if (!ids.length) return;
    if (action === 'delete' && !window.confirm(`Delete ${ids.length} workout${ids.length === 1 ? '' : 's'}? Only the ones nobody has done or planned are deleted.`)) return;
    setBusy(true); setMsg(null);
    try {
      const r = await act(ids, action);
      const word = { review: 'marked Reviewed', unreview: 'set to Needs review', hide: 'hidden', unhide: 'shown again', delete: 'deleted' }[action];
      setMsg({ ok: true, text: `${r.changed} ${word}.${r.kept ? ` ${r.kept} kept: someone has done or planned them (hide those instead).` : ''}` });
      setSel(new Set());
    } catch (e) { setMsg({ ok: false, text: errText(e, "That change couldn't be saved.") }); } finally { setBusy(false); }
  };

  // Keys: J next, K back, R reviewed, H hide, E edit (when no field has focus).
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey || adding) return;
    const k = e.key.toLowerCase();
    if (k === 'j') { e.preventDefault(); step(1); } else if (k === 'k') { e.preventDefault(); step(-1); }
    else if (k === 'r' && cur && !busy) { e.preventDefault(); void markCurrent('review'); }
    else if (k === 'h' && cur && !busy) { e.preventDefault(); void markCurrent('hide'); }
    else if (k === 'e' && cur) { e.preventDefault(); document.getElementById('lb-edit')?.focus(); }
  };
  useEffect(() => { const h = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  if (!all) return <p className="sub">{q.isError ? `Couldn't load the library. ${errText(q.error, '')}` : 'Loading the library…'}</p>;
  const n = (s: Item['status']) => all.filter((w) => w.status === s).length;
  const allShownSelected = list.length > 0 && sel.size === list.length;
  return (
    <>
      <div className="row sp">
        <p className="sub" style={{ margin: 0 }}>Review every workout once. The planner only proposes workouts marked Reviewed.</p>
        <button className="b sm" type="button" onClick={() => setAdding(true)}>Add a workout</button>
      </div>
      <div className="kpi">
        <div><b>{all.length.toLocaleString()}</b><span className="sub">workouts in the library</span></div>
        <div><b>{n('reviewed').toLocaleString()}</b><span className="sub">Reviewed (the planner uses these)</span></div>
        <div><b>{n('todo').toLocaleString()}</b><span className="sub">Need review</span></div>
        <div><b>{n('hidden').toLocaleString()}</b><span className="sub">Hidden</span></div>
      </div>
      <div className="lb-filters">
        <input className="in" style={{ width: 240 }} placeholder="Search names and text" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search" />
        <div className="tabs" role="group" aria-label="Source">
          {SOURCES.map(([s, label]) => (
            <button key={s} type="button" aria-pressed={sources.has(s)} className={`lb-src-btn ${s}`}
              onClick={() => setSources((cur) => { const n = new Set(cur); if (n.has(s)) n.delete(s); else n.add(s); return n.size ? n : new Set([s]); })}>
              <span className={`lb-dot ${s}`} /> {label}
            </button>
          ))}
        </div>
        <div className="tabs" role="group" aria-label="Status">{STATUS_F.map(([s, label]) => <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>{label}</button>)}</div>
        <select className="in lb-sel" value={check} onChange={(e) => setCheck(e.target.value as typeof check)} aria-label="Text check">
          <option value="any">Any text check</option><option value="differs">Differs from original</option><option value="match">Matches original</option>
        </select>
        <select className="in lb-sel" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Kind">{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className="in lb-sel" value={use} onChange={(e) => setUse(e.target.value as typeof use)} aria-label="Use">
          <option value="any">Plannable and reference</option><option value="plan">Can be planned</option><option value="reference">Reference only</option>
        </select>
        <select className="in lb-sel" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      <div className="row sp lb-bulk">
        <span className="note"><b>{list.length.toLocaleString()}</b> match · all shown, no "load more"</span>
        {sel.size ? (
          <div className="row">
            <b>{sel.size.toLocaleString()} selected</b>
            <button className="b t sm" type="button" disabled={busy} onClick={() => bulk('review')}>✓ Mark reviewed</button>
            <button className="b g sm" type="button" disabled={busy} onClick={() => bulk('unreview')}>Needs review</button>
            <button className="b g sm" type="button" disabled={busy} onClick={() => bulk('hide')}>Hide</button>
            {status === 'hidden' || status === 'all' ? <button className="b g sm" type="button" disabled={busy} onClick={() => bulk('unhide')}>Show again</button> : null}
            <button className="b g sm" type="button" disabled={busy} onClick={() => bulk('delete')}>Delete unused</button>
            <button className="b g sm" type="button" onClick={() => setSel(new Set())}>Clear</button>
          </div>
        ) : list.length ? <button className="b g sm" type="button" onClick={() => setSel(new Set(list.map((w) => w.id)))}>Select all {list.length.toLocaleString()} matching</button> : null}
      </div>
      {msg ? <div className={msg.ok ? 'okbox' : 'warnbox'} role="status">{msg.text}</div> : null}
      <div className={`lb-split${cur ? ' open' : ''}`}>
        <Rows list={list} cur={cur} sel={sel} allSelected={allShownSelected}
          onOpen={(id) => { setCur(id); setMsg(null); }}
          onTick={(id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
          onTickAll={() => setSel(allShownSelected ? new Set() : new Set(list.map((w) => w.id)))} />
        {cur ? (
          <aside className="lb-panel card" aria-label="Review">
            <ReviewPanel id={cur} busy={busy} onMark={markCurrent} onClose={() => setCur(null)} onSaved={(id) => setCur(id)} />
            <p className="note">Keys: J next, K back, R reviewed, H hide, E edit. Delete only for workouts nobody has done or planned; anything with results can be hidden.</p>
          </aside>
        ) : null}
      </div>
      {adding ? <AddWorkout onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); setStatus('all'); setCur(id); }} /> : null}
    </>
  );
}

/** The list, windowed: only the rows in view are drawn, so thousands stay fast. */
function Rows({ list, cur, sel, allSelected, onOpen, onTick, onTickAll }: {
  list: Item[]; cur: string | null; sel: Set<string>; allSelected: boolean; onOpen: (id: string) => void; onTick: (id: string) => void; onTickAll: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [height, setHeight] = useState(640);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.clientHeight)); ro.observe(el); return () => ro.disconnect();
  }, []);
  // Keep the open workout in view when J/K move past the edge.
  useEffect(() => {
    const el = box.current; const i = cur ? list.findIndex((w) => w.id === cur) : -1;
    if (!el || i < 0) return;
    if (i * ROW < el.scrollTop) el.scrollTop = i * ROW;
    else if ((i + 1) * ROW > el.scrollTop + el.clientHeight) el.scrollTop = (i + 1) * ROW - el.clientHeight;
  }, [cur, list]);
  const first = Math.max(0, Math.floor(top / ROW) - 8);
  const last = Math.min(list.length, Math.ceil((top + height) / ROW) + 8);
  return (
    <div className="lb-list card">
      <div className="lb-row lb-head" role="row">
        <span><input type="checkbox" checked={allSelected} onChange={onTickAll} aria-label="Select all shown" /></span>
        <span>Status</span><span>Workout (as the original says it)</span><span>Kind</span><span>Text check</span><span>Done</span><span>From</span>
      </div>
      <div className="lb-scroll" ref={box} onScroll={(e) => setTop((e.target as HTMLDivElement).scrollTop)}>
        {!list.length ? <p className="note" style={{ padding: 16 }}>Nothing matches these filters.</p> : null}
        <div style={{ height: list.length * ROW, position: 'relative' }}>
          {list.slice(first, last).map((w, k) => (
            <div key={w.id} role="row" className={`lb-row${w.id === cur ? ' cur' : ''}${sel.has(w.id) ? ' sel' : ''}`} style={{ position: 'absolute', top: (first + k) * ROW, left: 0, right: 0 }}
              onClick={() => onOpen(w.id)}>
              <span onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(w.id)} onChange={() => onTick(w.id)} aria-label={`Select ${w.name ?? 'workout'}`} /></span>
              <span><span className={`lb-st ${w.status}`}>{STATUS_WORD[w.status]}</span></span>
              <span className="lb-name">
                <b><span className={`lb-dot ${w.source}`} /> {w.name ?? (lineList(w.text)[0] || 'Workout')}{w.edited ? <span className="note"> · edited</span> : null}{w.draft ? <span className="note"> · draft</span> : null}{w.reference ? <span className="note"> · reference only</span> : null}</b>
                <span className="note">{lineList(w.text).filter((l, i) => !(i === 0 && (!w.name || l === w.name))).slice(0, 3).join(' · ')}</span>
              </span>
              <span className="note">{KIND_WORD[w.kind]}</span>
              <span>{w.check === 'differs' ? <span className="lb-diff">⚠ Differs</span> : w.check === 'match' ? <span className="lb-ok">✓ Matches</span> : <span className="note">–</span>}</span>
              <span className="note">{w.done ? `${w.done}×` : '–'}</span>
              <span className="note">{dateWithYear(w.date)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  const [head, ...rest] = lines;
  return <div className="lb-lines"><div>{head}</div>{rest.map((l, i) => <div key={i}>{l}</div>)}</div>;
}

function Reading({ r, title }: { r: { male: string[]; female: string[] }; title: string }) {
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const differ = r.male.join('\n') !== r.female.join('\n');
  return (
    <div className="lb-box">
      <div className="row sp"><b>{title}</b>{differ ? <div className="tabs lb-mini" role="group" aria-label="Loads for">
        <button type="button" aria-pressed={sex === 'male'} onClick={() => setSex('male')}>Men</button>
        <button type="button" aria-pressed={sex === 'female'} onClick={() => setSex('female')}>Women</button></div> : null}</div>
      <Lines lines={r[sex]} />
    </div>
  );
}

function CheckLine({ check, missing }: { check: 'match' | 'differs' | null; missing: number[] }) {
  if (check === 'match') return <div className="lb-ok">✓ Every number in the text is in what the planner reads.</div>;
  if (check === 'differs') return <div className="lb-diff">⚠ Not in what the planner reads: {missing.join(', ') || 'some numbers'}. Fix the text so it reads one movement per line, or hide it.</div>;
  return null;
}

/** The review panel: original next to the planner's reading, edit, mark. Also used from Program for a draft. */
export function ReviewPanel({ id, busy, onMark, onClose, onSaved }: {
  id: string; busy?: boolean; onMark: (a: Act) => void | Promise<void>; onClose?: () => void; onSaved?: (id: string) => void;
}) {
  const qc = useQueryClient();
  const q = useGetCoachLibraryWorkout({ id }, { query: { queryKey: getGetCoachLibraryWorkoutQueryKey({ id }) } });
  const w = q.data as CoachLibraryWorkout | undefined;
  const [edit, setEdit] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState<CoachLibraryReading | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setEdit(w?.text ?? ''); setName(w?.name ?? ''); setPreview(null); setErr(null); }, [w?.id, w?.text, w?.name]);
  if (!w) return <p className="note">{q.isError ? `Couldn't load it. ${errText(q.error, '')}` : 'Loading…'}</p>;
  const changed = edit.trim() !== w.text.trim() || (name.trim() || null) !== (w.name ?? null);
  const readAgain = async () => {
    setErr(null);
    try { setPreview(await readCoachLibraryText({ text: edit })); } catch (e) { setErr(errText(e, "Couldn't read it.")); }
  };
  const save = async (review: boolean) => {
    setSaving(true); setErr(null);
    try {
      const r = await saveCoachLibraryWorkout({ id: w.id, text: edit, review, ...((name.trim() || null) !== (w.name ?? null) ? { name: name.trim() || null } : {}) });
      qc.setQueryData(getGetCoachLibraryWorkoutQueryKey({ id: w.id }), r);
      void qc.invalidateQueries({ queryKey: getGetCoachLibraryQueryKey() });
      void qc.invalidateQueries({ queryKey: ['cxprog'] });
      setPreview(null);
      onSaved?.(r.id);
    } catch (e) { setErr(errText(e, "Couldn't save it.")); } finally { setSaving(false); }
  };
  const original = w.source === 'cf' ? (w.publishedText ?? w.text) : w.text;
  const edited = w.source === 'cf' && w.publishedText != null && w.publishedText.trim() !== w.text.trim();
  const src = SOURCES.find(([s]) => s === w.source)![1];
  return (
    <div className="lb-review">
      <div className="row sp">
        <div>
          <h2>{w.title}</h2>
          <div className="note"><span className={`lb-dot ${w.source}`} /> {w.draft ? 'Planner draft' : src}{w.dates.length ? ` · ${dateWithYear(w.dates[0]!)}${w.dates.length > 1 ? ` (+${w.dates.length - 1} more)` : ''}` : ''} · {KIND_WORD[w.kind]}</div>
        </div>
        <div className="row"><span className={`lb-st ${w.status}`}>{STATUS_WORD[w.status]}</span>{onClose ? <button className="b g sm" type="button" onClick={onClose} aria-label="Close">✕</button> : null}</div>
      </div>
      {w.reference ? <div className="note">Reference only{w.reason ? ` (${w.reason})` : ''}: the planner doesn't propose it. Marking it Reviewed lets the planner use it.</div> : null}
      <div className="note">{w.results ? `Done ${w.results} time${w.results === 1 ? '' : 's'}` : 'Nobody has done it yet'}{w.plannedDays ? ` · on ${w.plannedDays} planned day${w.plannedDays === 1 ? '' : 's'}` : ''}.</div>
      <div className="lb-two">
        <div className="lb-box">
          <b>{edited ? 'Original text (crossfit.com)' : 'Original text'}</b>
          <pre className="lb-pre">{original || '(no text)'}</pre>
          {w.source === 'cf' && w.dates[0] ? <a className="note" href={cfLink(w.dates[0])} target="_blank" rel="noreferrer">Open the day on crossfit.com</a> : null}
          {edited ? <><b>Your edit</b><pre className="lb-pre">{w.text}</pre></> : null}
        </div>
        {preview?.reading ? <Reading r={preview.reading} title="What the planner reads (your edit, not saved)" /> : <Reading r={w.reading} title="What the planner reads" />}
      </div>
      {preview ? (
        <>
          {preview.problem ? <div className="warnbox">{preview.problem}</div> : null}
          <CheckLine check={preview.check} missing={preview.missing} />
          {preview.tags ? <div className="note">{plainTags(preview.tags as unknown as WorkoutTags)}</div> : null}
        </>
      ) : (
        <>
          <CheckLine check={w.check} missing={w.missing} />
          <div className="note">{plainTags(w.tags as unknown as WorkoutTags)}</div>
        </>
      )}
      <label className="f">Edit the text (one movement per line)
        <textarea id="lb-edit" className="in lb-ta" rows={Math.min(14, Math.max(5, edit.split('\n').length + 1))} value={edit} onChange={(e) => { setEdit(e.target.value); setPreview(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur(); }} />
      </label>
      <label className="f">Name (optional)<input className="in" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Fran" /></label>
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      <div className="row">
        {changed ? (
          <>
            <button className="b g sm" type="button" disabled={saving} onClick={readAgain}>Read it again</button>
            <button className="b t sm" type="button" disabled={saving} onClick={() => save(true)}>✓ Save and mark reviewed</button>
            <button className="b g sm" type="button" disabled={saving} onClick={() => save(false)}>Save only</button>
            <button className="b g sm" type="button" disabled={saving} onClick={() => { setEdit(w.text); setName(w.name ?? ''); setPreview(null); }}>Undo changes</button>
          </>
        ) : (
          <>
            {w.status !== 'reviewed' ? <button className="b t sm" type="button" disabled={busy} onClick={() => onMark('review')}>✓ Mark reviewed</button>
              : <button className="b g sm" type="button" disabled={busy} onClick={() => onMark('unreview')}>Needs review</button>}
            {w.status === 'hidden' ? <button className="b g sm" type="button" disabled={busy} onClick={() => onMark('unhide')}>Show again</button>
              : <button className="b g sm" type="button" disabled={busy} onClick={() => onMark('hide')}>Hide</button>}
            <button className="b g sm" type="button" disabled={busy || !w.canDelete} title={w.canDelete ? undefined : 'Someone has done or planned it: hide it instead'}
              onClick={() => { if (window.confirm('Delete this workout?')) void onMark('delete'); }}>Delete</button>
          </>
        )}
      </div>
    </div>
  );
}

/** Add a workout: write it, let the planner read it, then save (and mark it Reviewed if the reading is right). */
function AddWorkout({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [preview, setPreview] = useState<CoachLibraryReading | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const read = async () => {
    setErr(null);
    try { setPreview(await readCoachLibraryText({ text })); } catch (e) { setErr(errText(e, "Couldn't read it.")); }
  };
  const save = async (review: boolean) => {
    setSaving(true); setErr(null);
    try {
      const r = await saveCoachLibraryWorkout({ text, review, name: name.trim() || null });
      await qc.invalidateQueries({ queryKey: getGetCoachLibraryQueryKey() });
      onSaved(r.id);
    } catch (e) { setErr(errText(e, "Couldn't save it.")); } finally { setSaving(false); }
  };
  return (
    <Drawer title="Add a workout" onClose={onClose}>
      <div className="card">
        <p className="note">Write it like the main site: the format on the first line, then one movement per line with reps and loads (men/women).</p>
        <label className="f">The workout
          <textarea className="in lb-ta" rows={8} value={text} autoFocus onChange={(e) => { setText(e.target.value); setPreview(null); }}
            placeholder={'3 rounds for time of:\nRun, 400 m\n21 Kettlebell swings, 53/35 lb\n12 Pull-ups'} />
        </label>
        <label className="f">Name (optional)<input className="in" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Helen" /></label>
        <div className="row"><button className="b sm" type="button" disabled={!text.trim()} onClick={read}>Have the planner read it</button></div>
      </div>
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      {preview ? (
        <div className="card">
          <h2>{preview.reading ? (name.trim() || preview.title) : 'Could not read it'}</h2>
          {preview.problem ? <div className="warnbox">{preview.problem}</div> : null}
          {preview.reading ? (
            <>
              <Reading r={preview.reading} title="What the planner reads" />
              {preview.tags ? <div className="note"><b>Buckets:</b> {plainTags(preview.tags as unknown as WorkoutTags)}</div> : null}
              <CheckLine check={preview.check} missing={preview.missing} />
              <p className="note">If this is right, save it as Reviewed and the planner can propose it. If not, change the text and read it again.</p>
              <div className="row">
                <button className="b t sm" type="button" disabled={saving || !preview.ok} onClick={() => save(true)}>✓ Save and mark reviewed</button>
                <button className="b g sm" type="button" disabled={saving || !preview.ok} onClick={() => save(false)}>Save, review later</button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </Drawer>
  );
}
