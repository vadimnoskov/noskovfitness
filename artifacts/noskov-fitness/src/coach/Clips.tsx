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
        <span className={c.key ? 'note' : 'pg-flag'}>{c.shows.length ? `Shows: ${c.shows.map((s) => s.name).join(', ')}` : 'Not linked: never shown on a workout'}</span>
        <div className="row sp">
          <span className="note">{c.builtIn ? 'First 92' : `Added ${shortDay(c.updatedAt)}`}{c.hidden ? ' · hidden' : ''}</span>
          {onEdit ? <button className="b g sm" type="button" onClick={onEdit}>Change</button> : null}
        </div>
      </div>
    </article>
  );
}

/** The movements a clip shows, picked by name from the library's movements. A clip can show several (decision 0076). */
function MovementPick({ movements, names, value, onChange, text, setText }: { movements: Movement[]; names: Map<string, string>; value: string[]; onChange: (keys: string[]) => void; text: string; setText: (t: string) => void }) {
  const byName = useMemo(() => new Map(movements.map((m) => [m.name, m.key])), [movements]);
  return (
    <div className="f mv-f"><span>Movements it shows</span>
      {value.length ? <div className="row" style={{ gap: 6 }}>{value.map((k) => <span key={k} className="pill p-te">{names.get(k) ?? k} <button type="button" className="mv-x" aria-label={`Remove ${names.get(k) ?? k}`} onClick={() => onChange(value.filter((x) => x !== k))}>×</button></span>)}</div> : null}
      <input className="in" list="dm-movements" value={text} placeholder={value.length ? 'Add another movement' : 'Start typing, e.g. Dumbbell Thruster'} aria-label="Add a movement it shows"
        onChange={(e) => { const k = byName.get(e.target.value); if (k) { if (!value.includes(k)) onChange([...value, k]); setText(''); } else setText(e.target.value); }} />
      <datalist id="dm-movements">{movements.map((m) => <option key={m.key} value={m.name} />)}</datalist>
      <span className="note">{text.trim() ? 'Pick a name from the list.' : value.length ? 'Members see this clip on every workout with these movements.' : 'None: the clip stays in the library but no workout shows it.'}</span>
    </div>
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
  const startKeys = clip ? clip.shows.map((s) => s.key) : edit.mode === 'add' && edit.key ? [edit.key] : [];
  const names = useMemo(() => new Map([...movements.map((m) => [m.key, m.name] as const), ...clips.flatMap((c) => c.shows.map((s) => [s.key, s.name] as const))]), [movements, clips]);
  const [title, setTitle] = useState(clip?.title ?? (startKeys[0] ? names.get(startKeys[0]) ?? '' : ''));
  const [keys, setKeys] = useState<string[]>(startKeys);
  const [typing, setTyping] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const busy = !!step;
  const moved = clips.filter((c) => c.slug !== clip?.slug && !c.hidden).flatMap((c) => c.shows.filter((s) => keys.includes(s.key)).map((s) => ({ clip: c.title, name: s.name })));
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
      if (typing.trim()) throw new Error('Pick the movement from the list, or clear the box.');
      if (edit.mode === 'add') {
        if (!file) throw new Error('Choose the video file.');
        if (!title.trim()) throw new Error('Give the clip a name.');
        const uploadId = await upload(file);
        await act.mutateAsync({ data: { action: 'add', title: title.trim(), keys, uploadId } });
      } else {
        if (file) { const uploadId = await upload(file); await act.mutateAsync({ data: { action: 'replace', slug: clip!.slug, uploadId } }); }
        if (title.trim() !== clip!.title || keys.join() !== startKeys.join()) { setStep('Saving…'); await act.mutateAsync({ data: { action: 'update', slug: clip!.slug, title: title.trim(), keys } }); }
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
      <MovementPick movements={movements} names={names} value={keys} onChange={setKeys} text={typing} setText={setTyping} />
      {moved.length ? <div className="warnbox">{moved.map((m) => `${m.name} is on "${m.clip}" now.`).join(' ')} Saving moves {moved.length === 1 ? 'it' : 'them'} to this clip.</div> : null}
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
