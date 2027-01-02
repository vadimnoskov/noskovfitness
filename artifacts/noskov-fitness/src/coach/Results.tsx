/** Results (decision 0082): what brought people in, and who stayed. Counted from sign-ups and payments, never from opens. */
import { useState } from 'react';
import { useGetCoachGrowth, getGetCoachGrowthQueryKey, type CoachGrowthRow } from '@workspace/api-client-react';

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const share = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : '');

export default function Results() {
  const [month, setMonth] = useState(''), params = month ? { month } : undefined;
  const q = useGetCoachGrowth(params, { query: { queryKey: getGetCoachGrowthQueryKey(params), staleTime: 0, placeholderData: (x) => x } }), d = q.data;
  if (!d) return <><h1>Results</h1><p className="sub">{q.isError ? "Couldn't load it. Try again in a minute." : 'Loading…'}</p></>;
  const t = d.totals;
  const Tile = ({ n, children }: { n: number; children: string }) => <div><b>{n}</b><span className="sub">{children}{n && n !== t.joined ? ` · ${share(n, t.joined)}` : ''}</span></div>;
  const Cells = ({ r }: { r: CoachGrowthRow }) => <><td data-l="Signed up">{r.joined}</td><td data-l="Trained">{r.trained}</td><td data-l="Trying it, card added">{r.card}</td><td data-l="Paying">{r.paying}</td><td data-l="Left">{r.left}</td></>;
  return (
    <>
      <h1>Results</h1><p className="sub">What brought people in, and who stayed.</p>
      <label className="f" style={{ maxWidth: 320 }}>Signed up in<select className="in" value={month} onChange={(e) => setMonth(e.target.value)}><option value="">All time</option>{d.months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
      <div className="kpi"><Tile n={t.joined}>signed up</Tile><Tile n={t.trained}>trained at least once</Tile><Tile n={t.card}>trying it, card added</Tile><Tile n={t.paying}>paying now</Tile><Tile n={t.left}>left</Tile></div>
      <section className="card scroll"><h2>Where they came from</h2>
        {d.sources.length ? <table className="t cards"><thead><tr><th>Source</th><th>Signed up</th><th>Trained</th><th>Trying it, card added</th><th>Paying</th><th>Left</th></tr></thead>
          <tbody>{d.sources.map((r) => <tr key={r.source}><td><b>{r.source}</b></td><Cells r={r} /></tr>)}</tbody></table> : <p className="note">Nobody signed up in this time.</p>}
        {t.knewUs ? <p className="note">{t.knewUs} of them {t.knewUs === 1 ? 'was' : 'were'} on one of our lists before.</p> : null}
        <p className="note">To see Instagram or YouTube on its own line, make a separate link for it in Members, Invite links, and use that link there.</p></section>
      <section className="card scroll"><h2>What each email did</h2>
        {d.emails.length ? <table className="t cards"><thead><tr><th>Email</th><th>Got it</th><th>Clicked</th><th>Joined</th><th>Paying now</th></tr></thead>
          <tbody>{d.emails.map((e) => <tr key={e.id}><td><b>{e.subject}</b><div className="note">{new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</div></td><td data-l="Got it">{e.sent}</td><td data-l="Clicked">{e.clicked}{e.clicked ? <span className="note"> · {share(e.clicked, e.sent)}</span> : null}</td>
            {e.outside ? <><td data-l="Joined">{e.joined}</td><td data-l="Paying now">{e.paying}</td></> : <><td className="wide-only note">Already in the app</td><td className="wide-only" /></>}</tr>)}</tbody></table> : <p className="note">No emails went out in this time.</p>}
        <p className="note">"Joined" means within two weeks of the email. Emails sent from GoHighLevel aren't here.</p></section>
    </>
  );
}
