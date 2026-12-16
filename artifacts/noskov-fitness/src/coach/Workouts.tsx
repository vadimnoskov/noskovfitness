/**
 * Workouts (new console): the library review (decision 0040), Olga's demo clips (decision 0028), and the old Workouts
 * page (library import and search) until it is retired.
 * Demo clips: every clip with its preview and the movement it shows, clips linked to nothing, hidden clips, and the
 * movements in the next two weeks' plans that have no clip. The head coach adds a clip, replaces a take, re-links or
 * hides one; the video goes from the browser straight to storage, then the server shrinks it like the first 92.
 */
import { useMemo, useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCoachDemos, getGetCoachDemosQueryKey, coachDemoUploadLink, useCoachDemoAction, type CoachDemos } from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';
import WorkoutsPage from '@/pages/workouts';
import { Drawer, Legacy } from './Shell';
import Library from './Library';
import { shortDay } from './format';

type Clip = CoachDemos['clips'][number];
type Movement = CoachDemos['movements'][number];
const FILTERS = ['All', 'Shown on workouts', 'Not linked', 'Hidden'] as const;
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? (e instanceof Error && e.message ? e.message : fallback);

export default function WorkoutsScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const tab = sp.get('tab') === 'clips' ? 'clips' : sp.get('tab') === 'old' ? 'old' : 'library';
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Workouts</h1>
        <div className="tabs" role="group" aria-label="Show">
          <button type="button" aria-pressed={tab === 'library'} onClick={() => navigate('/workouts')}>Library</button>
          <button type="button" aria-pressed={tab === 'clips'} onClick={() => navigate('/workouts?tab=clips')}>Demo clips</button>
          <button type="button" aria-pressed={tab === 'old'} onClick={() => navigate('/workouts?tab=old')}>Import and search (old page)</button>
        </div>
      </div>
      {tab === 'library' ? <Library /> : tab === 'old' ? <Legacy><WorkoutsPage /></Legacy> : <Clips />}
    </div>
  );
}

type Edit = { mode: 'add'; key?: string } | { mode: 'edit'; clip: Clip };

function Clips() {
  const me = useMe();
  const date = localToday();
  const q = useGetCoachDemos({ date }, { query: { queryKey: getGetCoachDemosQueryKey({ date }) } });
  const d = q.data as CoachDemos | undefined;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<Edit | null>(null);
  const head = !!me?.user.isCoach;
  if (!d) return <p className="sub">{q.isError ? "Couldn't load the clips." : 'Loading…'}</p>;
  const linked = d.clips.filter((c) => c.key && !c.hidden);
  const list = d.clips.filter((c) => (filter === 'All' ? !c.hidden : filter === 'Hidden' ? c.hidden : filter === 'Not linked' ? !c.key && !c.hidden : c.key && !c.hidden))
    .filter((c) => !text.trim() || `${c.title} ${c.keyName ?? ''}`.toLowerCase().includes(text.trim().toLowerCase()));
  return (
    <>
      <div className="kpi">
        <div><b>{linked.length}</b><span className="sub">clips shown on workouts</span></div>
        <div><b>{d.clips.filter((c) => !c.key && !c.hidden).length}</b><span className="sub">not linked to a movement</span></div>
        <div><b>{d.gaps.length}</b><span className="sub">movements in the next 2 weeks with no clip</span></div>
        <div><b>{d.clips.filter((c) => c.hidden).length}</b><span className="sub">hidden</span></div>
      </div>
      {!d.uploadsReady ? <div className="warnbox">Uploads aren't set up on this server (the R2 secrets or MEDIA_BASE_URL are missing), so clips can be re-linked and hidden but not added or replaced.</div> : null}
      {d.gaps.length ? (
        <section className="card">
          <div className="row sp"><h2>No clip yet, coming up in the plan</h2>{head && d.uploadsReady ? <button className="b sm" type="button" onClick={() => setEdit({ mode: 'add' })}>Add a clip</button> : null}</div>
          <p className="note">Members see "See how" only for movements that have a clip. Running, rowing, biking, skiing and swimming are left out.</p>
          <div className="dm-gaps">
            {d.gaps.map((g) => (
              <div key={g.key} className="pm">
                <span><b>{g.name}</b> <span className="note">· {g.dates.map(shortDay).join(', ')}</span></span>
                {head && d.uploadsReady ? <button className="b g sm" type="button" onClick={() => setEdit({ mode: 'add', key: g.key })}>Upload a clip</button> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <div className="row sp">
        <div className="tabs" role="group" aria-label="Show clips">{FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
        <div className="row">
          <input className="in" style={{ width: 220 }} placeholder="Find a clip" value={text} onChange={(e) => setText(e.target.value)} aria-label="Find a clip" />
          {head && d.uploadsReady && !d.gaps.length ? <button className="b sm" type="button" onClick={() => setEdit({ mode: 'add' })}>Add a clip</button> : null}
        </div>
      </div>
      {!list.length ? <p className="sub">No clips here.</p> : (
        <div className="dm-grid">{list.map((c) => <ClipCard key={c.slug} c={c} onEdit={head ? () => setEdit({ mode: 'edit', clip: c }) : undefined} />)}</div>
      )}
      {edit ? <ClipPanel edit={edit} movements={d.movements} clips={d.clips} uploadsReady={d.uploadsReady} onClose={() => setEdit(null)} /> : null}
    </>
  );
}

function ClipCard({ c, onEdit }: { c: Clip; onEdit?: () => void }) {
  const [play, setPlay] = useState(false);
  return (
    <article className={`dm-card${c.hidden ? ' hidden' : ''}`}>
      <div className="dm-media">
        {play && c.video ? <video src={c.video} poster={c.poster ?? undefined} controls autoPlay muted loop playsInline />
          : c.poster ? <button type="button" className="dm-play" onClick={() => setPlay(true)} aria-label={`Play ${c.title}`}><img src={c.poster} alt="" loading="lazy" /><span>▶</span></button>
          : <div className="dm-none note">No preview (MEDIA_BASE_URL not set)</div>}
      </div>
      <div className="dm-body">
        <b>{c.title}</b>
        <span className={c.key ? 'note' : 'pg-flag'}>{c.key ? `Shows: ${c.keyName}` : 'Not linked: never shown on a workout'}</span>
        <div className="row sp">
          <span className="note">{c.builtIn ? 'First 92' : `Added ${shortDay(c.updatedAt)}`}{c.hidden ? ' · hidden' : ''}</span>
          {onEdit ? <button className="b g sm" type="button" onClick={onEdit}>Change</button> : null}
        </div>
      </div>
    </article>
  );
}

/** Pick a movement by name from the library's movements, or none. */
function MovementPick({ movements, value, onChange }: { movements: Movement[]; value: string | null; onChange: (key: string | null) => void }) {
  const byName = useMemo(() => new Map(movements.map((m) => [m.name, m.key])), [movements]);
  const current = movements.find((m) => m.key === value)?.name ?? '';
  const [text, setText] = useState(current);
  return (
    <label className="f">Movement it shows
      <input className="in" list="dm-movements" value={text} placeholder="Start typing, e.g. Dumbbell Thruster"
        onChange={(e) => { setText(e.target.value); const k = byName.get(e.target.value); onChange(e.target.value.trim() ? k ?? '' : null); }} />
      <datalist id="dm-movements">{movements.map((m) => <option key={m.key} value={m.name} />)}</datalist>
      <span className="note">{!text.trim() ? 'None: the clip stays in the library but no workout shows it.' : byName.has(text) ? 'Members will see this clip on every workout with this movement.' : 'Pick a name from the list.'}</span>
    </label>
  );
}

/** PUT the file to the signed link, reporting progress. */
function putFile(url: string, file: File, type: string, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    x.setRequestHeader('Content-Type', type);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`Storage refused the upload (${x.status}).`)));
    x.onerror = () => reject(new Error("The upload didn't go through. If this keeps happening, check the bucket's CORS rule."));
    x.send(file);
  });
}

function ClipPanel({ edit, movements, clips, uploadsReady, onClose }: { edit: Edit; movements: Movement[]; clips: Clip[]; uploadsReady: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const act = useCoachDemoAction();
  const clip = edit.mode === 'edit' ? edit.clip : null;
  const startKey = clip ? clip.key : edit.mode === 'add' ? edit.key ?? null : null;
  const [title, setTitle] = useState(clip?.title ?? (startKey ? movements.find((m) => m.key === startKey)?.name ?? '' : ''));
  const [key, setKey] = useState<string | null>(startKey);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = !!step;
  const other = key ? clips.find((c) => c.key === key && c.slug !== clip?.slug && !c.hidden) : undefined;
  const refresh = () => qc.invalidateQueries({ queryKey: getGetCoachDemosQueryKey({ date: localToday() }) });

  const upload = async (f: File) => {
    const type = f.type || 'video/quicktime';
    setStep('Getting ready…');
    const link = await coachDemoUploadLink({ contentType: type });
    await putFile(link.url, f, type, (p) => setStep(`Uploading the video… ${p}%`));
    setStep('Shrinking the video and saving it. This can take a minute…');
    return link.uploadId;
  };
  const save = async () => {
    setErr(null);
    try {
      if (key === '') throw new Error('Pick the movement from the list, or clear the box.');
      if (edit.mode === 'add') {
        if (!file) throw new Error('Choose the video file.');
        if (!title.trim()) throw new Error('Give the clip a name.');
        const uploadId = await upload(file);
        await act.mutateAsync({ data: { action: 'add', title: title.trim(), key, uploadId } });
      } else {
        if (file) { const uploadId = await upload(file); await act.mutateAsync({ data: { action: 'replace', slug: clip!.slug, uploadId } }); }
        if (title.trim() !== clip!.title || key !== clip!.key) { setStep('Saving…'); await act.mutateAsync({ data: { action: 'update', slug: clip!.slug, title: title.trim(), key } }); }
      }
      await refresh();
      onClose();
    } catch (e) {
      setErr(errText(e, "That didn't save."));
    } finally {
      setStep(null);
    }
  };
  const toggleHidden = async () => {
    setErr(null);
    try { await act.mutateAsync({ data: { action: clip!.hidden ? 'show' : 'hide', slug: clip!.slug } }); await refresh(); onClose(); } catch (e) { setErr(errText(e, "That didn't save.")); }
  };

  return (
    <Drawer title={clip ? clip.title : 'Add a clip'} onClose={() => { if (!busy) onClose(); }}>
      {clip?.video ? <video className="dm-big" src={clip.video} poster={clip.poster ?? undefined} controls muted loop playsInline /> : null}
      <label className="f">Name<input className="in" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. DB Thruster" /></label>
      <MovementPick movements={movements} value={key} onChange={setKey} />
      {other ? <div className="warnbox">"{other.title}" shows this movement now. Saving moves the movement to this clip, and "{other.title}" becomes not linked.</div> : null}
      {uploadsReady ? (
        <label className="f">{clip ? 'Replace the video with a new take (optional)' : 'Video'}
          <input className="in" type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} disabled={busy} />
          <span className="note">Any phone video works (.mov or .mp4). It's shrunk to a small MP4 with no sound, like the others.{file ? ` ${file.name}, ${Math.round(file.size / 1048576)} MB.` : ''}</span>
        </label>
      ) : <p className="note">Uploads aren't set up on this server, so the video can't be replaced here.</p>}
      {step ? <div className="okbox" role="status">{step}</div> : null}
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      <div className="row">
        <button className="b" type="button" disabled={busy} onClick={save}>{edit.mode === 'add' ? 'Upload and save' : 'Save'}</button>
        <button className="b g" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        {clip ? <button className="b g" type="button" disabled={busy} onClick={toggleHidden} style={{ marginLeft: 'auto' }}>{clip.hidden ? 'Show again' : 'Hide clip'}</button> : null}
      </div>
      {clip && !clip.hidden ? <p className="note">Hiding takes the clip off every workout; the video stays in storage and you can show it again.</p> : null}
    </Drawer>
  );
}
