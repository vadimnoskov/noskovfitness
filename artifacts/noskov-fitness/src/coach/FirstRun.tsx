/**
 * First-run questions editor (decision 0014): the wording and options of the four questions new members answer in the
 * app. Options with a fixed meaning (no place to run, no running or jumping, nothing) can be renamed but not removed.
 * Also the answers card shown in a member's panel.
 */
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetAppIntake, getGetAppIntakeQueryKey, useSaveIntakeQuestions, type IntakeQuestions, type IntakeSummary } from '@workspace/api-client-react';

const KEYS = [['equipment', 'Equipment (pick several)'], ['days', 'Days a week (pick one; options are 1 to 7)'], ['goals', 'Goals'], ['careful', 'Careful with (pick several, plus a note)']] as const;
const errText = (e: unknown) => (e as { data?: { error?: string } } | null)?.data?.error ?? 'Could not save the questions.';

export function FirstRunEditor() {
  const qc = useQueryClient();
  const q = useGetAppIntake(undefined, { query: { queryKey: getGetAppIntakeQueryKey() } });
  const save = useSaveIntakeQuestions();
  const [draft, setDraft] = useState<IntakeQuestions | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (q.data && !draft) setDraft(structuredClone(q.data.questions)); }, [q.data, draft]);
  if (!draft) return <p className="note">{q.isError ? "Couldn't load the questions." : 'Loading…'}</p>;
  const fixed = new Set(q.data?.fixed ?? []);
  const set = (k: keyof IntakeQuestions, patch: Partial<IntakeQuestions[keyof IntakeQuestions]>) => { setSaved(false); setDraft({ ...draft, [k]: { ...draft[k], ...patch } }); };
  return (
    <div className="fr">
      {KEYS.map(([k, label]) => {
        const item = draft[k];
        return (
          <fieldset key={k} className="st-group">
            <legend><b>{label}</b></legend>
            <label className="f">Question <input className="in" value={item.title} onChange={(e) => set(k, { title: e.target.value })} /></label>
            <label className="f">Help line <input className="in" value={item.help} onChange={(e) => set(k, { help: e.target.value })} /></label>
            {k === 'goals' ? <label className="f">Most they can pick <input className="in" type="number" min={1} max={5} value={item.max ?? 3} onChange={(e) => set(k, { max: Number(e.target.value) })} style={{ width: 80 }} /></label> : null}
            {item.options.map((o, i) => (
              <div key={o.id || i} className="row">
                <input className="in" style={{ flex: 1 }} value={o.label} aria-label={`Option ${i + 1}`} placeholder={k === 'days' ? 'e.g. 3 days' : 'Option'}
                  onChange={(e) => set(k, { options: item.options.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                {k === 'days' ? <input className="in" style={{ width: 60 }} aria-label="Number of days" value={o.id} onChange={(e) => set(k, { options: item.options.map((x, j) => (j === i ? { ...x, id: e.target.value.replace(/\D/g, '').slice(0, 1) } : x)) })} /> : null}
                {fixed.has(`${k}.${o.id}`) ? <small className="note" title="The app uses this answer, so it can't be removed">used by the app</small>
                  : <button className="b g sm" type="button" onClick={() => set(k, { options: item.options.filter((_, j) => j !== i) })}>Remove</button>}
              </div>
            ))}
            <button className="b g sm" type="button" onClick={() => set(k, { options: [...item.options, { id: '', label: '' }] })}>Add option</button>
          </fieldset>
        );
      })}
      <div className="row">
        <button className="b" type="button" disabled={save.isPending} onClick={() => save.mutate({ data: draft }, { onSuccess: (r) => { setDraft(structuredClone(r)); setSaved(true); void qc.invalidateQueries({ queryKey: getGetAppIntakeQueryKey() }); } })}>Save questions</button>
        {saved ? <span className="note" role="status">Saved. New answers use these options.</span> : null}
      </div>
      {save.isError ? <div className="warnbox">{errText(save.error)}</div> : null}
      <p className="note">"No place to run outside" (leaving "A safe place to run" unpicked) or "No running or jumping" makes Today open the indoor version of runs for that person.</p>
    </div>
  );
}

export function AnswersCard({ a, name }: { a: IntakeSummary | null | undefined; name: string }) {
  return (
    <div className="card">
      <h2>First-run answers</h2>
      {!a ? <div className="note">{name} hasn't answered yet (or skipped). They're asked when they first open the app, and can answer any time from Profile.</div> : (
        <dl className="fr-dl">
          <dt>Equipment</dt><dd>{a.equipment.join(', ') || '—'}</dd>
          <dt>Days a week</dt><dd>{a.days ?? '—'}</dd>
          <dt>Goals</dt><dd>{a.goals.join(', ') || '—'}</dd>
          <dt>Careful with</dt><dd>{a.careful.join(', ') || '—'}</dd>
          {a.note ? <><dt>Note</dt><dd>{a.note}</dd></> : null}
          <dt>Runs</dt><dd>{a.noRunning ? <span className="pill p-or">Indoor version first</span> : 'Runs as written'}</dd>
          <dt>Answered</dt><dd>{new Date(a.answeredAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</dd>
        </dl>
      )}
    </div>
  );
}
