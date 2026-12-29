/**
 * Movements (decision 0050): every movement the app knows, as a list or a grid of clips. Coming up in the plan without a
 * clip is on top; clips linked to nothing have their own filter. The head coach adds a movement, or changes its name,
 * spellings, type, equipment and what the planner needs to know about it.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachMovements, getGetCoachMovementsQueryKey, useGetCoachDemos, getGetCoachDemosQueryKey, getGetMovementCatalogQueryKey, useCoachMovementSave, useCoachMovementDelete, useCoachDemoAction,
  type CoachDemos, type CoachMovements, type CoachMovement, type CoachMovementFamily, type CoachMovementInput, type CoachMovementResult,
} from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';
import { ClipCard, ClipPanel, errText, type Clip, type ClipEdit } from './Clips';
import { Drawer } from './Shell';
import { shortDay } from './format';

const FILTERS = ['All movements', 'In the plan', 'No clip', 'Clips with no movement', 'Hidden clips'] as const;
type Filter = (typeof FILTERS)[number];
const TYPES: Record<string, string> = { G: 'Gymnastics', W: 'Weightlifting', M: 'Monostructural' };
const UNITS: [string, string][] = [['reps', 'Reps'], ['time', 'Time'], ['distance', 'Distance'], ['calories', 'Calories'], ['distance-or-calories', 'Distance or calories']];
const EQUIP: Record<string, string> = { bodyweight: 'None (bodyweight)', medball: 'Med ball', bar: 'Pull-up bar', ghd: 'GHD', 'air-bike': 'Air bike', 'bike-erg': 'BikeErg', 'ski-erg': 'SkiErg', 'jump-rope': 'Jump rope', 'p-bars': 'Parallel bars', wall: 'Wall space', none: 'None' };
const equip = (k: string) => EQUIP[k] ?? k[0]!.toUpperCase() + k.slice(1);
const VIEW_KEY = 'cx.movements.view';
const PAGE = 60;

export default function MovementsScreen() {
  const me = useMe();
  const head = !!me?.user.isCoach;
  const date = localToday();
  const mq = useGetCoachMovements({ date }, { query: { queryKey: getGetCoachMovementsQueryKey({ date }) } });
  const cq = useGetCoachDemos({ date }, { query: { queryKey: getGetCoachDemosQueryKey({ date }) } });
  const d = mq.data as CoachMovements | undefined, c = cq.data as CoachDemos | undefined;
  const [filter, setFilter] = useState<Filter>('All movements');
  const [type, setType] = useState('');
  const [text, setText] = useState('');
  const [view, setView] = useState<'list' | 'grid'>(() => (localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'));
  const [allGaps, setAllGaps] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [edit, setEdit] = useState<CoachMovement | 'new' | null>(null);
  const [clipEdit, setClipEdit] = useState<ClipEdit | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const clips = useMemo(() => new Map((c?.clips ?? []).map((x) => [x.slug, x])), [c]);
  const fams = useMemo(() => new Map((d?.families ?? []).map((f) => [f.id, f])), [d]);
  if (!d || !c) return <p className="sub">{mq.isError || cq.isError ? "Couldn't load the movements." : 'Loading…'}</p>;

  const pick = (v: 'list' | 'grid') => { localStorage.setItem(VIEW_KEY, v); setView(v); };
  const show = (f: Filter) => { setFilter(f); setShown(PAGE); };
  const words = text.trim().toLowerCase();
  const loose = c.clips.filter((x) => !x.key && !x.hidden), hidden = c.clips.filter((x) => x.hidden);
  const clipView = filter === 'Clips with no movement' ? loose : filter === 'Hidden clips' ? hidden : null;
  const rows = d.movements.filter((m) => (filter === 'In the plan' ? !!m.next : filter === 'No clip' ? !m.clip : true) && (!type || m.modality === type)
    && (!words || `${m.name} ${fams.get(m.familyId)?.name ?? ''} ${fams.get(m.familyId)?.spellings.join(' ') ?? ''}`.toLowerCase().includes(words)));
  const gaps = allGaps ? c.gaps : c.gaps.slice(0, 6);
  const canUpload = head && c.uploadsReady;

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <div><h1>Movements</h1><p className="sub" style={{ margin: '6px 0 0' }}>Every movement the app knows: its name, spellings, how it's counted, what the planner needs to know, and its demo clip.</p></div>
        {head ? <button className="b" type="button" onClick={() => { setSaved(null); setEdit('new'); }}>Add a movement</button> : null}
      </div>
      {saved ? <div className="okbox" role="status">{saved}</div> : null}
      <div className="kpi">
        <div><b>{d.movements.length}</b><span className="sub">movements and versions, from {d.families.length} base movements</span></div>
        <div><b>{d.movements.filter((m) => m.clip).length}</b><span className="sub">have a demo clip</span></div>
        <div><b>{c.gaps.length}</b><span className="sub">coming up in the next 2 weeks with no clip</span></div>
        <div><b>{loose.length}</b><span className="sub">clips with no movement</span></div>
      </div>
      {!c.uploadsReady ? <div className="warnbox">Uploads aren't set up on this server (the R2 secrets or MEDIA_BASE_URL are missing), so clips can be re-linked and hidden but not added or replaced.</div> : null}
      {c.gaps.length ? (
        <section className="card">
          <div className="row sp"><h2>No clip yet, coming up in the plan</h2>{canUpload ? <button className="b g sm" type="button" onClick={() => setClipEdit({ mode: 'add' })}>Add a clip</button> : null}</div>
          <div className="dm-gaps">
            {gaps.map((g) => (
              <div key={g.key} className="pm">
                <span><b>{g.name}</b> <span className="note">· {g.dates.map(shortDay).join(', ')}</span></span>
                {canUpload ? <button className="b g sm" type="button" aria-label={`Upload a clip for ${g.name}`} onClick={() => setClipEdit({ mode: 'add', key: g.key })}>Upload a clip</button> : null}
              </div>
            ))}
          </div>
          <div className="row sp">
            <span className="note">Running, rowing, biking, skiing and swimming are left out.</span>
            {c.gaps.length > 6 ? <button className="b g sm" type="button" onClick={() => setAllGaps(!allGaps)}>{allGaps ? 'Show fewer' : `Show all ${c.gaps.length}`}</button> : null}
          </div>
        </section>
      ) : null}
      <div className="row">
        <div className="tabs" role="group" aria-label="Show">{FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => show(f)}>{f}</button>)}</div>
        {!clipView ? (
          <>
            <select className="in mv-type" aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); setShown(PAGE); }}><option value="">All types</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <div className="tabs" role="group" aria-label="View"><button type="button" aria-pressed={view === 'list'} onClick={() => pick('list')}>List</button><button type="button" aria-pressed={view === 'grid'} onClick={() => pick('grid')}>Grid</button></div>
          </>
        ) : null}
        <input className="in mv-find" placeholder={clipView ? 'Find a clip' : 'Find a movement or spelling'} aria-label={clipView ? 'Find a clip' : 'Find a movement'} value={text} onChange={(e) => { setText(e.target.value); setShown(PAGE); }} />
      </div>
      {clipView ? (
        <ClipGrid clips={clipView.filter((x) => !words || x.title.toLowerCase().includes(words))} head={head} onEdit={(clip) => setClipEdit({ mode: 'edit', clip })} />
      ) : !rows.length ? <p className="sub">No movements here.{head && words ? ' If the app should know it, use "Add a movement".' : ''}</p> : view === 'list' ? (
        <div className="card scroll" style={{ padding: '4px 10px' }}>
          <table className="t mv-t cards">
            <thead><tr><th>Clip</th><th>Movement</th><th>Type</th><th>Counted in</th><th>Workouts</th><th>Next in plan</th><th><span className="mv-sr">Edit</span></th></tr></thead>
            <tbody>{rows.slice(0, shown).map((m) => {
              const f = fams.get(m.familyId)!, clip = m.clip ? clips.get(m.clip) : undefined;
              return (
                <tr key={m.key}>
                  <td>{clip?.poster ? <img className="mv-thumb" src={clip.poster} alt="" loading="lazy" /> : <span className={`mv-thumb ${clip ? 'has' : 'no'}`}>{clip ? '▶' : 'no clip'}</span>}</td>
                  <td><b>{m.name}</b><div className="note">{[m.key !== f.id && f.name !== m.name ? `Version of ${f.name}` : '', f.own ? 'Added by the coach' : '', f.spellings.length ? `Also reads: ${f.spellings.join(', ')}` : ''].filter(Boolean).join(' · ')}</div></td>
                  <td>{TYPES[m.modality]}</td><td>{UNITS.find(([k]) => k === m.unit)?.[1]}</td><td data-l="Workouts">{m.workouts || '–'}</td><td data-l="Next">{m.next ? shortDay(m.next) : '–'}</td>
                  <td className="end" style={{ textAlign: 'right' }}><button className="b g sm" type="button" aria-label={`${head ? 'Edit' : 'Open'} ${m.name}`} onClick={() => { setSaved(null); setEdit(m); }}>{head ? 'Edit' : 'Open'}</button></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : (
        <div className="dm-grid">{rows.slice(0, shown).map((m) => <MovementCard key={m.key} m={m} clip={m.clip ? clips.get(m.clip) : undefined} head={head} onEdit={() => { setSaved(null); setEdit(m); }} onUpload={canUpload ? () => setClipEdit({ mode: 'add', key: m.key }) : undefined} />)}</div>
      )}
      {!clipView && rows.length > shown ? <div className="row"><button className="b g" type="button" onClick={() => setShown(shown + PAGE * 2)}>Show more ({rows.length - shown} left)</button></div> : null}
      {edit ? (
        <MovementPanel key={edit === 'new' ? 'new' : edit.key} row={edit === 'new' ? null : edit} d={d} demos={c} head={head} onClose={() => setEdit(null)} onSaved={(msg) => { setSaved(msg); setEdit(null); }}
          onClip={(e) => { setEdit(null); setClipEdit(e); }} />
      ) : null}
      {clipEdit ? <ClipPanel edit={clipEdit} movements={c.movements} clips={c.clips} uploadsReady={c.uploadsReady} onClose={() => setClipEdit(null)} /> : null}
    </div>
  );
}

function ClipGrid({ clips, head, onEdit }: { clips: Clip[]; head: boolean; onEdit: (c: Clip) => void }) {
  if (!clips.length) return <p className="sub">No clips here.</p>;
  return <div className="dm-grid">{clips.map((c) => <ClipCard key={c.slug} c={c} onEdit={head ? () => onEdit(c) : undefined} />)}</div>;
}

function MovementCard({ m, clip, head, onEdit, onUpload }: { m: CoachMovement; clip?: Clip; head: boolean; onEdit: () => void; onUpload?: () => void }) {
  const [play, setPlay] = useState(false);
  return (
    <article className="dm-card">
      <div className="dm-media">
        {play && clip?.video ? <video src={clip.video} poster={clip.poster ?? undefined} controls autoPlay muted loop playsInline />
          : clip?.poster ? <button type="button" className="dm-play" onClick={() => setPlay(true)} aria-label={`Play ${m.name}`}><img src={clip.poster} alt="" loading="lazy" /><span>▶</span></button>
          : <div className="dm-none note">{clip ? 'No preview (MEDIA_BASE_URL not set)' : onUpload ? <button className="b g sm" type="button" aria-label={`Upload a clip for ${m.name}`} onClick={onUpload}>Upload a clip</button> : 'No clip'}</div>}
      </div>
      <div className="dm-body">
        <b>{m.name}</b>
        <span className="note">{TYPES[m.modality]} · {m.workouts} workout{m.workouts === 1 ? '' : 's'}</span>
        <div className="row sp"><span className="note">{m.next ? `Next: ${shortDay(m.next)}` : 'Not in the plan'}</span><button className="b g sm" type="button" aria-label={`${head ? 'Edit' : 'Open'} ${m.name}`} onClick={onEdit}>{head ? 'Edit' : 'Open'}</button></div>
      </div>
    </article>
  );
}

const blank = (): CoachMovementFamily => ({
  id: '', name: '', own: true, fixedName: false, modality: 'G', pattern: '', unit: 'reps', implements: ['bodyweight'], spellings: [], instructions: null, skill: 'low', impact: 'low',
  secPerRep: null, secPerMeter: null, secPerCalorie: null, easy: false, occasional: false, overhead: false, dumbbells: null, extra: [], warmUp: [], easier: [], harder: [], homeKey: null, homeTimes: null, homeRules: null,
});
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** A version's panel keeps the settings it shares with its base movement folded away, so its own clip isn't mixed up with them. */
function SharedPart({ name, children }: { name: string | null; children: ReactNode }) {
  if (!name) return <>{children}</>;
  return (
    <details className="card">
      <summary><b>Settings for {name} and all its versions</b><div className="note">Shared: a change here changes every {name}, with a barbell, dumbbell or anything else.</div></summary>
      <div className="mv-shared">{children}</div>
    </details>
  );
}

function MovementPanel({ row, d, demos, head, onClose, onSaved, onClip }: {
  row: CoachMovement | null; d: CoachMovements; demos: CoachDemos; head: boolean; onClose: () => void; onSaved: (msg: string) => void; onClip: (e: ClipEdit) => void;
}) {
  const qc = useQueryClient();
  const saveIt = useCoachMovementSave(), del = useCoachMovementDelete(), clipAct = useCoachDemoAction();
  const [start] = useState(() => (row ? d.families.find((f) => f.id === row.familyId)! : blank())); // as opened: the list may reload while the panel closes
  const [f, setF] = useState<CoachMovementFamily>(start);
  const [warm, setWarm] = useState<string[]>(start.warmUp.length ? start.warmUp.map((w) => w.text) : ['']);
  const [easier, setEasier] = useState(start.easier.join('\n')), [harder, setHarder] = useState(start.harder.join('\n'));
  const [spelling, setSpelling] = useState('');
  const [home, setHome] = useState<string>(start.homeRules ? 'keep' : start.homeKey ?? '');
  const [clipSlug, setClipSlug] = useState('');
  const [ask, setAsk] = useState<CoachMovementResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (p: Partial<CoachMovementFamily>) => { setAsk(null); setF((x) => ({ ...x, ...p })); };
  const version = row && row.key !== row.familyId ? row : null;
  const clip = row?.clip ? demos.clips.find((c) => c.slug === row.clip) : undefined;
  const free = demos.clips.filter((c) => !c.shows.length && !c.hidden);
  const taken = demos.clips.filter((c) => c.shows.length && !c.hidden && !(row && c.shows.some((s) => s.key === row.key)));
  const picked = demos.clips.find((c) => c.slug === clipSlug);
  const uses = row ? d.movements.filter((m) => m.familyId === row.familyId) : [];
  const total = uses.reduce((a, m) => a + m.workouts, 0);
  const held = f.implements.includes('dumbbell') || f.implements.includes('kettlebell');
  const none = f.implements.length === 0 || (f.implements.length === 1 && ['bodyweight', 'none'].includes(f.implements[0]!));

  const toggleEquip = (k: string) => {
    if (f.implements.includes(k)) return set({ implements: f.implements.filter((x) => x !== k) });
    // Bodyweight is what is left when nothing else is chosen; adding the first equipment to a new movement replaces it.
    set({ implements: !row && f.implements.length === 1 && f.implements[0] === 'bodyweight' ? [k] : [...f.implements, k] });
  };
  const addSpelling = () => { const t = spelling.trim(); if (t && !f.spellings.some((s) => s.toLowerCase() === t.toLowerCase())) set({ spellings: [...f.spellings, t] }); setSpelling(''); };
  const copyFrom = (id: string) => {
    const o = d.families.find((x) => x.id === id);
    if (!o) return;
    set({ skill: o.skill, impact: o.impact, secPerRep: o.secPerRep, secPerMeter: o.secPerMeter, secPerCalorie: o.secPerCalorie, easy: o.easy, occasional: o.occasional, overhead: o.overhead, pattern: o.pattern, extra: o.extra, homeTimes: o.homeTimes });
    if (!row || start.warmUp.length <= 1) setWarm([o.warmUp.at(-1)?.text ?? '']);
    setHome(o.homeKey && o.homeKey !== f.id && o.homeKey.split('|')[0] !== o.id ? o.homeKey : '');
  };

  const submit = async (sure: boolean) => {
    setErr(null); setBusy(true);
    try {
      const spellings = spelling.trim() ? [...f.spellings, spelling.trim()] : f.spellings;
      const input: CoachMovementInput = {
        id: row ? f.id : null, name: f.name, modality: f.modality, pattern: f.pattern, unit: f.unit, implements: f.implements, spellings, instructions: f.instructions, skill: f.skill, impact: f.impact,
        secPerRep: f.secPerRep, secPerMeter: f.secPerMeter, secPerCalorie: f.secPerCalorie, easy: f.easy, occasional: f.occasional, overhead: f.overhead, dumbbells: held ? f.dumbbells : null, extra: f.extra,
        warmUp: warm, easier: lines(easier), harder: lines(harder), ...(home === 'keep' ? {} : { homeKey: home || null, homeTimes: f.homeTimes }),
      };
      if (!sure) {
        const r = await saveIt.mutateAsync({ data: { ...input, check: true } }) as CoachMovementResult;
        if (r.readsAs || r.workouts.length) { setAsk(r); return; }
      }
      const r = await saveIt.mutateAsync({ data: input }) as CoachMovementResult;
      if (clipSlug) await clipAct.mutateAsync({ data: { action: 'link', slug: clipSlug, key: row ? row.key : r.id } });
      await refresh();
      onSaved(`${row ? 'Saved' : 'Added'} ${version ? version.name : f.name.trim()}.${r.safe ? ` ${r.safe} workout${r.safe === 1 ? ' was' : 's were'} read again with it.` : ''}${r.unsafe ? ` ${r.unsafe} more mention${r.unsafe === 1 ? 's' : ''} it but need${r.unsafe === 1 ? 's' : ''} a look in Workouts.` : ''}`);
    } catch (e) { setErr(errText(e, "That didn't save.")); } finally { setBusy(false); }
  };
  const refresh = () => Promise.all([getGetCoachMovementsQueryKey({ date: localToday() }), getGetCoachDemosQueryKey({ date: localToday() }), getGetMovementCatalogQueryKey()].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const unlink = async () => {
    setErr(null); setBusy(true);
    try { await clipAct.mutateAsync({ data: { action: 'unlink', slug: clip!.slug, key: row!.key } }); await refresh(); onSaved(`"${clip!.title}" no longer shows ${row!.name}.`); } catch (e) { setErr(errText(e, "That didn't save.")); } finally { setBusy(false); }
  };
  const remove = async () => {
    setErr(null); setBusy(true);
    try { await del.mutateAsync({ data: { id: f.id } }); await refresh(); onSaved(`Deleted ${f.name}.`); } catch (e) { setErr(errText(e, "That didn't delete.")); setConfirmDelete(false); } finally { setBusy(false); }
  };

  const seg = (label: string, value: string, options: [string, string][], on: (v: string) => void) => (
    <div className="f mv-f"><span>{label}</span><div className="tabs" role="group" aria-label={label}>{options.map(([k, v]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => on(k)}>{v}</button>)}</div></div>
  );
  const num = (label: string, k: 'secPerRep' | 'secPerMeter' | 'secPerCalorie' | 'homeTimes', hint: string) => (
    <label className="f">{label}<input className="in" type="number" min="0" step="0.1" placeholder={hint} value={f[k] ?? ''} onChange={(e) => set({ [k]: e.target.value === '' ? null : Number(e.target.value) })} /></label>
  );
  const LEVELS: [string, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
  const usedWith = row ? /\|implement=([^|]+)/.exec(row.key)?.[1] ?? start.implements[0]! : '';
  const clipCard = (
    <section className="card">
      <h2>Demo clip{version ? ` for ${version.name}` : ''}</h2>
      {clip ? (
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          {clip.poster ? <img className="mv-thumb" src={clip.poster} alt="" /> : <span className="mv-thumb has">▶</span>}
          <div style={{ flex: 1, minWidth: 0 }}><b>{clip.title}</b><div className="note">{row!.ownClip ? `Members see this one.${clip.shows.length > 1 ? ` It also shows ${clip.shows.filter((s) => s.key !== row!.key).map((s) => s.name).join(', ')}.` : ''}` : `Borrowed: it was made for ${clip.keyName}. Pick another clip below if it isn't right.`}</div></div>
          {head ? <button className="b g sm" type="button" onClick={() => onClip({ mode: 'edit', clip })}>Open clip</button> : null}
          {head && row!.ownClip ? <button className="b g sm" type="button" disabled={busy} onClick={unlink}>Take off</button> : null}
        </div>
      ) : <p className="note" style={{ margin: 0 }}>No clip yet.</p>}
      {head ? (
        <div className="row">
          <select className="in" style={{ flex: 1, width: 'auto' }} aria-label="Pick a clip" value={clipSlug} onChange={(e) => setClipSlug(e.target.value)}>
            <option value="">{clip ? 'Pick another clip…' : 'Pick a clip…'}</option>
            <optgroup label="Clips with no movement">{free.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}</optgroup>
            <optgroup label="Clips of other movements">{taken.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}</optgroup>
          </select>
          {row && demos.uploadsReady ? <button className="b g sm" type="button" onClick={() => onClip({ mode: 'add', key: row.key })}>Upload</button> : null}
        </div>
      ) : null}
      {picked ? <span className="note">Linked when you save.{picked.shows.length ? ` "${picked.title}" keeps showing ${picked.shows.map((s) => s.name).join(', ')} too.` : ''}</span> : null}
    </section>
  );

  return (
    <Drawer title={row ? (version ? version.name : f.name) : 'Add a movement'} onClose={() => { if (!busy) onClose(); }}>
      {version ? <p className="sub" style={{ margin: 0 }}>A version of <b>{start.name}</b>, done with: <b>{equip(usedWith)}</b>.</p> : null}
      {row ? clipCard : null}
      <SharedPart name={version ? start.name : null}>
      <fieldset className="mv-form" disabled={!head || busy}>
        <label className="f">{version ? 'Base name' : 'Name members see'}<input className="in" value={f.name} maxLength={60} disabled={f.fixedName} placeholder="e.g. Bird Dog" onChange={(e) => set({ name: e.target.value })} />
          {f.fixedName ? <span className="note">The app puts this name together itself, so it can't be changed here.</span> : null}</label>
        <div className="f mv-f"><span>Other spellings the workout reader understands</span>
          <div className="row" style={{ gap: 6 }}>
            {f.spellings.map((s) => <span key={s} className="pill p-te">{s} <button type="button" className="mv-x" aria-label={`Remove ${s}`} onClick={() => set({ spellings: f.spellings.filter((x) => x !== s) })}>×</button></span>)}
            <input className="in mv-spell" value={spelling} maxLength={80} placeholder="Add a spelling" aria-label="Add a spelling" onChange={(e) => { setAsk(null); setSpelling(e.target.value); }} onBlur={addSpelling} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSpelling(); } }} />
          </div>
          <span className="note">Plurals, hyphens, and DB or KB for dumbbell or kettlebell are understood already.{start.own ? '' : ' So are the usual spellings of this movement.'}</span>
        </div>
        {seg('Type', f.modality, Object.entries(TYPES), (v) => set({ modality: v }))}
        {f.modality === 'W' && (!f.implements.length || f.implements[0] === 'bodyweight') ? <span className="note">Its usual equipment is none, so a workout without a weight counts it as gymnastics.</span> : null}
        {seg('Counted in', f.unit, UNITS, (v) => set({ unit: v }))}
        <div className="f mv-f"><span>{version ? `Everything any ${start.name} can be done with` : 'Equipment'}</span>
          <div className="tabs" role="group" aria-label="Equipment">{[...new Set([...d.options.equipment, ...f.implements])].map((k) => <button key={k} type="button" aria-pressed={f.implements.includes(k)} onClick={() => toggleEquip(k)}>{equip(k)}</button>)}</div>
          {!none ? <span className="note">Usual: <b>{equip(f.implements[0]!)}</b>. This is what the app assumes when a workout doesn't say.</span> : null}
        </div>
        {held ? seg('Dumbbells or kettlebells', f.dumbbells ?? '', [['', 'A pair'], ['one', 'One, in one hand'], ['one-in-both-hands', 'One, in both hands']], (v) => set({ dumbbells: v || null })) : null}

        <section className="card">
          <div className="row sp"><h2>What the planner needs to know</h2>
            <select className="in mv-type" aria-label="Copy from another movement" value="" onChange={(e) => copyFrom(e.target.value)}><option value="">Copy from another…</option>{d.families.filter((x) => x.id !== f.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <label className="f">Kind of movement<select className="in" value={f.pattern} onChange={(e) => set({ pattern: e.target.value })}><option value="" disabled>Choose…</option>{d.options.patterns.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}</select>
            <span className="note">Used for warm-ups, to pick a coaching client's weak-spot work, and when the app designs a workout.</span></label>
          <div className="mv-two">
            {f.unit === 'reps' || f.secPerRep !== null ? num('Seconds per rep', 'secPerRep', f.modality === 'G' ? 'about 2.2' : 'about 3') : null}
            {f.unit.startsWith('distance') || f.secPerMeter !== null ? num('Seconds per metre', 'secPerMeter', 'about 0.5') : null}
            {f.unit.includes('calories') || f.secPerCalorie !== null ? num('Seconds per calorie', 'secPerCalorie', 'about 4') : null}
          </div>
          {seg('Skill needed', f.skill, LEVELS, (v) => set({ skill: v }))}
          {seg('Impact (jumping, landing)', f.impact, LEVELS, (v) => set({ impact: v }))}
          <label className="st-check"><input type="checkbox" checked={f.easy} onChange={(e) => set({ easy: e.target.checked })} /> Easy to keep moving (no advice on breaking up the sets)</label>
          <label className="st-check"><input type="checkbox" checked={f.occasional} onChange={(e) => set({ occasional: e.target.checked })} /> Only about once a month in a conditioning workout</label>
          <label className="st-check"><input type="checkbox" checked={f.overhead} onChange={(e) => set({ overhead: e.target.checked })} /> Goes overhead (not with a barbell under a low ceiling)</label>
          <div className="f mv-f"><span>Always also needs</span><div className="tabs" role="group" aria-label="Always also needs">{d.options.extra.map((k) => <button key={k} type="button" aria-pressed={f.extra.includes(k)} onClick={() => set({ extra: f.extra.includes(k) ? f.extra.filter((x) => x !== k) : [...f.extra, k] })}>{equip(k)}</button>)}</div></div>
          {warm.map((w, i) => (
            <label key={i} className="f">Warm-up line{start.warmUp[i]?.when ? `: ${start.warmUp[i]!.when}` : start.warmUp.length > 1 ? ': otherwise' : ''}
              <input className="in" value={w} maxLength={200} placeholder="e.g. 5 slow bird dogs per side" onChange={(e) => { setAsk(null); setWarm(warm.map((x, j) => (j === i ? e.target.value : x))); }} /></label>
          ))}
          <label className="f">At home, with light dumbbells
            <select className="in" value={home} onChange={(e) => { setAsk(null); setHome(e.target.value); }}>
              {start.homeRules ? <option value="keep">As set now (depends on the workout)</option> : null}
              <option value="">{none ? 'No swap: it stays as it is' : 'No swap: its dumbbell version, if it has one'}</option>
              {d.movements.filter((m) => m.key !== f.id).map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
            </select>
            {home === 'keep' ? <span className="note">Now: {start.homeRules}</span> : null}</label>
          {home && home !== 'keep' ? num('Reps of it for each rep', 'homeTimes', '1') : null}
          <div className="mv-two">
            <label className="f">Easier versions, one per line<textarea className="in" rows={3} value={easier} onChange={(e) => { setAsk(null); setEasier(e.target.value); }} /></label>
            <label className="f">Harder versions, one per line<textarea className="in" rows={3} value={harder} onChange={(e) => { setAsk(null); setHarder(e.target.value); }} /></label>
          </div>
        </section>

        <label className="f">Instructions<textarea className="in" rows={4} maxLength={2000} value={f.instructions ?? ''} placeholder="How to do it, in Olga's words" onChange={(e) => set({ instructions: e.target.value || null })} />
          <span className="note">Kept here for now; the phone app doesn't show them yet.</span></label>
      </fieldset>
      </SharedPart>

      {row ? null : clipCard}
      {row ? <p className="note" style={{ margin: 0 }}>{total ? `Used in ${total} workout${total === 1 ? '' : 's'}${uses.length > 1 ? `, in ${uses.filter((m) => m.workouts).length} version${uses.filter((m) => m.workouts).length === 1 ? '' : 's'}` : ''}.` : 'No workout uses it yet.'}</p> : null}

      {ask ? (
        <div className="warnbox" role="alert">
          {ask.readsAs ? <p style={{ margin: '0 0 6px' }}>The app reads "{f.name.trim()}" as <b>{ask.readsAs}</b> today. If that is the same movement, close this and add a spelling to {ask.readsAs} instead.</p> : null}
          {ask.workouts.length ? (
            <>
              <p style={{ margin: 0 }}>{ask.safe ? `${ask.safe} workout${ask.safe === 1 ? '' : 's'} in the library will be read again with it. Logged results stay as they are.` : ''}{ask.unsafe ? ` ${ask.unsafe} more mention${ask.unsafe === 1 ? 's' : ''} it but won't be touched: open ${ask.unsafe === 1 ? 'it' : 'them'} in Workouts.` : ''}</p>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{ask.workouts.map((w) => <li key={w.id}>{w.line} <span className="note">({w.was ? `now ${w.was}` : 'not read now'}{w.safe ? '' : ', needs a look'})</span></li>)}</ul>
            </>
          ) : null}
        </div>
      ) : null}
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      {head ? (
        <div className="row">
          <button className="b" type="button" disabled={busy} onClick={() => submit(!!ask)}>{busy ? 'Saving…' : ask ? (row ? 'Save anyway' : 'Add it anyway') : row ? 'Save' : 'Add movement'}</button>
          <button className="b g" type="button" disabled={busy} onClick={onClose}>Cancel</button>
          {row && start.own ? (
            <button className="b g" type="button" disabled={busy || total > 0} style={{ marginLeft: 'auto' }} onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}>{confirmDelete ? 'Yes, delete it' : 'Delete'}</button>
          ) : null}
        </div>
      ) : <div className="row"><button className="b g" type="button" onClick={onClose}>Close</button></div>}
    </Drawer>
  );
}
