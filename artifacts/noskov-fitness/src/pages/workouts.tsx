import { useState } from 'react';
import { useLocation } from 'wouter';
import { useCreateWorkout } from '@workspace/api-client-react';
import { readWrittenWorkout, workoutLines } from '@workspace/fitness-core';
import { WorkoutFinder } from '@/components/WorkoutFinder';
import { useMe, isCoaching } from '@/lib/session';

/**
 * Explore workouts: find any workout in the library (benchmarks, tests, by movement, by type) and open it, to log it
 * or, for a coach, to add it to a day of the program (e.g. a strict pull-up test done before the day's workout).
 */
export default function WorkoutsPage() {
  const me = useMe();
  const [, navigate] = useLocation();
  return (
    <div className="phone-page">
      <h1>Workouts</h1>
      <p className="small">Find a workout, then open it to log it{isCoaching(me) ? ' or add it to a day of the program' : ''}.</p>
      <WorkoutFinder explore label="Search" pickLabel="Open this workout" onPick={(w) => navigate(`/workout/${w.id}`)} />
      {isCoaching(me) ? <WriteWorkout onSaved={(id) => navigate(`/workout/${id}`)} /> : null}
    </div>
  );
}

/** Coach: a workout that isn't in the library yet, written as the main site writes it; saved, then opened. */
function WriteWorkout({ onSaved }: { onSaved: (id: string) => void }) {
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const m = useCreateWorkout();
  const read = text.trim() ? readWrittenWorkout(text).workout : undefined;
  return (
    <details className="more">
      <summary>Not in the library? Write it</summary>
      <p className="small">One movement per line, as the main site writes it, e.g. "Max reps strict pull-ups", or "3 rounds for time of:" then "Run 400 meters", "21 kettlebell swings, 53 lb".</p>
      <label>Name (optional)<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Strict pull-up test" /></label>
      <label>Workout<textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Max reps strict pull-ups'} /></label>
      {read?.movements.length ? <pre className="small aswritten">{workoutLines(read).join('\n')}</pre> : text.trim() ? <p className="small">Not read yet.</p> : null}
      {m.isError ? <p className="warn" role="alert">{(m.error as { data?: { error?: string } }).data?.error ?? 'Could not save.'}</p> : null}
      <button type="button" className="btn" disabled={!read?.movements.length || m.isPending}
        onClick={() => m.mutate({ data: { text, ...(name.trim() ? { name: name.trim() } : {}) } }, { onSuccess: (r) => { if ((r as { id?: string }).id) onSaved((r as { id: string }).id); } })}>
        Save to the library and open
      </button>
    </details>
  );
}
