/**
 * Members: everyone you coach in one table (program, track, pod, last trained, sign-in), with Add member and a side
 * panel per person (sign-in password, track, links to their history and results). Replaces the old Athletes list and the
 * Account page's family passwords; equipment and program settings stay on the old Athletes page for now.
 */
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachOverview, getGetCoachOverviewQueryKey, useGetPeople, getGetPeopleQueryKey, usePeopleAction, useSetAthletePassword, getGetMeQueryKey,
  type CoachOverview,
} from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';
import { lastTrained } from './format';
import { Drawer } from './Shell';
import { AnswersCard } from './FirstRun';
import { EmailCard, InvitesDrawer } from './Invites';
import { MembershipCard } from './Billing';

type Member = CoachOverview['members'][number];
type People = { programs: { id: string; name: string; track: string; members: { id: string; track: string | null }[] }[] };
const FILTERS = ['Everyone', 'Minimal Equipment', 'Full equipment', 'No sign-in yet', 'Quiet'] as const;
const niceShort = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;

export default function Members() {
  const date = localToday();
  const q = useGetCoachOverview({ date }, { query: { queryKey: getGetCoachOverviewQueryKey({ date }) } });
  const d = q.data as CoachOverview | undefined;
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('Everyone');
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const open = sp.get('m');
  const list = (d?.members ?? []).filter((m) => filter === 'Everyone' || (filter === 'No sign-in yet' ? !m.hasPassword : filter === 'Quiet' ? !m.isCoach && (m.daysSince === null || m.daysSince >= 4) : m.track === filter));
  const person = d?.members.find((m) => m.id === open);
  const trainedWeek = d ? d.members.filter((m) => m.daysSince !== null && m.daysSince < 7).length : 0;
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp"><h1>Members</h1><div className="row"><button className="b g" type="button" onClick={() => setInviting(true)}>Invite links</button><button className="b" type="button" onClick={() => setAdding(true)}>Add member</button></div></div>
      {!d ? <p className="sub">{q.isError ? "Couldn't load members." : 'Loading…'}</p> : (
        <>
          <div className="kpi">
            <div><b>{d.members.length}</b><span className="sub">people</span></div>
            <div><b>{d.members.filter((m) => m.track === 'Minimal Equipment').length}</b><span className="sub">on Minimal Equipment</span></div>
            <div><b>{trainedWeek}</b><span className="sub">logged in the last 7 days</span></div>
            <div><b>{d.members.filter((m) => !m.hasPassword).length}</b><span className="sub">can't sign in yet</span></div>
          </div>
          <div className="tabs" role="group" aria-label="Show">{FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
          <div className="card scroll">
            <table className="t">
              <thead><tr><th>Name</th><th>Program</th><th>Track</th><th>Pod</th><th>Last trained</th><th>Sign-in</th></tr></thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className="click" tabIndex={0} onClick={() => navigate(`/members?m=${m.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/members?m=${m.id}`); }}>
                    <td><b>{m.name}</b>{m.isCoach ? <span className="note"> · coach</span> : null}</td>
                    <td>{m.programName}</td>
                    <td>{m.track === 'Minimal Equipment' ? <span className="pill p-te">Minimal Equipment</span> : m.track}</td>
                    <td>{m.pod ?? <span className="note">none</span>}</td>
                    <td>{m.pausedUntil ? <span className="pill p-te">Paused until {niceShort(m.pausedUntil)}</span> : m.isCoach || (m.daysSince !== null && m.daysSince < 4) ? lastTrained(m.daysSince) : <span className="pill p-or">{lastTrained(m.daysSince)}</span>}</td>
                    <td>{m.hasPassword ? 'Set' : <span className="pill p-or">No password</span>}</td>
                  </tr>
                ))}
                {!list.length ? <tr><td colSpan={6} className="note">No one here.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </>
      )}
      {person ? <PersonPanel m={person} onClose={() => navigate('/members')} /> : null}
      {inviting ? <InvitesDrawer onClose={() => setInviting(false)} /> : null}
      {adding ? <AddMember onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); navigate(`/members?m=${id}`); }} /> : null}
    </div>
  );
}

function PersonPanel({ m, onClose }: { m: Member; onClose: () => void }) {
  const qc = useQueryClient();
  const me = useMe();
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const own = (people.data as People | undefined)?.programs.flatMap((p) => p.members).find((x) => x.id === m.id)?.track ?? '';
  const act = usePeopleAction();
  const pw = useSetAthletePassword();
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) }); qc.invalidateQueries({ queryKey: getGetPeopleQueryKey() }); };
  const setPassword = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const value = String(new FormData(form).get('pw') ?? '');
    setMsg(null);
    pw.mutate({ athleteId: m.id, data: { newPassword: value } }, { onSuccess: () => { form.reset(); setMsg(`Password saved. ${m.name.split(' ')[0]} signs in with the first name "${m.name.split(' ')[0]}".`); refresh(); } });
  };
  const setTrack = (track: string) => act.mutate({ action: 'editAthlete', data: { athleteId: m.id, track } }, { onSuccess: () => { setMsg('Track saved. Their Today follows it from the next planned day.'); refresh(); } });
  return (
    <Drawer title={m.name} onClose={onClose}>
      <div className="sub">{m.programName === m.track ? m.programName : `${m.programName} · ${m.track}`} · {m.pod ? `pod: ${m.pod}` : 'no pod'} · last trained {lastTrained(m.daysSince).toLowerCase()}{m.pausedUntil ? ` · paused until ${niceShort(m.pausedUntil)}` : ''}</div>
      {msg ? <div className="okbox" role="status">{msg}</div> : null}
      <div className="card">
        <h2>Sign-in</h2>
        <div className="note">{m.hasPassword ? 'A password is set. Setting a new one signs them out on their other devices.' : 'No password yet: they cannot sign in to the app.'} Tell them the password in person.</div>
        <form className="row" onSubmit={setPassword}>
          <input className="in" style={{ flex: 1 }} name="pw" type="text" autoComplete="off" minLength={8} required placeholder="New password (8+ characters)" aria-label={`New password for ${m.name}`} />
          <button className="b t sm" type="submit" disabled={pw.isPending}>Set password</button>
        </form>
        {pw.isError ? <div className="warnbox">{errText(pw.error, 'Could not save the password.')}</div> : null}
      </div>
      {me?.user.isCoach ? (
        <div className="card">
          <h2>Track</h2>
          <select className="in" value={own} onChange={(e) => setTrack(e.target.value)} disabled={act.isPending} aria-label="Track">
            <option value="">The program's ({m.programName})</option>
            <option value="minimal">Minimal Equipment (home versions of the family plan)</option>
            <option value="full">Full equipment</option>
          </select>
          {act.isError ? <div className="warnbox">{errText(act.error, 'Could not save.')}</div> : null}
        </div>
      ) : null}
      <EmailCard key={m.id} athleteId={m.id} name={m.name.split(' ')[0]!} email={m.email} />
      <MembershipCard key={`ms-${m.id}`} athleteId={m.id} name={m.name.split(' ')[0]!} label={m.membership} />
      <AnswersCard a={m.intake} name={m.name.split(' ')[0]!} />
      <div className="card">
        <h2>More</h2>
        <div className="row">
          <Link className="b g sm" href={`/history?a=${m.id}`}>History</Link>
          <Link className="b g sm" href={`/today?a=${m.id}`}>Log a result</Link>
          <Link className="b g sm" href={`/fitness?a=${m.id}`}>Fitness</Link>
          <Link className="b g sm" href={`/messages?athlete=${m.id}`}>Messages</Link>
        </div>
        <div className="note">Birth date, units, program and equipment are still on the old <Link href="/athletes">Athletes</Link> page.</div>
      </div>
    </Drawer>
  );
}

function AddMember({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const qc = useQueryClient();
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const programs = (people.data as People | undefined)?.programs ?? [];
  const act = usePeopleAction();
  const minimal = programs.find((p) => p.track === 'minimal');
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const data: Record<string, string> = {};
    for (const k of ['name', 'sex', 'birthDate', 'units', 'program']) data[k] = String(f.get(k) ?? '');
    act.mutate({ action: 'addAthlete', data }, {
      onSuccess: (r) => {
        qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) });
        qc.invalidateQueries({ queryKey: getGetPeopleQueryKey() }); qc.invalidateQueries({ queryKey: getGetMeQueryKey() });
        onAdded(String((r as { athleteId?: string }).athleteId ?? ''));
      },
    });
  };
  return (
    <Drawer title="Add member" onClose={onClose}>
      <form className="card" onSubmit={submit}>
        <label className="f">Name <input className="in" name="name" required placeholder="First and last name" /></label>
        <div className="note">They sign in with their first name, so it must be different from everyone else's.</div>
        <label className="f">Sex (for Rx loads) <select className="in" name="sex" required defaultValue="female"><option value="female">Female</option><option value="male">Male</option></select></label>
        <label className="f">Birth date <input className="in" type="date" name="birthDate" /></label>
        <label className="f">Units <select className="in" name="units" defaultValue="lb"><option value="lb">lb</option><option value="kg">kg</option></select></label>
        <label className="f">Program <select className="in" name="program" defaultValue={minimal?.id ?? 'new'} key={minimal?.id ?? 'none'}>
          {programs.map((p) => <option key={p.id} value={p.id}>Join {p.name}</option>)}
          <option value="new">A new program of their own</option>
        </select></label>
        <button className="b" type="submit" disabled={act.isPending}>Add member</button>
        {act.isError ? <div className="warnbox">{errText(act.error, 'Could not add.')}</div> : null}
        <div className="note">Next, set their password in the panel that opens.</div>
      </form>
    </Drawer>
  );
}
