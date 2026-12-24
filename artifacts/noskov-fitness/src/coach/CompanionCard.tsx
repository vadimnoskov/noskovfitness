/**
 * The switches of the Food journal for one client (decision 0055): on or off, whose client they are, workouts on or
 * off, and what the client sees. Used in Members and in the client's journal. Someone never switched on has no settings
 * at all, and their app is exactly as before.
 */
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetCoachCompanionQueryKey, getGetCoachFoodTestQueryKey, getGetCoachJournalQueryKey, getGetCoachOverviewQueryKey, useGetCoachCompanion, useSetCoachCompanion, type CoachCompanion, type CompanionSettings, type CompanionSettingsInput } from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';

const NEW: CompanionSettings = { companion: false, workouts: true, coachId: null, weight: true, numbers: 'client', showCalories: false, checkIns: true, checkInHour: 19, goal: null, goalWeight: null, guidance: null, graph: 'client', goalBand: null };
export const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;
export const useCompanion = (days = 30) => { const q = useGetCoachCompanion({ days }, { query: { queryKey: getGetCoachCompanionQueryKey({ days }) } }); return { ...q, d: q.data as CoachCompanion | undefined }; };
/** Everything that shows these settings loads again. */
export function useRefreshJournal() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: getGetCoachCompanionQueryKey() }); void qc.invalidateQueries({ queryKey: getGetCoachJournalQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetCoachFoodTestQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetCoachOverviewQueryKey({ date: localToday() }) });
  };
}
export const STATE = { off: 'Off', start: 'Waiting for their OK', waiting: 'Talk with them first', on: 'On', closed: 'Health answer: not in this version', paused: 'Paused by them', ended: 'Ended' } as const;

export function Switch({ on, label, note, disabled, onChange }: { on: boolean; label: string; note?: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="fj-sw"><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span><b>{label}</b>{note ? <span className="note">{note}</span> : null}</span></label>
  );
}

export function CompanionCard({ athleteId, name, inJournal }: { athleteId: string; name: string; inJournal?: boolean }) {
  const me = useMe();
  const { d, isError } = useCompanion();
  const save = useSetCoachCompanion();
  const refresh = useRefreshJournal();
  const client = d?.clients.find((c) => c.id === athleteId);
  const s = client?.settings ?? NEW;
  const [goal, setGoal] = useState(''), [goalWeight, setGoalWeight] = useState(''), [guidance, setGuidance] = useState('');
  useEffect(() => { setGoal(s.goal ?? ''); setGoalWeight(s.goalWeight ? String(s.goalWeight) : ''); setGuidance(s.guidance ?? ''); }, [s.goal, s.goalWeight, s.guidance]);
  const [saved, setSaved] = useState(false);
  if (!d) return <div className="card"><h2>Food journal</h2><div className="note">{isError ? "Couldn't load." : 'Loading…'}</div></div>;
  if (d.testers.includes(athleteId)) return <div className="card"><h2>Food</h2><div className="note">{name} is in the food test for the WhatsApp group, which has its own page and limits.</div><div><Link className="b g sm" href="/food-test">Open Food test</Link></div></div>;
  const mine = s.coachId === me?.user.id, busy = save.isPending;
  const set = (i: Omit<CompanionSettingsInput, 'athleteId'>) => { setSaved(false); save.mutate({ data: { athleteId, ...i } }, { onSuccess: () => { setSaved(true); refresh(); } }); };
  const team = d.coaches.filter((c) => c.id !== athleteId), coach = team.find((c) => c.id === s.coachId);
  const changed = goal !== (s.goal ?? '') || guidance !== (s.guidance ?? '') || goalWeight !== (s.goalWeight ? String(s.goalWeight) : '');
  return (
    <div className="card">
      <div className="row sp"><h2>{inJournal ? 'Settings' : 'Food journal and workouts'}</h2>{client ? <span className={`pill ${client.state === 'on' ? 'p-te' : client.state === 'waiting' ? 'p-or' : ''}`}>{STATE[client.state]}</span> : null}</div>
      <label className="f">Their coach: the only person who can read the journal
        <select className="in" value={s.coachId ?? ''} disabled={busy} onChange={(e) => { if (e.target.value) set({ coachId: e.target.value }); }}>
          <option value="" disabled>Choose a coach</option>
          {team.map((c) => <option key={c.id} value={c.id} disabled={!d.canSetUp && c.id !== me?.user.id}>{c.name}</option>)}
        </select>
      </label>
      {client?.startedOn ? <div className="note">A new coach can read only after {name} agrees to it in the app. Your goal and notes below are cleared.</div> : null}
      {coach && !coach.hasEmail ? <div className="warnbox">{coach.name} has no email in the app, so safety alerts only show in Needs you. Add one in Members.</div> : null}
      <Switch label="Food journal" note={s.companion ? `${name} has a Food tab. Off hides it and keeps what was written.` : `Adds a Food tab to ${name}'s app. ${name} agrees and answers a few safety questions first.`} on={s.companion} disabled={busy || (!s.companion && !s.coachId)} onChange={(companion) => set({ companion })} />
      <Switch label="Workouts" note={s.workouts ? `${name} sees Today and Progress as usual.` : `Today and Progress are hidden. Results are kept and come back when you turn this on.`} on={s.workouts} disabled={busy} onChange={(workouts) => set({ workouts })} />
      {s.companion ? (
        <>
          <Switch label="Weight" note="One short number field in the journal. The balance graph needs it." on={s.weight} disabled={busy} onChange={(weight) => set({ weight })} />
          <label className="f">Protein and fiber estimates for {name}
            <select className="in" value={s.numbers} disabled={busy} onChange={(e) => set({ numbers: e.target.value as CompanionSettings['numbers'] })}>
              <option value="client">Hidden the first week, then {name} chooses</option><option value="off">Always hidden</option><option value="on">Shown</option>
            </select>
          </label>
          <label className="f">Who sees the balance graph
            <select className="in" value={s.graph} disabled={busy} onChange={(e) => set({ graph: e.target.value as CompanionSettings['graph'] })}>
              <option value="client">{name}: grey at first, colors when ready</option><option value="coach">Only {coach && !mine ? coach.name.split(' ')[0] : 'you'}</option>
            </select>
          </label>
          <div className="note">No numbers on it. Never shown to {name} during pregnancy, after an eating disorder, or while a safety alert is open.</div>
          {mine ? (
            <label className="f">Goal band on the graph
              <select className="in" value={s.goalBand ?? ''} disabled={busy} onChange={(e) => set({ goalBand: (e.target.value || null) as CompanionSettings['goalBand'] })}>
                <option value="">No band yet</option><option value="lose">Lose body fat slowly</option><option value="stay">Stay</option><option value="gain">Gain slowly</option>
              </select>
            </label>
          ) : null}
          <Switch label="Show calories to the client" note="Rarely a good idea: they are estimates, and people fix on them. You always see them." on={s.showCalories} disabled={busy} onChange={(showCalories) => set({ showCalories })} />
          <div className="row">
            <Switch label="Evening email" note="Only on days with nothing written. Stops after three without an answer." on={s.checkIns} disabled={busy} onChange={(checkIns) => set({ checkIns })} />
            {s.checkIns ? <select className="in" style={{ width: 110 }} aria-label="Hour of the evening email" value={s.checkInHour} disabled={busy} onChange={(e) => set({ checkInHour: Number(e.target.value) })}>{[17, 18, 19, 20, 21].map((h) => <option key={h} value={h}>{h - 12} PM</option>)}</select> : null}
          </div>
          {mine ? (
            <form style={{ display: 'contents' }} onSubmit={(e) => { e.preventDefault(); set({ goal: goal.trim() || null, guidance: guidance.trim() || null, goalWeight: goalWeight.trim() ? Number(goalWeight) : null }); }}>
              <label className="f">What you work toward together<textarea className="in" rows={2} maxLength={500} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Steady energy in the afternoon; lose weight slowly" /></label>
              <label className="f">Goal weight (only you see it)<input className="in" style={{ width: 120 }} type="number" step="0.1" min={50} max={700} value={goalWeight} onChange={(e) => setGoalWeight(e.target.value)} /></label>
              <label className="f">Private notes for the Companion ({name} never sees them)<textarea className="in" rows={4} maxLength={1500} value={guidance} onChange={(e) => setGuidance(e.target.value)} placeholder="Night shifts on weekends. Praise protein at breakfast. Don't comment on dessert." /></label>
              <div><button className="b t sm" type="submit" disabled={!changed || busy}>Save goal and notes</button></div>
            </form>
          ) : <div className="note">The goal and the notes for the Companion are written by {coach?.name ?? 'their coach'}.</div>}
        </>
      ) : null}
      {saved ? <div className="okbox" role="status">Saved.</div> : null}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
      {client && !inJournal ? <div><Link className="b g sm" href={client.mine ? `/journals?a=${athleteId}` : '/journals'}>{client.mine ? `Open ${name}'s journal` : 'Open Food journal'}</Link></div> : null}
    </div>
  );
}
