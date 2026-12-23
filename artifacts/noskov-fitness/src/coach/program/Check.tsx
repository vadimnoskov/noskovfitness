/** The To check tab: workouts with a barbell whose text gives no weight. The planner leaves them out until they are settled here. */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getWorkoutsToCheck, settleWorkoutLoad } from '@workspace/api-client-react';
import type { WorkoutFacts, WorkoutTags } from '@workspace/fitness-core';
import { KEY, errText } from './shared';

type Held = { id: string; text: string; tags: WorkoutTags; facts: WorkoutFacts; lifts: string[] };
const PAGE = 12;

export function ToCheck({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(PAGE);
  const q = useQuery({ queryKey: [KEY, 'check'], queryFn: () => getWorkoutsToCheck() as unknown as Promise<{ workouts: Held[] }> });
  if (q.isError) return <div className="warnbox">{errText(q.error)}</div>;
  if (!q.data) return <p className="sub">Loading…</p>;
  const list = q.data.workouts;
  if (!list.length) return <p className="card">Nothing to check. Every workout the planner may use has a load.</p>;
  return (
    <>
      <p style={{ maxWidth: '70ch' }}><b>{list.length} workout{list.length === 1 ? ' uses' : 's use'} a barbell but {list.length === 1 ? 'gives' : 'give'} no weight.</b> The planner leaves them out until you say how heavy they are. A weight is shown on the workout; light, medium or heavy only counts it.</p>
      <div className="pb-two">{list.slice(0, shown).map((w) => <Row key={w.id} w={w} onDone={onDone} />)}</div>
      {list.length > shown ? <div><button className="b g sm" type="button" onClick={() => setShown(shown + PAGE)}>Show more</button></div> : null}
    </>
  );
}

function Row({ w, onDone }: { w: Held; onDone: () => void }) {
  const [weight, setWeight] = useState('');
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (o: { load?: 'light' | 'medium' | 'heavy'; weight?: string; hide?: boolean }) => settleWorkoutLoad({ workoutId: w.id, ...o }),
    onSuccess: () => { qc.setQueryData([KEY, 'check'], (old: { workouts: Held[] } | undefined) => old && { workouts: old.workouts.filter((x) => x.id !== w.id) }); onDone(); },
  });
  return (
    <section className="card">
      <h2>{w.facts.benchmark ? '★ ' : ''}{w.facts.short}</h2>
      <pre className="pg-pre pb-text">{w.text}</pre>
      <div className="note">No weight for: {w.lifts.join(', ')}</div>
      <div className="row">{(['light', 'medium', 'heavy'] as const).map((l) => <button key={l} className="b g sm" type="button" disabled={m.isPending} onClick={() => m.mutate({ load: l })}>{l[0]!.toUpperCase() + l.slice(1)}</button>)}
        <button className="b g sm" type="button" disabled={m.isPending} onClick={() => m.mutate({ hide: true })}>Hide it</button></div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); m.mutate({ weight }); }}>
        <input className="in" style={{ width: 150 }} value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="135/95 lb" aria-label={`Weight for ${w.facts.short}, men/women`} />
        <button className="b sm" disabled={m.isPending || !weight.trim()}>Save weight</button>
      </form>
      {m.isError ? <div className="warnbox" role="alert">{errText(m.error)}</div> : null}
    </section>
  );
}
