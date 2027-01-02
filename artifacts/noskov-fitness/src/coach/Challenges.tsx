/**
 * Challenges (decision 0041): New challenge form, and one challenge's overview: its invite link, the people in it with
 * their count each week, and each week's three workouts (pick which one is Sunday's). No attendance marking: members
 * log their own workouts, and any logged workout counts, up to the weekly goal.
 */
import { useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachChallenges, getGetCoachChallengesQueryKey, useGetCoachChallenge, getGetCoachChallengeQueryKey, saveCoachChallenge, coachChallengeAction,
  useGetPeople, getGetPeopleQueryKey, type CoachChallenges, type CoachChallenge, type CoachChallengeInput,
} from '@workspace/api-client-react';
import { Drawer } from './Shell';
import { shortDay } from './format';

type Prog = { id: string; name: string; track: string; members: { id: string; name: string; isCoach: boolean }[] };
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? (e instanceof Error && e.message ? e.message : fallback);
const STATUS = { upcoming: 'Starts soon', on: 'On now', over: 'Finished' } as const;
const withYear = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function Challenges() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const id = sp.get('id');
  const q = useGetCoachChallenges({ query: { queryKey: getGetCoachChallengesQueryKey() } });
  const list = (q.data as CoachChallenges | undefined)?.challenges;
  const [form, setForm] = useState<CoachChallenge | 'new' | null>(null);
  const open = id ?? (list?.length === 1 ? list[0]!.id : null);
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Challenges</h1>
        <button className="b sm" type="button" onClick={() => setForm('new')}>New challenge</button>
      </div>
      {!list ? <p className="sub">{q.isError ? "Couldn't load the challenges." : 'Loading…'}</p> : !list.length ? (
        <div className="card"><h2>No challenge yet</h2><p className="note">A challenge gets its own pod, a program built from Minimal Equipment (Monday to Friday), and an invite link. Members log their own workouts; any logged workout counts, up to the weekly goal.</p></div>
      ) : (
        <>
          {list.length > 1 ? (
            <div className="tabs" role="group" aria-label="Challenge">
              {list.map((c) => <button key={c.id} type="button" aria-pressed={open === c.id} onClick={() => navigate(`/challenges?id=${c.id}`)}>{c.name} · {STATUS[c.status]}</button>)}
            </div>
          ) : null}
          {open ? <Overview id={open} onEdit={(c) => setForm(c)} /> : <p className="sub">Choose a challenge.</p>}
        </>
      )}
      {form ? <ChallengeForm current={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={(cid) => { setForm(null); navigate(`/challenges?id=${cid}`); }} /> : null}
    </div>
  );
}

function Overview({ id, onEdit }: { id: string; onEdit: (c: CoachChallenge) => void }) {
  const qc = useQueryClient();
  const q = useGetCoachChallenge({ id }, { query: { queryKey: getGetCoachChallengeQueryKey({ id }) } });
  const c = q.data as CoachChallenge | undefined;
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [adding, setAdding] = useState(false);
  const act = async (body: Parameters<typeof coachChallengeAction>[0]) => {
    setErr(null);
    try { await coachChallengeAction(body); await qc.invalidateQueries({ queryKey: getGetCoachChallengeQueryKey({ id }) }); void qc.invalidateQueries({ queryKey: getGetCoachChallengesQueryKey() }); }
    catch (e) { setErr(errText(e, "That change couldn't be saved.")); }
  };
  if (!c) return <p className="sub">{q.isError ? `Couldn't load it. ${errText(q.error, '')}` : 'Loading…'}</p>;
  const total = c.people.reduce((s, p) => s + p.count, 0);
  const finished = c.people.filter((p) => p.count >= c.goal).length;
  return (
    <>
      <div className="kpi">
        <div><b>{c.people.length}</b><span className="sub">people in it</span></div>
        <div><b>{total}</b><span className="sub">workouts logged together</span></div>
        <div><b>{finished}</b><span className="sub">finished all {c.goal}</span></div>
        <div><b>{STATUS[c.status]}</b><span className="sub">{withYear(c.start)} – {withYear(c.end)}</span></div>
      </div>
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      <section className="card">
        <div className="row sp"><h2>{c.name}</h2><button className="b g sm" type="button" onClick={() => onEdit(c)}>Edit</button></div>
        <div className="note">{c.perWeek} workouts a week (Sunday to Saturday), goal {c.goal}. Any workout a member logs counts; extras don't add to the {c.goal}.</div>
        {c.reward ? <div>Reward: {c.reward}{c.rewardRu ? <span className="note"> · {c.rewardRu}</span> : null}</div> : null}
        <div className="note">Pod: <b>{c.pod ?? '–'}</b> · Program: <b>{c.program ?? '–'}</b> (built from {c.source ?? '–'}){c.trialUntil ? <> · Free until {withYear(new Date(Date.parse(`${c.trialUntil}T12:00:00Z`) - 86400000).toISOString().slice(0, 10))}, card at sign-up</> : null}</div>
        {c.link ? (
          <div className="row">
            <input className="in" style={{ maxWidth: 420 }} readOnly value={c.link} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
            <button className="b t sm" type="button" onClick={() => { void navigator.clipboard?.writeText(c.link!); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy invite link'}</button>
            <span className="note">{c.linkUses} joined with it. Members' own invite links bring friends into this challenge too.</span>
          </div>
        ) : null}
        <GroupLink key={`${c.id}-${c.groupLink?.expiresOn ?? ''}`} c={c} onSave={(a) => act({ id, action: 'groupLink', ...a })} />
        <ChallengePhoto c={c} onSet={(photo) => act({ id, action: 'photo', photo })} />
      </section>
      <section className="card">
        <div className="row sp"><h2>People and counts</h2><button className="b g sm" type="button" onClick={() => setAdding(true)}>Add people</button></div>
        {!c.people.length ? <p className="note">Nobody yet. Share the invite link.</p> : (
          <div className="scroll">
            <table className="t cards">
              <thead><tr><th>Name</th>{c.weeks.map((w, i) => <th key={w.start}>Week {i + 1}<div className="note">{shortDay(w.start)}</div></th>)}<th>Total</th><th>Extras</th><th>Joined</th><th /></tr></thead>
              <tbody>
                {c.people.map((p) => (
                  <tr key={p.athleteId}>
                    <td><b>{p.name}</b>{p.count >= c.goal ? <span className="pill p-te" style={{ marginLeft: 6 }}>Finished</span> : null}</td>
                    {p.weeks.map((n, i) => <td key={i} data-l={`Week ${i + 1}`}><span className="ch-dots" aria-label={`${n} of ${c.perWeek}`}>{Array.from({ length: c.perWeek }, (_, k) => <i key={k} className={k < n ? 'on' : ''} />)}</span></td>)}
                    <td className="end"><b>{p.count}</b> / {c.goal}</td>
                    <td className="note" data-l="Extras">{p.extras || '–'}</td>
                    <td className="note" data-l="Joined">{shortDay(p.joinedAt)} · {p.via === 'group' ? 'WhatsApp group' : p.via === 'friend' ? 'friend' : p.via === 'link' ? 'link' : 'added'}</td>
                    <td><button className="b g sm" type="button" onClick={() => { if (window.confirm(`Take ${p.name} out of the challenge? They stay in its pod and program until you move them.`)) void act({ id, action: 'remove', athleteId: p.athleteId }); }}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card">
        <h2>Workouts</h2>
        <p className="note">The challenge's program ({c.program ?? 'its own program'}) puts each week's {c.source ?? 'Minimal Equipment'} workouts on Monday to Friday, from today on, before and after the challenge dates. Saturday and Sunday are rest days, when members can make up a missed workout (it's saved on the day they do it).</p>
        <p className="note"><b>Sunday park workout:</b> open Program, pick the program "{c.program ?? 'January challenge'}", and click "Rest · add" on a Sunday. Only people marked "Comes to the park" (Members, or their Profile) see it; everyone else sees a rest day. Any logged workout counts toward the {c.perWeek} a week.</p>
      </section>
      {adding ? <AddPeople challenge={c} onClose={() => setAdding(false)} onAdd={async (ids) => { await act({ id, action: 'addPeople', athleteIds: ids }); setAdding(false); }} /> : null}
    </>
  );
}

/**
 * The no-card link for Olga's WhatsApp group (decision 0048): make it with a last day, copy it, move the last day (the
 * same link works again), turn it off. People who came through it say "WhatsApp group" below and in Members.
 */
function GroupLink({ c, onSave }: { c: CoachChallenge; onSave: (a: { expiresOn?: string; on?: boolean }) => Promise<void> }) {
  const g = c.groupLink ?? null;
  const [day, setDay] = useState(g?.expiresOn ?? c.start);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const save = async (a: { expiresOn?: string; on?: boolean }) => { setBusy(true); try { await onSave(a); } finally { setBusy(false); } };
  const free = c.trialUntil ? withYear(new Date(Date.parse(`${c.trialUntil}T12:00:00Z`) - 86400000).toISOString().slice(0, 10)) : null;
  return (
    <div className="ch-photo">
      <div className="row"><b>WhatsApp group link (no card)</b>
        {g ? <span className={`pill ${g.status === 'open' ? 'p-te' : 'p-or'}`}>{g.status === 'open' ? `Works through ${withYear(g.expiresOn)}` : g.status === 'off' ? 'Turned off' : `Stopped after ${withYear(g.expiresOn)}`}</span> : null}
      </div>
      <div className="note">People sign up with email and phone, no card, and train free{free ? ` until ${free}` : ''}. We email them three times in the last two weeks to add a card. Without one, their app locks the next day; nothing is deleted.</div>
      {g ? (
        <div className="row">
          <input className="in" style={{ maxWidth: 420 }} readOnly value={g.url} aria-label="WhatsApp group link" onFocus={(e) => e.currentTarget.select()} />
          <button className="b t sm" type="button" onClick={() => { void navigator.clipboard?.writeText(g.url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? 'Copied' : 'Copy group link'}</button>
          <span className="note">{g.joined} came through it · {g.withCard} added a card</span>
        </div>
      ) : null}
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label className="f">Last day it works<input className="in" type="date" value={day} max={c.end} onChange={(e) => setDay(e.target.value)} /></label>
        <button className="b g sm" type="button" disabled={busy || !day || day === g?.expiresOn} onClick={() => void save({ expiresOn: day })}>{g ? 'Save the new day' : 'Make the group link'}</button>
        {g ? <button className="b g sm" type="button" disabled={busy} onClick={() => void save({ on: g.status === 'off' })}>{g.status === 'off' ? 'Turn back on' : 'Turn off now'}</button> : null}
      </div>
    </div>
  );
}

/** A picked image as a JPEG data URL, at most `maxW` pixels wide (phones send big photos; the card needs ~1200 px). */
async function resizedJpeg(file: File, maxW = 1200): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fail(new Error('That file is not a picture this browser can read.')); i.src = url; });
    const scale = Math.min(1, maxW / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale); canvas.height = Math.round(img.naturalHeight * scale);
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); // transparent PNGs get a white background
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}

/** The optional photo across the top of the phone's challenge card: upload, replace, remove. */
function ChallengePhoto({ c, onSet }: { c: CoachChallenge; onSet: (photo: string | null) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr(null); setBusy(true);
    try { await onSet(await resizedJpeg(file)); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="ch-photo">
      <div className="note"><b>Photo on the phone's challenge card</b> (optional). A wide picture works best; the phone shows a strip about 120 px tall across the top, cropped to fit.</div>
      {c.photo ? <img src={c.photo} alt="Challenge photo" className="ch-photo-img" /> : null}
      {!c.photosEnabled ? <div className="note">Photos aren't set up on the server (R2 storage), so this can't be saved yet.</div> : (
        <div className="row">
          <label className="b g sm" style={{ cursor: busy ? 'wait' : 'pointer' }}>
            {busy ? 'Saving…' : c.photo ? 'Replace photo' : 'Upload photo'}
            <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.currentTarget.value = ''; }} />
          </label>
          {c.photo ? <button className="b g sm" type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onSet(null); } finally { setBusy(false); } }}>Remove</button> : null}
        </div>
      )}
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
    </div>
  );
}

function AddPeople({ challenge, onClose, onAdd }: { challenge: CoachChallenge; onClose: () => void; onAdd: (ids: string[]) => Promise<void> }) {
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const programs = ((people.data as { programs?: Prog[] } | undefined)?.programs ?? []);
  const inIt = new Set(challenge.people.map((p) => p.athleteId));
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  return (
    <Drawer title="Add people" onClose={onClose}>
      <div className="card">
        <p className="note">Members move to the challenge's pod and program. Coaches and the family program's people only join the count and the board: they keep their own pod and program. Logged workouts count from the first day.</p>
        {programs.map((p) => {
          const left = p.members.filter((m) => !inIt.has(m.id));
          if (!left.length) return null;
          return (
            <div key={p.id} className="item">
              <b>{p.name}</b>
              {left.map((m) => (
                <label key={m.id} className="row"><input type="checkbox" checked={sel.has(m.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })} /> {m.name}</label>
              ))}
            </div>
          );
        })}
        <div className="row"><button className="b sm" type="button" disabled={!sel.size || busy} onClick={async () => { setBusy(true); try { await onAdd([...sel]); } finally { setBusy(false); } }}>Add {sel.size || ''}</button></div>
      </div>
    </Drawer>
  );
}

function ChallengeForm({ current, onClose, onSaved }: { current: CoachChallenge | null; onClose: () => void; onSaved: (id: string) => void }) {
  const qc = useQueryClient();
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const sources = ((people.data as { programs?: Prog[] } | undefined)?.programs ?? []).filter((p) => p.track === 'minimal');
  const [f, setF] = useState<CoachChallengeInput>(current
    ? { name: current.name, starts: current.start, ends: current.end, perWeek: current.perWeek, goal: current.goal, reward: current.reward, rewardRu: current.rewardRu, trialUntil: current.trialUntil }
    : { name: 'January challenge', starts: '2027-01-03', ends: '2027-01-30', perWeek: 3, goal: 12, reward: 'Finish all 12 and get a gift from Olga.', rewardRu: 'Сделай все 12 и получи подарок от Ольги', trialUntil: '2027-02-01', sourceGroupId: null, podName: '', programName: '' });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CoachChallengeInput>(k: K, v: CoachChallengeInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const weeks = f.starts && f.ends ? Math.max(1, Math.round((Date.parse(f.ends) - Date.parse(f.starts)) / 86400000 / 7 + 0.15)) : 0;
  const save = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await saveCoachChallenge({ ...f, ...(current ? { id: current.id } : {}) });
      await qc.invalidateQueries({ queryKey: getGetCoachChallengesQueryKey() });
      if (current) await qc.invalidateQueries({ queryKey: getGetCoachChallengeQueryKey({ id: current.id }) });
      onSaved(r.id);
    } catch (e) { setErr(errText(e, "Couldn't save the challenge.")); } finally { setBusy(false); }
  };
  return (
    <Drawer title={current ? 'Edit challenge' : 'New challenge'} onClose={onClose}>
      <div className="card">
        <label className="f">Name<input className="in" value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
        <div className="row">
          <label className="f">First day (a Sunday)<input className="in" type="date" value={f.starts} onChange={(e) => set('starts', e.target.value)} /></label>
          <label className="f">Last day (a Saturday, or a finale Sunday)<input className="in" type="date" value={f.ends} onChange={(e) => set('ends', e.target.value)} /></label>
        </div>
        <div className="row">
          <label className="f">Workouts a week<input className="in" type="number" min={1} max={7} value={f.perWeek} onChange={(e) => { const n = Number(e.target.value); setF((x) => ({ ...x, perWeek: n, goal: n * weeks })); }} /></label>
          <label className="f">Goal<input className="in" type="number" min={1} max={200} value={f.goal} onChange={(e) => set('goal', Number(e.target.value))} /></label>
        </div>
        <p className="note">Weeks run Sunday to Saturday. {weeks} week{weeks === 1 ? '' : 's'}. What counts: workouts the member logs (any days). A finale Sunday after the last Saturday counts as part of the last week, so it can make up a missed workout; the total never passes the goal.</p>
        <label className="f">Reward (English)<input className="in" value={f.reward ?? ''} onChange={(e) => set('reward', e.target.value)} /></label>
        <label className="f">Reward (Russian)<input className="in" value={f.rewardRu ?? ''} onChange={(e) => set('rewardRu', e.target.value)} /></label>
        <label className="f">Billing starts on (free until the day before; card at sign-up)<input className="in" type="date" value={f.trialUntil ?? ''} onChange={(e) => set('trialUntil', e.target.value || null)} /></label>
        {!current ? (
          <>
            <label className="f">Workouts from
              <select className="in" value={f.sourceGroupId ?? ''} onChange={(e) => set('sourceGroupId', e.target.value || null)}>
                {sources.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label className="f">Pod name (optional)<input className="in" value={f.podName ?? ''} placeholder={f.name} onChange={(e) => set('podName', e.target.value)} /></label>
            <p className="note">Saving makes the challenge's pod, its program (Minimal Equipment, Monday to Friday) and its invite link.</p>
            <div className="ch-later note">Later, without a rebuild: food check-ins, weigh-ins, steps, points, pods competing as teams, 6-week formats.</div>
          </>
        ) : null}
        {err ? <div className="warnbox" role="alert">{err}</div> : null}
        <div className="row"><button className="b sm" type="button" disabled={busy} onClick={save}>{current ? 'Save changes' : 'Create the challenge'}</button></div>
      </div>
    </Drawer>
  );
}
