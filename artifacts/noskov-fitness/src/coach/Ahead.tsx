/** How many days ahead people see a program's workouts in the app (decision 0054): the choice, in Settings and on Program. */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCoachDetails, getGetCoachDetailsQueryKey, setCoachDetails, type CoachDetailPrograms } from '@workspace/api-client-react';

type Row = CoachDetailPrograms['programs'][number];
const DAYS = [0, 1, 2, 3, 4, 5, 6, 7, 10, 14, 21, 28];
const label = (n: number) => (n === 0 ? 'Today only' : n === 1 ? '1 day' : `${n} days`);
const usePrograms = () => useGetCoachDetails({ query: { queryKey: getGetCoachDetailsQueryKey(), retry: false } });

function AheadSelect({ p }: { p: Row }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (v: string) => {
    setBusy(true); setErr(null);
    try { qc.setQueryData(getGetCoachDetailsQueryKey(), await setCoachDetails({ programId: p.id, daysAhead: v === '' ? null : Number(v) })); }
    catch (e) { setErr((e as { data?: { error?: string } } | null)?.data?.error ?? "That change couldn't be saved."); }
    finally { setBusy(false); }
  };
  return (
    <>
      <select className="in" style={{ width: 'auto' }} value={p.daysAhead ?? ''} disabled={busy} onChange={(e) => void save(e.target.value)} aria-label={`Days ahead people see in ${p.name}`}>
        <option value="">This week and the next two</option>
        {(p.daysAhead !== null && !DAYS.includes(p.daysAhead) ? [...DAYS, p.daysAhead].sort((a, b) => a - b) : DAYS).map((n) => <option key={n} value={n}>{label(n)}</option>)}
      </select>
      {err ? <span className="warnbox" role="alert">{err}</span> : null}
    </>
  );
}

/** Settings card: every program. */
export function DaysAheadCard() {
  const q = usePrograms();
  return (
    <section className="card" id="st-ahead">
      <h2>How far ahead people can look</h2>
      <p className="note">How many days after today each program's workouts show in the app. It moves one day every day. A new challenge starts at 7 days. You always see the whole plan here.</p>
      {!q.data ? <p className="note">{q.isError ? "Couldn't load programs." : 'Loading…'}</p> : (
        <div className="scroll">
          <table className="t">
            <thead><tr><th>Program</th><th>Days ahead</th></tr></thead>
            <tbody>{q.data.programs.map((p) => <tr key={p.id}><td><b>{p.name}</b>{p.challenge ? <span className="note"> · challenge</span> : null}</td><td><AheadSelect p={p} /></td></tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Program screen: the same choice for the programs shown. Only the head coach can load it, so others see nothing. */
export function DaysAheadLine({ ids }: { ids: string[] }) {
  const rows = usePrograms().data?.programs.filter((p) => ids.includes(p.id)) ?? [];
  if (!rows.length) return null;
  return <div className="row note wide-only"><span>People see ahead in the app:</span>{rows.map((p) => <label key={p.id} className="row">{rows.length > 1 ? p.name : ''} <AheadSelect p={p} /></label>)}</div>;
}
