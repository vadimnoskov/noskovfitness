import { useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useDeleteResult } from '@workspace/api-client-react';
import { scoreText, workoutTitle, nameOf, loadsByLift, type LiftSet, type Workout } from '@workspace/fitness-core';
import { longDate } from '@/lib/dates';
import { LogForm } from '@/components/LogForm';
import type { Person } from '@/lib/session';

export interface ResultRow {
  id: string; date: string; score: Record<string, unknown>; rx: boolean; completed: boolean; notes: string | null;
  editable: boolean; workout: Workout; performed: Workout; source: string;
}

export function ResultItem({ r, sex, showWorkout = true, best = false, athlete }: { r: ResultRow; sex: 'male' | 'female'; showWorkout?: boolean; best?: boolean; athlete?: Person }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [editDate, setEditDate] = useState(r.date);
  const del = useDeleteResult({ mutation: { onSuccess: () => qc.invalidateQueries() } });
  // Distinct movement + weight (a 21-15-9 repeats the same movement every round).
  const loads = [...new Set(r.performed.movements.filter((m) => m.load && !m.load.percentOf).map((m) => {
    const v = sex === 'female' ? m.load!.female ?? m.load!.male : m.load!.male ?? m.load!.female;
    return v === undefined ? '' : `${nameOf(m.movement)} ${v} ${m.load!.unit}`;
  }).filter(Boolean))];
  return (
    <li className="result">
      <div className="rtop">
        <span className="rdate">{longDate(r.date)}</span>
        <span className={`tag ${r.rx ? 'rx' : 'sc'}`}>{r.rx ? 'Rx' : 'Scaled'}</span>
        {!r.completed ? <span className="tag">Capped</span> : null}
        {best ? <span className="tag best">Best</span> : null}
      </div>
      {showWorkout ? <Link className="rwork" href={`/workout/${r.workout.id}${athlete ? `?a=${athlete.id}` : ''}`}>{workoutTitle(r.workout)}</Link> : null}
      <div className="rscore">{scoreText(r as never, r.performed ?? r.workout)}</div>
      {(() => {
        // Several lifts: each lift's sets.
        const by = loadsByLift(r.performed ?? r.workout, (r.score.loads as number[] | undefined) ?? []);
        return by ? <div className="small">{by.filter((l) => l.loads.length).map((l) => `${l.name}: ${l.loads.join(', ')}`).join(' · ')}</div> : null;
      })()}
      {(r.score.sets as LiftSet[] | undefined)?.length ? (
        // A heavy day recorded set by set on the phone: the time since the set before in brackets.
        <div className="small">{(r.score.sets as LiftSet[]).map((x) => `${x.load}×${x.reps}${x.missed ? ' missed' : ''}${x.restSec ? ` (${Math.floor(x.restSec / 60)}:${String(x.restSec % 60).padStart(2, '0')})` : ''}`).join(', ')}</div>
      ) : null}
      {loads.length && r.workout.scoreType !== 'load' ? <div className="small">{loads.join(' · ')}</div> : null}
      {r.notes ? <div className="rnotes">{r.notes}</div> : null}
      {r.editable && athlete && editing ? (
        <>
          <label className="row">Date <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value || r.date)} /></label>
          <LogForm workout={r.workout} athlete={athlete} date={editDate}
            edit={{ id: r.id, date: editDate, rx: r.rx, completed: r.completed, notes: r.notes, performed: r.performed, score: r.score as never }}
            onSaved={() => setEditing(false)} />
          <button className="btn ghost sm" type="button" onClick={() => setEditing(false)}>Cancel</button>
        </>
      ) : null}
      {r.editable && !editing ? (
        <div className="row" style={{ gap: '0.5rem' }}>
          {athlete ? <button className="btn ghost sm" type="button" onClick={() => setEditing(true)}>Edit</button> : null}
          <button className="btn ghost sm" type="button" disabled={del.isPending}
            onClick={() => { if (window.confirm('Delete this result?')) del.mutate({ resultId: r.id }); }}>Delete</button>
        </div>
      ) : null}
    </li>
  );
}
