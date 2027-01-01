/**
 * App use (decision 0075): who gets into the app, from the Home Screen icon or only the browser, and who seems stuck, on
 * top. From the activity the app records (decision 0074). More of the app's use comes to this page later.
 */
import { useLocation } from 'wouter';
import { useGetCoachAppUse, getGetCoachAppUseQueryKey, type CoachAppUse, type CoachAppUseMember } from '@workspace/api-client-react';
import { showPhone } from '@workspace/fitness-core';
import { shortDay, since } from './format';

const WAY = { app: 'iPhone app', icon: 'Icon', browser: 'Browser only' } as const;
const phoneOf = (x: { device: string | null; browser: string | null }) => [x.device, x.browser].filter(Boolean).join(', ') || 'Unknown';
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

export default function AppUse() {
  // Opened to see how things are now: ask again each time.
  const q = useGetCoachAppUse({ query: { queryKey: getGetCoachAppUseQueryKey(), staleTime: 0 } });
  const d = q.data as CoachAppUse | undefined;
  const [, navigate] = useLocation();
  if (!d) return <><h1>App use</h1><p className="sub">{q.isError ? "Couldn't load it. Try again in a minute." : 'Loading…'}</p></>;
  const seen = d.members.filter((m) => m.visits > 0);
  const way = (w: CoachAppUseMember['way']) => seen.filter((m) => m.way === w).length;
  const stuck = d.members.filter((m) => m.stuck).length;
  const inApp = way('app');
  return (
    <>
      <div className="row sp"><h1>App use</h1></div>
      <p className="sub">{d.since ? `Members only, without coaches and family. Recorded since ${shortDay(d.since)}; earlier visits aren't known.` : 'Nothing is recorded yet. It starts when the version of the app that records visits is published.'}</p>
      <div className="kpi">
        <div><b>{seen.length}</b><span className="sub">of {d.members.length} opened the app</span></div>
        <div><b>{way('icon')}</b><span className="sub">use the Home Screen icon{inApp ? ` · ${inApp} the iPhone app` : ''}</span></div>
        <div><b>{way('browser')}</b><span className="sub">only the browser</span></div>
        <div><b>{stuck}</b><span className="sub">may need a hand</span></div>
      </div>
      <section className="card scroll">
        <h2>Members</h2>
        <table className="t cards">
          <thead><tr><th>Name</th><th>Needs a hand?</th><th>Last opened</th><th>Opens it from</th><th>Phone</th><th>Signed in again</th><th>Failed tries</th><th>Workouts</th></tr></thead>
          <tbody>
            {d.members.map((m) => (
              <tr key={m.id} className="click" tabIndex={0} onClick={() => navigate(`/members?m=${m.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/members?m=${m.id}`); }}>
                <td><b>{m.name}</b><div className="note">{m.joinedAt ? `Joined ${shortDay(m.joinedAt)}` : null}{m.phone ? `${m.joinedAt ? ' · ' : ''}${showPhone(m.phone)}` : null}</div></td>
                <td className={m.stuck ? undefined : 'wide-only'}>{m.stuck ? <span className="pill p-or">{m.stuck.text}</span> : <span className="note">–</span>}</td>
                <td className="end">{m.lastOpened ? since(m.lastOpened) : <span className="note">Not seen yet</span>}</td>
                <td data-l="From">{m.way ? <span className={m.way === 'browser' ? 'pill' : 'pill p-te'}>{WAY[m.way]}</span> : <span className="note">–</span>}{m.way === 'browser' && m.iconOffer ? <div className="note">{m.iconOffer === 'open' ? 'Looked at how to add the icon' : m.iconOffer === 'done' ? 'Says the icon is on their phone' : 'Said "Not now" to the icon'}</div> : null}</td>
                <td data-l="Phone">{m.visits ? phoneOf(m) : <span className="note">–</span>}</td>
                <td data-l="Signed in again">{m.signedInAgain}</td>
                <td data-l="Failed tries">{m.failed}</td>
                <td data-l="Workouts">{m.workouts}</td>
              </tr>
            ))}
            {!d.members.length ? <tr><td colSpan={8} className="note">No members yet.</td></tr> : null}
          </tbody>
        </table>
        <p className="note">"Signed in again" and "Failed tries" count the last 14 days. The Home Screen icon on an iPhone needs one sign-in of its own, so 1 is normal.</p>
      </section>
      <section className="card scroll">
        <h2>Asked for a code, never got in</h2>
        <p className="note">In the last 14 days. We see the phone, not who it was: they never signed in on it.</p>
        {!d.lost.length ? <p className="note">Nobody.</p> : (
          <>
            <p>{people(d.lost.length)}</p>
            <table className="t cards">
              <thead><tr><th>When</th><th>Where</th><th>Phone</th></tr></thead>
              <tbody>
                {d.lost.map((x, i) => <tr key={i}><td><b>{since(x.at)}</b></td><td>{x.signup ? 'Signing up on the join page' : x.icon ? 'Signing in from the Home Screen icon' : 'Signing in in the browser'}</td><td>{phoneOf(x)}</td></tr>)}
              </tbody>
            </table>
          </>
        )}
      </section>
    </>
  );
}
