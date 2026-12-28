/**
 * Members: everyone you coach in one table (program, track, pod, last trained, membership, sign-in), with paying /
 * free-days / needs-attention filters and the monthly total, Add member and a side
 * panel per person (sign-in password, track, links to their history and results). Replaces the old Athletes list and the
 * Account page's family passwords; equipment and program settings stay on the old Athletes page for now.
 */
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachOverview, getGetCoachOverviewQueryKey, useGetPeople, getGetPeopleQueryKey, usePeopleAction, useSetAthletePassword, useSetMemberZip, useSetMemberPark, getGetMeQueryKey,
  type CoachCompanion, type CoachOverview,
} from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';
import { showPhone } from '@workspace/fitness-core';
import { lastTrained } from './format';
import { Drawer } from './Shell';
import { AnswersCard } from './FirstRun';
import { EmailCard, InvitesDrawer } from './Invites';
import { MemberDetailsCard } from './Details';
import { MembershipCard } from './Billing';
import { FOOD, FoodChoice, STATE, useCompanion } from './CompanionCard';

type Member = CoachOverview['members'][number];
type Archived = { id: string; name: string; email: string | null; phone: string | null; archivedAt: string; lastTrained: string | null; results: number; paymentDue: boolean };
type People = { archived?: Archived[]; programs: { id: string; name: string; track: string; family?: boolean; members: { id: string; track: string | null; birthYear?: number | null }[] }[] };
const FILTERS = ['Everyone', 'Paying', 'Free days', 'WhatsApp group', 'Website', 'Friends', 'Needs attention', 'Minimal Equipment', 'Full equipment', 'No sign-in yet', 'Quiet', 'Archived'] as const;
type Filter = (typeof FILTERS)[number];
/** Can open the app: a password (first name + password) or an email for codes. */
const canSignIn = (m: Member) => m.hasPassword || !!m.email;
const paying = (m: Member) => m.billing.state === 'subscribed' || m.billing.state === 'past_due';
const cancelling = (m: Member) => m.billing.state === 'subscribed' && m.billing.detail.includes('cancelled');
const attention = (m: Member) => m.billing.state === 'past_due' || m.billing.state === 'ended' || cancelling(m);
/** How they came in, in a person's panel. */
const CAME: Record<string, string> = { group: 'came through the WhatsApp group link', website: 'came from the website' };
const matches = (m: Member, f: Filter) => {
  switch (f) {
    case 'Everyone': return true;
    case 'Paying': return paying(m);
    case 'Free days': return m.billing.state === 'free' || m.billing.trialing;
    case 'WhatsApp group': return m.source?.kind === 'group';
    case 'Website': return m.source?.kind === 'website';
    case 'Friends': return m.source?.kind === 'friend';
    case 'Needs attention': return attention(m);
    case 'Archived': return false; // their own list, below
    case 'No sign-in yet': return !canSignIn(m);
    case 'Quiet': return !m.isCoach && (m.daysSince === null || m.daysSince >= 4);
    default: return m.track === f;
  }
};
const dollars = (cents: number) => `$${(cents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
/** The Membership cell: what they are on, and the date that matters. */
function MembershipCell({ m }: { m: Member }) {
  const b = m.billing;
  if (b.state === 'family' || b.state === 'added') return <span className="note">{m.membership}</span>;
  if (b.state === 'comped') return <span className="pill p-te">On the house</span>;
  if (b.state === 'free') return <span>{m.membership}</span>;
  if (b.state === 'ended') return <span className="pill p-or">Free days over</span>;
  if (b.state === 'past_due') return <span className="pill p-or">Payment problem</span>;
  const price = m.membership.replace(/^Founding member, /, '').replace(' a month', '/mo');
  const when = b.detail.split(',')[0]!.replace(/\.$/, '').replace(' You cancelled; you keep access until then', '');
  return <span><span className={attention(m) ? 'pill p-or' : 'pill p-te'}>{cancelling(m) ? 'Cancelled' : b.trialing ? 'Trial' : 'Paying'} · {price}</span>{when ? <span className="note"> {when}</span> : null}</span>;
}
/** Which version of Food they have, and whether they started. */
function FoodCell({ p }: { p?: CoachCompanion['people'][number] }) {
  if (!p || p.food === 'off') return <span className="note">{p?.under18 ? 'Under 18' : '–'}</span>;
  return <><span className={`pill ${p.food === 'assistant' ? 'p-te' : ''}`}>{FOOD[p.food]}</span>{p.state === 'on' ? null : <div className="note">{STATE[p.state]}</div>}</>;
}
const niceShort = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;

export default function Members() {
  const date = localToday();
  const q = useGetCoachOverview({ date }, { query: { queryKey: getGetCoachOverviewQueryKey({ date }) } });
  const d = q.data as CoachOverview | undefined;
  const { d: food } = useCompanion();
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const archived = (people.data as People | undefined)?.archived ?? [];
  const [filter, setFilter] = useState<Filter>('Everyone');
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const open = sp.get('m');
  const list = (d?.members ?? []).filter((m) => matches(m, filter));
  // The totals count the people the filter shows.
  const payingNow = list.filter((m) => m.billing.monthlyCents > 0);
  const mrr = payingNow.reduce((n, m) => n + m.billing.monthlyCents, 0);
  const onFree = list.filter((m) => m.billing.state === 'free' || m.billing.trialing).length;
  const trainedWeek = list.filter((m) => m.daysSince !== null && m.daysSince < 7).length;
  const person = d?.members.find((m) => m.id === open);
  const gone = person ? undefined : archived.find((a) => a.id === open);
  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp"><h1>Members</h1><div className="row"><button className="b g" type="button" onClick={() => setInviting(true)}>Invite links</button><button className="b" type="button" onClick={() => setAdding(true)}>Add member</button></div></div>
      {!d ? <p className="sub">{q.isError ? "Couldn't load members." : 'Loading…'}</p> : (
        <>
          <div className="kpi">
            <div><b>{filter === 'Archived' ? archived.length : list.length}</b><span className="sub">{filter === 'Everyone' ? 'people' : filter === 'Archived' ? 'archived' : `${filter} · of ${d.members.length}`}</span></div>
            <div><b>{payingNow.length}</b><span className="sub">paying · {dollars(mrr)} a month</span></div>
            <div><b>{onFree}</b><span className="sub">in their free days</span></div>
            <div><b>{trainedWeek}</b><span className="sub">logged in the last 7 days</span></div>
          </div>
          <div className="tabs" role="group" aria-label="Show">{FILTERS.map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}{f === 'Archived' && archived.length ? ` (${archived.length})` : ''}</button>)}</div>
          {filter === 'Archived' ? <ArchivedList list={archived} onOpen={(id) => navigate(`/members?m=${id}`)} /> : <div className="card scroll">
            <table className="t cards">
              <thead><tr><th>Name</th><th>Program</th><th>Track</th><th>Pod</th><th>ZIP</th><th>Last trained</th><th>Membership</th><th>Food</th><th>Sign-in</th></tr></thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id} className="click" tabIndex={0} onClick={() => navigate(`/members?m=${m.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/members?m=${m.id}`); }}>
                    <td><b>{m.name}</b>{m.isCoach ? <span className="note"> · coach</span> : null}{m.source ? <div className="note">{m.source.label}</div> : null}</td>
                    <td className="wide-only">{m.programName}</td>
                    <td>{m.track === 'Minimal Equipment' ? <span className="pill p-te">Minimal Equipment</span> : m.track}</td>
                    <td data-l="Pod">{m.pod ?? <span className="note">none</span>}</td>
                    <td className="wide-only">{m.zip ? <span title={m.area || undefined}>{m.zip}</span> : <span className="note">–</span>}</td>
                    <td className="end">{m.pausedUntil ? <span className="pill p-te">Paused until {niceShort(m.pausedUntil)}</span> : m.isCoach || (m.daysSince !== null && m.daysSince < 4) ? lastTrained(m.daysSince) : <span className="pill p-or">{lastTrained(m.daysSince)}</span>}</td>
                    <td><MembershipCell m={m} /></td>
                    <td className="wide-only"><FoodCell p={food?.people.find((p) => p.id === m.id)} /></td>
                    <td data-l="Sign-in" className={m.email || m.hasPassword ? 'wide-only' : undefined}>{m.email ? 'Email' : m.hasPassword ? 'Password' : <span className="pill p-or">Not yet</span>}</td>
                  </tr>
                ))}
                {!list.length ? <tr><td colSpan={9} className="note">No one here.</td></tr> : null}
              </tbody>
            </table>
          </div>}
        </>
      )}
      {person ? <PersonPanel key={person.id} m={person} food={sp.get('food')} onClose={() => navigate('/members')} /> : null}
      {gone ? <ArchivedPanel key={gone.id} a={gone} onClose={() => navigate('/members')} /> : null}
      {inviting ? <InvitesDrawer onClose={() => setInviting(false)} /> : null}
      {adding ? <AddMember onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); navigate(`/members?m=${id}`); }} /> : null}
    </div>
  );
}

function PersonPanel({ m, food, onClose }: { m: Member; food: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const me = useMe();
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const inFamily = (people.data as People | undefined)?.programs.find((p) => p.family)?.members.find((x) => x.id === m.id);
  const adult = !!inFamily?.birthYear && inFamily.birthYear <= new Date().getFullYear() - 18;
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
      {m.phone || m.source ? <div className="sub">{m.phone ? <>Phone: <a href={`tel:${m.phone}`}>{showPhone(m.phone)}</a></> : 'No phone yet'}{m.source ? ` · ${CAME[m.source.kind] ?? m.source.label}` : ''}</div> : null}
      {msg ? <div className="okbox" role="status">{msg}</div> : null}
      <NameCard key={`name-${m.name}`} id={m.id} name={m.name} />
      <div className="card">
        <h2>Sign-in</h2>
        <div className="note">{m.hasPassword ? 'A password is set. Setting a new one signs them out on their other devices.' : m.email ? 'They sign in with a code sent to their email; a password is optional.' : 'No password or email yet: they cannot sign in to the app.'} Tell them the password in person.</div>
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
            <option value="">The program's: {m.programTrack}</option>
            <option value="minimal">Minimal Equipment (home versions of the family plan)</option>
            <option value="full">Full equipment</option>
          </select>
          {act.isError ? <div className="warnbox">{errText(act.error, 'Could not save.')}</div> : null}
        </div>
      ) : null}
      <EmailCard key={m.id} athleteId={m.id} name={m.name.split(' ')[0]!} email={m.email} />
      <ZipCard key={`zip-${m.id}`} athleteId={m.id} name={m.name.split(' ')[0]!} zip={m.zip ?? null} area={m.area ?? ''} />
      <ParkCard key={`park-${m.id}`} athleteId={m.id} name={m.name.split(' ')[0]!} on={!!m.sundayPark} />
      <MembershipCard key={`ms-${m.id}`} athleteId={m.id} name={m.name.split(' ')[0]!} label={m.membership} />
      <FoodChoice key={`fj-${m.id}`} athleteId={m.id} name={m.name.split(' ')[0]!} start={food} />
      <MemberDetailsCard key={`det-${m.id}`} athleteId={m.id} name={m.name.split(' ')[0]!} />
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
      {me?.user.isCoach && inFamily && m.id !== me.user.id && (m.isCoach || adult) ? <HeadCoachCard id={m.id} name={m.name.split(' ')[0]!} on={m.isCoach} /> : null}
      {me?.user.isCoach && !m.isCoach && m.billing.state !== 'family' ? <LeaveCard id={m.id} name={m.name.split(' ')[0]!} onDone={onClose} /> : null}
    </Drawer>
  );
}

/** First and last name; the first word is the first name. */
function NameCard({ id, name }: { id: string; name: string }) {
  const qc = useQueryClient();
  const act = usePeopleAction();
  const [first, setFirst] = useState(name.split(' ')[0]!);
  const [last, setLast] = useState(name.split(' ').slice(1).join(' '));
  const next = `${first.trim()} ${last.trim()}`.trim();
  return (
    <div className="card">
      <h2>Name</h2>
      {name.includes(' ') ? null : <div className="note">No last name yet.</div>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); act.mutate({ action: 'editAthlete', data: { athleteId: id, firstName: first, lastName: last } }, { onSuccess: () => void qc.invalidateQueries() }); }}>
        <input className="in" style={{ flex: 1, minWidth: 110 }} value={first} onChange={(e) => setFirst(e.target.value)} required maxLength={40} autoComplete="off" placeholder="First name" aria-label="First name" />
        <input className="in" style={{ flex: 1, minWidth: 110 }} value={last} onChange={(e) => setLast(e.target.value)} maxLength={40} autoComplete="off" placeholder="Last name" aria-label="Last name" />
        <button className="b t sm" type="submit" disabled={act.isPending || next === name}>Save name</button>
      </form>
      {act.isError ? <div className="warnbox">{errText(act.error, 'Could not save the name.')}</div> : null}
    </div>
  );
}

/** Full access to the console for another adult of the family (decision 0071). */
function HeadCoachCard({ id, name, on }: { id: string; name: string; on: boolean }) {
  const qc = useQueryClient();
  const act = usePeopleAction();
  const [sure, setSure] = useState(false);
  const set = () => act.mutate({ action: 'setHeadCoach', data: { athleteId: id, on: on ? 'no' : 'yes' } }, { onSuccess: () => { setSure(false); void qc.invalidateQueries(); } });
  return (
    <div className="card">
      <h2>Head coach</h2>
      <div className="note">{on ? `${name} is a head coach: the same access as you, to every member, program and setting.` : `${name} sees only the people in the programs ${name} coaches. A head coach has the same access as you: every member, challenge and program, and also passwords, prices, archive and delete.`} Food journals stay with the coach each person agreed to.</div>
      <div className="row">
        {sure ? <><button className="b sm" type="button" disabled={act.isPending} onClick={set}>{on ? `Yes, take it back from ${name}` : `Yes, make ${name} a head coach`}</button><button className="b g sm" type="button" onClick={() => setSure(false)}>Cancel</button></>
          : <button className={`b ${on ? 'g' : 't'} sm`} type="button" onClick={() => setSure(true)}>{on ? 'Take back head coach access' : `Make ${name} a head coach`}</button>}
      </div>
      {act.isError ? <div className="warnbox">{errText(act.error, 'Could not save.')}</div> : null}
    </div>
  );
}

const day = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/** Everything that lists people, after someone was archived, brought back or deleted. */
function useLeave() {
  const qc = useQueryClient();
  const act = usePeopleAction();
  const run = (action: 'archiveAthlete' | 'restoreAthlete' | 'deleteAthlete', data: Record<string, string>, done: () => void) =>
    act.mutate({ action, data }, { onSuccess: () => { done(); void qc.invalidateQueries(); } });
  return { act, run };
}

/** Archive (undoable) and delete (for good), at the bottom of someone's panel (decision 0070). */
function LeaveCard({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const { act, run } = useLeave();
  const [sure, setSure] = useState(false);
  return (
    <>
      <div className="card">
        <h2>Archive</h2>
        <div className="note">For someone who stopped paying. {name} leaves Members, the pod and challenge boards. Workouts and results are kept, and you can bring {name} back any time. In the app {name} sees that the membership has ended, with a button to subscribe again.</div>
        <div className="row">
          {sure ? <><button className="b sm" type="button" disabled={act.isPending} onClick={() => run('archiveAthlete', { athleteId: id }, onDone)}>Yes, archive {name}</button><button className="b g sm" type="button" onClick={() => setSure(false)}>Cancel</button></>
            : <button className="b t sm" type="button" onClick={() => setSure(true)}>Archive {name}</button>}
        </div>
        {act.isError ? <div className="warnbox">{errText(act.error, 'Could not archive.')}</div> : null}
      </div>
      <DeleteCard id={id} name={name} onDone={onDone} />
    </>
  );
}

function DeleteCard({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const { act, run } = useLeave();
  const [word, setWord] = useState('');
  return (
    <div className="card">
      <h2>Delete for good</h2>
      <div className="note">For test accounts, or someone who asks to be erased. The account, results, pod posts, messages and photos are gone and can't be brought back. A subscription in Stripe is cancelled at once, without a refund.</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); run('deleteAthlete', { athleteId: id, confirm: word }, onDone); }}>
        <input className="in" style={{ flex: 1 }} value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" placeholder="Type DELETE" aria-label={`Type DELETE to delete ${name}`} />
        <button className="b sm" type="submit" disabled={act.isPending || word.trim().toUpperCase() !== 'DELETE'}>Delete {name}</button>
      </form>
      {act.isError ? <div className="warnbox">{errText(act.error, 'Could not delete.')}</div> : null}
    </div>
  );
}

function ArchivedList({ list, onOpen }: { list: Archived[]; onOpen: (id: string) => void }) {
  return (
    <div className="card scroll">
      <table className="t cards">
        <thead><tr><th>Name</th><th>Archived</th><th>Last trained</th><th>Results</th><th>Email</th></tr></thead>
        <tbody>
          {list.map((a) => (
            <tr key={a.id} className="click" tabIndex={0} onClick={() => onOpen(a.id)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(a.id); }}>
              <td><b>{a.name}</b>{a.paymentDue ? <div className="note">Stripe is still trying their card</div> : null}</td>
              <td data-l="Archived">{day(a.archivedAt)}</td>
              <td data-l="Last trained">{a.lastTrained ? day(a.lastTrained) : <span className="note">never</span>}</td>
              <td data-l="Results">{a.results}</td>
              <td className="wide-only">{a.email ?? <span className="note">–</span>}</td>
            </tr>
          ))}
          {!list.length ? <tr><td colSpan={5} className="note">No one is archived. Open someone in Members to archive them.</td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}

function ArchivedPanel({ a, onClose }: { a: Archived; onClose: () => void }) {
  const { act, run } = useLeave();
  const name = a.name.split(' ')[0]!;
  return (
    <Drawer title={a.name} onClose={onClose}>
      <div className="sub">Archived {day(a.archivedAt)} · {a.results} {a.results === 1 ? 'result' : 'results'} saved{a.lastTrained ? ` · last trained ${day(a.lastTrained)}` : ''}</div>
      {a.email || a.phone ? <div className="sub">{[a.email, a.phone ? showPhone(a.phone) : null].filter(Boolean).join(' · ')}</div> : null}
      {a.paymentDue ? <div className="warnbox">Their last payment failed and Stripe may still try the card. If it goes through, {name} comes back by itself. To stop it, cancel the subscription in Stripe.</div> : null}
      <div className="card">
        <h2>Bring back</h2>
        <div className="note">{name} returns to the program, pod and challenges from before. This also happens by itself when {name} subscribes again.</div>
        <div className="row"><button className="b sm" type="button" disabled={act.isPending} onClick={() => run('restoreAthlete', { athleteId: a.id }, onClose)}>Bring {name} back</button></div>
        {act.isError ? <div className="warnbox">{errText(act.error, 'Could not bring them back.')}</div> : null}
      </div>
      <DeleteCard id={a.id} name={name} onDone={onClose} />
    </Drawer>
  );
}

/** Home ZIP: what the member typed in the app (Profile → Nearby pods), editable here. Used for nearby pods. */
function ZipCard({ athleteId, name, zip, area }: { athleteId: string; name: string; zip: string | null; area: string }) {
  const qc = useQueryClient();
  const save = useSetMemberZip();
  const [value, setValue] = useState(zip ?? '');
  const [ok, setOk] = useState<string | null>(null);
  return (
    <div className="card">
      <h2>Home ZIP</h2>
      <div className="note">{zip ? `${zip}${area ? ` · ${area}` : ''}. ` : 'None yet. '}{name} can also set it in the app; nearby pods are measured from it. Other members never see it.</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setOk(null); save.mutate({ data: { athleteId, zip: value.trim() || null } }, { onSuccess: (r) => { setValue(r.zip ?? ''); setOk(r.zip ? `Saved: ${r.zip}${r.area ? ` (${r.area})` : ''}.` : 'ZIP removed.'); void qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) }); } }); }}>
        <input className="in" style={{ width: 120 }} inputMode="numeric" maxLength={10} value={value} onChange={(e) => { setValue(e.target.value); setOk(null); }} placeholder="33431" aria-label={`Home ZIP for ${name}`} />
        <button className="b t sm" type="submit" disabled={save.isPending || value.trim() === (zip ?? '')}>{value.trim() ? 'Save ZIP' : 'Remove'}</button>
      </form>
      {ok ? <div className="okbox" role="status">{ok}</div> : null}
      {save.isError ? <div className="warnbox">{errText(save.error, 'Could not save the ZIP.')}</div> : null}
    </div>
  );
}

function ParkCard({ athleteId, name, on }: { athleteId: string; name: string; on: boolean }) {
  const qc = useQueryClient();
  const save = useSetMemberPark();
  return (
    <div className="card">
      <h2>Sunday park</h2>
      <div className="note">{on ? `${name} comes to the Sunday park workouts and sees the challenge program's Sunday workout.` : `${name} sees Sunday as a rest day. Turn this on for people who come to the park.`} Members can change it in their Profile too.</div>
      <div className="row">
        <button className={`b ${on ? '' : 't'} sm`} type="button" disabled={save.isPending} onClick={() => save.mutate({ data: { athleteId, on: !on } }, { onSuccess: () => void qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) }) })}>
          {on ? 'Comes to the park: turn off' : 'Comes to the park'}
        </button>
      </div>
      {save.isError ? <div className="warnbox">{errText(save.error, 'Could not save.')}</div> : null}
    </div>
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
    data.name = `${String(f.get('first') ?? '').trim()} ${String(f.get('last') ?? '').trim()}`.trim();
    for (const k of ['sex', 'birthDate', 'units', 'program']) data[k] = String(f.get(k) ?? '');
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
        <label className="f">First name <input className="in" name="first" required maxLength={40} /></label>
        <label className="f">Last name <input className="in" name="last" required maxLength={40} /></label>
        <div className="note">With a password they sign in with their first name, or with both names if someone else has the same first name.</div>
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
