/**
 * Olga's demo clips (decision 0028), shown inside the Movements screen: a clip's card, and the panel that adds a clip,
 * replaces a take, links it to another movement or hides it. The video goes from the browser straight to storage, then
 * the server shrinks it like the first 92.
 */
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetCoachDemosQueryKey, getGetCoachMovementsQueryKey, coachDemoUploadLink, useCoachDemoAction, type CoachDemos } from '@workspace/api-client-react';
import { localToday } from '@/lib/session';
import { Drawer } from './Shell';
import { shortDay } from './format';

export type Clip = CoachDemos['clips'][number];
type Movement = CoachDemos['movements'][number];
export type ClipEdit = { mode: 'add'; key?: string } | { mode: 'edit'; clip: Clip };
export const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? (e instanceof Error && e.message ? e.message : fallback);

export function ClipCard({ c, onEdit }: { c: Clip; onEdit?: () => void }) {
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

export function ClipPanel({ edit, movements, clips, uploadsReady, onClose }: { edit: ClipEdit; movements: Movement[]; clips: Clip[]; uploadsReady: boolean; onClose: () => void }) {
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
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: getGetCoachDemosQueryKey({ date: localToday() }) }), qc.invalidateQueries({ queryKey: getGetCoachMovementsQueryKey({ date: localToday() }) })]);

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
