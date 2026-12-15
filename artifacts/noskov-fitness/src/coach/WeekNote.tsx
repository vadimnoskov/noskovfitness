/**
 * The weekly note (decision 0031): a few lines from Olga for the week, shown on everyone's Today under the workout.
 * One for everyone, and optionally one per program that replaces it for that program's members.
 */
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCoachNotes, getGetCoachNotesQueryKey, useSaveCoachNote, type CoachNotes } from '@workspace/api-client-react';
import { localToday } from '@/lib/session';
import { niceDate } from './format';

const monday = (date: string, plusWeeks = 0) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + plusWeeks * 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function WeekNote() {
  const qc = useQueryClient();
  const [plus, setPlus] = useState(0);
  const [group, setGroup] = useState('*');
  const week = monday(localToday(), plus);
  const q = useGetCoachNotes({ week }, { query: { queryKey: getGetCoachNotesQueryKey({ week }) } });
  const save = useSaveCoachNote();
  const d = q.data as CoachNotes | undefined;
  const cur = d?.notes.find((n) => n.groupId === group);
  const [body, setBody] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => { setBody(cur?.body ?? ''); setSaved(false); }, [cur?.body, week, group]);
  const others = d?.notes.filter((n) => n.groupId !== '*' && n.body) ?? [];
  return (
    <div className="card">
      <div className="row sp">
        <h2>Note for the week</h2>
        <div className="tabs" role="group" aria-label="Week">
          <button type="button" aria-pressed={plus === 0} onClick={() => setPlus(0)}>This week</button>
          <button type="button" aria-pressed={plus === 1} onClick={() => setPlus(1)}>Next week</button>
        </div>
      </div>
      <div className="note">Shows on Today under the workout, {niceDate(week)} to Sunday. Write it like a text from Olga: what this week is about, a reminder, a cheer.</div>
      <label className="f">For
        <select className="in" value={group} onChange={(e) => setGroup(e.target.value)}>
          {(d?.notes ?? [{ groupId: '*', name: 'Everyone' }]).map((n) => <option key={n.groupId} value={n.groupId}>{n.groupId === '*' ? 'Everyone' : `${n.name} only (replaces the note for everyone)`}</option>)}
        </select>
      </label>
      <textarea className="in" rows={4} maxLength={1500} value={body} onChange={(e) => { setBody(e.target.value); setSaved(false); }} placeholder="This week is about steady pace, not speed. Write down how Tuesday felt so we can compare on Friday." aria-label="The note" />
      <div className="row">
        <button className="b" type="button" disabled={save.isPending || body === (cur?.body ?? '')}
          onClick={() => save.mutate({ data: { weekStart: week, groupId: group, body } }, { onSuccess: (r) => { qc.setQueryData(getGetCoachNotesQueryKey({ week }), r); setSaved(true); } })}>
          {body.trim() ? 'Save note' : 'Remove note'}
        </button>
        {saved ? <span className="note" role="status">{body.trim() ? 'Saved. It shows on Today now.' : 'Removed.'}</span> : cur?.author ? <span className="note">Last saved by {cur.author}</span> : null}
      </div>
      {save.isError ? <div className="warnbox">{(save.error as { data?: { error?: string } } | null)?.data?.error ?? 'Could not save the note.'}</div> : null}
      {group === '*' && others.length ? <div className="note">{others.map((n) => n.name).join(', ')} {others.length === 1 ? 'has its' : 'have their'} own note this week.</div> : null}
    </div>
  );
}
