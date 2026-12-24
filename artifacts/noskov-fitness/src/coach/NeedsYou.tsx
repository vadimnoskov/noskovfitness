/** Needs you: the new console's home. Only what a person should decide, each with a link to where it gets done. */
import { Link } from 'wouter';
import { useGetCoachOverview, getGetCoachOverviewQueryKey, type CoachOverview } from '@workspace/api-client-react';
import { localToday } from '@/lib/session';
import { niceDate, since } from './format';
import { WeekNote } from './WeekNote';

export default function NeedsYou() {
  const date = localToday();
  const q = useGetCoachOverview({ date }, { query: { queryKey: getGetCoachOverviewQueryKey({ date }), refetchInterval: 60000 } });
  const d = q.data as CoachOverview | undefined;
  const n = d ? d.needs.waiting.length + d.needs.proposed.reduce((s, p) => s + p.days, 0) + d.needs.warnings.length + d.needs.quiet.length + d.needs.podRequests + d.needs.journal.length : 0;
  return (
    <div className="x" style={{ display: 'contents' }}>
      <h1>Needs you</h1>
      <div className="sub">{niceDate(date)}. Things only a person should decide.</div>
      {!d ? <p className="sub">{q.isError ? "Couldn't load. Try again in a moment." : 'Loading…'}</p> : (
        <>
          {n === 0 ? <div className="okbox">All clear. Nothing waits for you right now.</div> : null}
          {d.needs.journal.map((j) => (
            <div className="card" key={j.id} role="alert" style={{ outline: '2px solid var(--or)' }}>
              <div className="row sp"><h2>{j.level === 'urgent' ? 'Urgent: ' : ''}{j.athlete.name}'s food journal</h2><span className="pill p-or">{since(j.createdAt)}</span></div>
              <div>{j.label}. Only you, as their coach, see this.</div>
              <div><Link className="b sm" href={`/journals?a=${j.athlete.id}`}>{j.level === 'urgent' ? 'Open it now' : 'Open'}</Link></div>
            </div>
          ))}
          <div className="card">
            <div className="row sp"><h2>Questions waiting for an answer</h2>{d.needs.waiting.length ? <span className="pill p-or">Members wait for these</span> : null}</div>
            {d.needs.waiting.length ? d.needs.waiting.map((w) => (
              <div className="item" key={w.athlete.id}>
                <div><b>{w.athlete.name}</b> <span className="note">· {since(w.createdAt)}</span></div>
                <div>{w.body}</div>
                <div><Link className="b t sm" href={`/messages?athlete=${w.athlete.id}`}>Answer</Link></div>
              </div>
            )) : <div className="note">No one is waiting. Questions from the phone's Coach tab show here.</div>}
          </div>
          {d.needs.podRequests ? (
            <div className="card">
              <div className="row sp"><h2>Asking to join a pod near them</h2><span className="pill p-or">{d.needs.podRequests}</span></div>
              <div className="note">{d.needs.podRequests === 1 ? 'One member asked' : `${d.needs.podRequests} members asked`} to join a pod close to where they live.</div>
              <div><Link className="b t sm" href="/pods">Answer in Pods</Link></div>
            </div>
          ) : null}
          <WeekNote />
          <div className="grid">
            <div className="card">
              <h2>Program to approve</h2>
              {d.needs.proposed.length ? d.needs.proposed.map((p) => (
                <div key={p.programId}>{p.programName}: <b>{p.days} proposed day{p.days === 1 ? '' : 's'}</b>{p.from ? `, from ${niceDate(p.from)}` : ''}.</div>
              )) : <div className="note">Every planned day is approved.</div>}
              {d.needs.warnings.length ? (
                <div className="warnbox">
                  <b>{d.needs.warnings.length} rule check{d.needs.warnings.length === 1 ? '' : 's'}</b>
                  {d.needs.warnings.slice(0, 4).map((w, i) => <div key={i}>{niceDate(w.date)} ({w.programName}): {w.text}</div>)}
                </div>
              ) : null}
              {d.needs.proposed.length || d.needs.warnings.length ? <div><Link className="b sm" href="/program">Review the program</Link></div> : null}
            </div>
            <div className="card">
              <h2>Gone quiet</h2>
              {d.needs.quiet.length ? d.needs.quiet.map((p) => (
                <div key={p.id} className="row sp">
                  <span><b>{p.name}</b> · {p.daysSince === null ? 'nothing logged yet' : `no result in ${p.daysSince} days`}</span>
                  <Link className="b g sm" href={`/members?m=${p.id}`}>Open</Link>
                </div>
              )) : <div className="note">Everyone logged in the last 4 days.</div>}
              <div className="note">Shows people with no logged result in 4 or more days.</div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
