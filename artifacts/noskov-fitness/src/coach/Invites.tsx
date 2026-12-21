/**
 * Invite links (decision 0033): sign-up is by invite until subscriptions exist. Members have their own link (friends
 * join their pod); coaches make links here with a label, program, pod, free days and a number of uses.
 */
import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachInvites, getGetCoachInvitesQueryKey, useCoachInviteAction, useGetCoachPods, getGetCoachPodsQueryKey, useGetPeople, getGetPeopleQueryKey,
  useSetMemberEmail, getGetCoachOverviewQueryKey, type CoachInvites, type CoachPods,
} from '@workspace/api-client-react';
import { localToday } from '@/lib/session';
import { Drawer } from './Shell';

const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;

export function InvitesDrawer({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const date = localToday();
  const q = useGetCoachInvites({ query: { queryKey: getGetCoachInvitesQueryKey() } });
  const pods = useGetCoachPods({ date }, { query: { queryKey: getGetCoachPodsQueryKey({ date }) } });
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const programs = ((people.data as { programs?: { id: string; name: string }[] } | undefined)?.programs ?? []);
  const act = useCoachInviteAction();
  const [copied, setCopied] = useState<string | null>(null);
  const d = q.data as CoachInvites | undefined;
  const run = (data: Parameters<typeof act.mutate>[0]['data']) => act.mutate({ data }, { onSuccess: (r) => qc.setQueryData(getGetCoachInvitesQueryKey(), r) });
  const create = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const max = String(f.get('maxUses') ?? '').trim();
    run({ action: 'create', label: String(f.get('label') ?? ''), programId: String(f.get('programId') ?? '') || null, podId: String(f.get('podId') ?? '') || null,
      trialDays: Number(f.get('trialDays') ?? 30), maxUses: max ? Number(max) : null });
    e.currentTarget.reset();
  };
  const copy = (url: string) => { void navigator.clipboard?.writeText(url); setCopied(url); };
  return (
    <Drawer title="Invite links" onClose={onClose}>
      <div className="note">Until payments are set up, people can only join with an invite link. Members share their own link from the app (Profile → Invite a friend); friends land in their pod.</div>
      <form className="card" onSubmit={create}>
        <h2>New link</h2>
        <label className="f">Label (only you see it) <input className="in" name="label" placeholder="Olga's friends, December" maxLength={80} /></label>
        <label className="f">Program <select className="in" name="programId" defaultValue={programs.find((p) => /minimal/i.test(p.name))?.id ?? ''}>
          <option value="">Minimal Equipment (default)</option>
          {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        <label className="f">Pod <select className="in" name="podId" defaultValue="">
          <option value="">None: I'll place them</option>
          {((pods.data as CoachPods | undefined)?.pods ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        <div className="row">
          <label className="f" style={{ flex: 1 }}>Free days <input className="in" type="number" name="trialDays" min={0} max={365} defaultValue={30} /></label>
          <label className="f" style={{ flex: 1 }}>How many people <input className="in" type="number" name="maxUses" min={1} max={1000} placeholder="No limit" /></label>
        </div>
        <button className="b" type="submit" disabled={act.isPending}>Make link</button>
        <div className="note">Free days start counting when subscriptions arrive; for now everyone with an account trains free.</div>
        {act.isError ? <div className="warnbox">{errText(act.error, 'Could not save.')}</div> : null}
      </form>
      <div className="card">
        <h2>Links</h2>
        {!d ? <div className="note">Loading…</div> : !d.invites.length ? <div className="note">No links yet.</div> : d.invites.map((i) => (
          <div key={i.code} className="item" style={{ opacity: i.disabled ? 0.55 : 1 }}>
            <div><b>{i.label ?? (i.kind === 'member' ? `${i.inviter}'s link` : 'Coach link')}</b> <span className="note">· {i.uses}{i.maxUses ? ` of ${i.maxUses}` : ''} joined · {i.noCard ? `no card, works through ${i.expiresOn}` : `${i.trialDays} free days`}{i.program ? ` · ${i.program}` : ''}{i.pod ? ` · pod ${i.pod}` : ''}</span></div>
            <div className="note" style={{ wordBreak: 'break-all' }}>{i.url}</div>
            <div className="row">
              <button className="b g sm" type="button" onClick={() => copy(i.url)}>{copied === i.url ? 'Copied' : 'Copy link'}</button>
              <button className="b g sm" type="button" onClick={() => run({ action: i.disabled ? 'enable' : 'disable', code: i.code })}>{i.disabled ? 'Turn back on' : 'Turn off'}</button>
            </div>
          </div>
        ))}
      </div>
    </Drawer>
  );
}

export function EmailCard({ athleteId, name, email }: { athleteId: string; name: string; email: string | null | undefined }) {
  const qc = useQueryClient();
  const save = useSetMemberEmail();
  const [value, setValue] = useState(email ?? '');
  const [ok, setOk] = useState(false);
  return (
    <div className="card">
      <h2>Email</h2>
      <div className="note">{name} signs in to the app with a code sent to this email.{email ? '' : ' Without one, only name and password work.'}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setOk(false); save.mutate({ data: { athleteId, email: value.trim() || null } }, { onSuccess: () => { setOk(true); void qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) }); } }); }}>
        <input className="in" style={{ flex: 1 }} type="email" value={value} onChange={(e) => { setValue(e.target.value); setOk(false); }} placeholder="name@example.com" aria-label={`Email for ${name}`} />
        <button className="b t sm" type="submit" disabled={save.isPending || value.trim() === (email ?? '')}>{value.trim() ? 'Save email' : 'Remove'}</button>
      </form>
      {ok ? <div className="okbox" role="status">Saved.</div> : null}
      {save.isError ? <div className="warnbox">{errText(save.error, 'Could not save the email.')}</div> : null}
    </div>
  );
}
