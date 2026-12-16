/**
 * Pods (decision 0027): small accountability groups the coach builds by hand. Each pod card shows its people, who
 * trained this week and whether the chat has gone quiet; the side panel has its chat (read, post as coach, delete).
 * One pod per person: placing someone moves them out of the pod they were in. The family program's people who are in
 * no pod go back to the family pod.
 */
import { useState, type FormEvent } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachPods, getGetCoachPodsQueryKey, useGetCoachPodPosts, getGetCoachPodPostsQueryKey, useCoachPodAction,
  type CoachPods, type CoachPodPosts, type CoachPodActionInput,
} from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';
import { lastTrained, since } from './format';
import { Drawer } from './Shell';

type Pod = CoachPods['pods'][number];
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;

export default function Pods() {
  const date = localToday();
  const me = useMe();
  const qc = useQueryClient();
  const q = useGetCoachPods({ date }, { query: { queryKey: getGetCoachPodsQueryKey({ date }) } });
  const d = q.data as CoachPods | undefined;
  const act = useCoachPodAction();
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const [newName, setNewName] = useState('');
  const open = d?.pods.find((p) => p.id === sp.get('p'));
  const run = (data: CoachPodActionInput, then?: (id?: string) => void) =>
    act.mutate({ data }, { onSuccess: (r) => { qc.invalidateQueries(); then?.((r as { id?: string }).id); } });
  const create = (e: FormEvent) => { e.preventDefault(); if (newName.trim()) run({ action: 'create', name: newName.trim() }, () => setNewName('')); };
  const quiet = d?.pods.filter((p) => p.quiet).length ?? 0;
  const people = d ? d.pods.reduce((n, p) => n + p.members.length, 0) : 0;

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Pods</h1>
        <form className="row" onSubmit={create}>
          <input className="in" style={{ width: 220 }} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New pod name" aria-label="New pod name" />
          <button className="b" type="submit" disabled={!newName.trim() || act.isPending}>Create pod</button>
        </form>
      </div>
      <p className="sub">Small groups that see each other's week and cheer each other on. You place people; each person is in one pod. Move someone with the menu next to their name.</p>
      {act.isError ? <p className="warnbox" role="alert">{errText(act.error, "Couldn't save that.")}</p> : null}
      {!d ? <p className="sub">{q.isError ? "Couldn't load pods." : 'Loading…'}</p> : (
        <>
          <div className="kpi">
            <div><b>{d.pods.length}</b><span className="sub">pods</span></div>
            <div><b>{people}</b><span className="sub">people in a pod</span></div>
            <div><b>{d.unplaced.length}</b><span className="sub">in no pod</span></div>
            <div><b>{quiet}</b><span className="sub">quiet pods</span></div>
          </div>
          {d.requests.length ? (
            <div className="card">
              <h2>Asking to join a pod near them</h2>
              <p className="note">They found the pod under "Pods near you" on the phone. Yes puts them in it (and out of any pod they were in).</p>
              {d.requests.map((r) => (
                <div key={r.athleteId} className="pm">
                  <span><b>{r.name}</b> <span className="note">· {r.area || 'no ZIP'} · asked for <b>{r.podName}</b>{r.distance ? ` (${r.distance})` : ''} · {since(r.createdAt)}</span></span>
                  <span className="row">
                    <button className="b t sm" type="button" disabled={act.isPending} onClick={() => run({ action: 'approve', athleteId: r.athleteId })}>Yes, add them</button>
                    <button className="b g sm" type="button" disabled={act.isPending} onClick={() => run({ action: 'decline', athleteId: r.athleteId })}>No</button>
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {d.unplaced.length ? (
            <div className="card">
              <h2>In no pod</h2>
              <p className="note">They see "You're not in a pod yet" on the phone until you place them.</p>
              {d.unplaced.map((u) => (
                <div key={u.id} className="pm">
                  <span><b>{u.name}</b> <span className="note">· {u.programName}{u.area ? ` · ${u.area}` : ''}</span>
                    {u.nearest.length ? <span className="note"> · nearest: {u.nearest.map((n) => `${n.name} (${n.distance})`).join(', ')}</span> : null}</span>
                  <PlaceMenu pods={d.pods} current={null} onPick={(podId) => podId && run({ action: 'place', athleteId: u.id, podId })} />
                </div>
              ))}
            </div>
          ) : null}
          <div className="grid">
            {d.pods.map((p) => (
              <div key={p.id} className="card">
                <div className="row sp">
                  <h2>{p.name}</h2>
                  {p.kind === 'family' ? <span className="pill p-te">Family</span> : null}
                </div>
                {p.kind === 'members' ? (
                  <div className="note">{p.area || 'No area yet (set a ZIP in the chat panel, or members add theirs)'}{p.listed ? '' : ' · hidden from Pods near you'}</div>
                ) : null}
                <div className="row">
                  <span className="note">{p.members.length} {p.members.length === 1 ? 'person' : 'people'} · {p.trainedWeek} trained in the last 7 days · {p.posts7d} {p.posts7d === 1 ? 'post' : 'posts'} this week</span>
                </div>
                {p.quiet ? <div className="warnbox">Quiet: {p.quiet}.</div> : null}
                <div>
                  {p.members.map((m) => (
                    <div key={m.id} className="pm">
                      <span><b>{m.name}</b> <span className="note">· {lastTrained(m.daysSince)}</span></span>
                      <PlaceMenu pods={d.pods} current={p.id} onPick={(podId) => run(podId ? { action: 'place', athleteId: m.id, podId } : { action: 'takeOut', athleteId: m.id })} />
                    </div>
                  ))}
                  {!p.members.length ? <p className="note">Nobody yet. Place people from another pod or from "In no pod".</p> : null}
                </div>
                <div className="row">
                  <button className="b t sm" type="button" onClick={() => navigate(`/pods?p=${p.id}`)}>Open chat{p.lastActivity ? ` · ${since(p.lastActivity)}` : ''}</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {open ? <PodPanel pod={open} head={!!me?.user.isCoach} run={run} busy={act.isPending} onClose={() => navigate('/pods')} /> : null}
    </div>
  );
}

/** "Move to…" for one person: another pod, or no pod. */
function PlaceMenu({ pods, current, onPick }: { pods: Pod[]; current: string | null; onPick: (podId: string | null) => void }) {
  return (
    <select className="in" style={{ width: 'auto', minHeight: 34 }} value="" aria-label="Move to"
      onChange={(e) => { const v = e.target.value; if (v) onPick(v === 'none' ? null : v); }}>
      <option value="">{current ? 'Move to…' : 'Place in…'}</option>
      {pods.filter((p) => p.id !== current).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      {current ? <option value="none">No pod</option> : null}
    </select>
  );
}

/** One pod's chat, rename and delete (head coach), and a post as the coach. */
function PodPanel({ pod, head, run, busy, onClose }: { pod: Pod; head: boolean; run: (d: CoachPodActionInput, then?: (id?: string) => void) => void; busy: boolean; onClose: () => void }) {
  const q = useGetCoachPodPosts({ podId: pod.id }, { query: { queryKey: getGetCoachPodPostsQueryKey({ podId: pod.id }) } });
  const posts = (q.data as CoachPodPosts | undefined)?.posts;
  const [text, setText] = useState('');
  const [pinIt, setPinIt] = useState(false);
  const [name, setName] = useState(pod.name);
  return (
    <Drawer title={pod.name} onClose={onClose}>
      {head ? (
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim() && name.trim() !== pod.name) run({ action: 'rename', podId: pod.id, name: name.trim() }); }}>
          <input className="in" style={{ flex: 1 }} value={name} onChange={(e) => setName(e.target.value)} aria-label="Pod name" />
          <button className="b g sm" type="submit" disabled={busy || !name.trim() || name.trim() === pod.name}>Rename</button>
        </form>
      ) : null}
      {pod.kind === 'members' ? <AreaForm key={pod.id} pod={pod} run={run} busy={busy} /> : null}
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run({ action: 'post', podId: pod.id, body: text.trim(), pinned: pinIt }, () => { setText(''); setPinIt(false); }); }}>
        <label className="f">Post to the pod as the coach
          <textarea className="in" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="A note, a question for the week, a shout-out…" />
        </label>
        <label className="row note"><input type="checkbox" checked={pinIt} onChange={(e) => setPinIt(e.target.checked)} /> Pin to the top of the chat (this week's question; replaces the pinned one)</label>
        <div className="row"><button className="b sm" type="submit" disabled={busy || !text.trim()}>Post</button></div>
      </form>
      <h2>Chat</h2>
      {!posts ? <p className="sub">Loading…</p> : !posts.length ? <p className="note">No posts yet.</p> : posts.map((p) => (
        <div key={p.id} className="card">
          <div className="row sp"><b>{p.pinned ? '📌 ' : ''}{p.author.name}{p.kind === 'best' ? ' · new best' : ''}</b><span className="note">{since(p.createdAt)}</span></div>
          {p.photo ? <img src={p.photo} alt="" style={{ maxWidth: '100%', borderRadius: 12 }} /> : null}
          {p.result ? <div className="okbox"><b>{p.result.title}</b> · {p.result.score}</div> : null}
          {p.body ? <div style={{ whiteSpace: 'pre-wrap' }}>{p.body}</div> : null}
          <div className="row sp">
            <span className="note">💪 {p.cheers} · {p.comments.length} {p.comments.length === 1 ? 'comment' : 'comments'}</span>
            <button className="b g sm" type="button" disabled={busy} onClick={() => run({ action: p.pinned ? 'unpin' : 'pin', postId: p.id })}>{p.pinned ? 'Unpin' : 'Pin to top'}</button>
            {head ? <button className="b g sm" type="button" disabled={busy} onClick={() => { if (window.confirm('Delete this post and its comments?')) run({ action: 'deletePost', postId: p.id }); }}>Delete</button> : null}
          </div>
          {p.comments.map((c) => (
            <div key={c.id} className="pm">
              <span><b>{c.author.name}</b> {c.body}</span>
              {head ? <button className="b g sm" type="button" disabled={busy} onClick={() => { if (window.confirm('Delete this comment?')) run({ action: 'deleteComment', commentId: c.id }); }}>Delete</button> : null}
            </div>
          ))}
        </div>
      ))}
      {head && pod.kind !== 'family' ? (
        <div className="card">
          <h2>Delete pod</h2>
          <p className="note">Its people end up in no pod (anyone in the family program goes back to the family pod), and its chat is deleted.</p>
          <div className="row"><button className="b g sm" type="button" disabled={busy}
            onClick={() => { if (window.confirm(`Delete ${pod.name} and its chat?`)) run({ action: 'delete', podId: pod.id }, onClose); }}>Delete {pod.name}</button></div>
        </div>
      ) : null}
    </Drawer>
  );
}

/** Where a pod is (decision 0037): a home ZIP, or the middle of its members' ZIPs; and whether members can find it. */
function AreaForm({ pod, run, busy }: { pod: Pod; run: (d: CoachPodActionInput, then?: (id?: string) => void) => void; busy: boolean }) {
  const [zip, setZip] = useState(pod.zip ?? '');
  const changed = zip.trim() !== (pod.zip ?? '');
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); if (changed) run({ action: 'setZip', podId: pod.id, zip: zip.trim() || null }); }}>
      <h2>Pods near you</h2>
      <p className="note">Members with a ZIP code within 50 miles see this pod on the phone (name, size, about how far) and can ask to join. You say yes or no.</p>
      <div className="row">
        <label className="f" style={{ flex: 1 }}>Home ZIP code (optional)
          <input className="in" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="e.g. 33431" inputMode="numeric" maxLength={10} />
        </label>
        <button className="b g sm" type="submit" disabled={busy || !changed}>Save</button>
      </div>
      <p className="note">{pod.area ? `Now: ${pod.area}. ` : ''}Empty = the middle of its members' ZIPs. The town of a home ZIP is shown to members.</p>
      <label className="row note"><input type="checkbox" checked={pod.listed} disabled={busy}
        onChange={(e) => run({ action: e.target.checked ? 'list' : 'unlist', podId: pod.id })} /> Show under "Pods near you"</label>
    </form>
  );
}
