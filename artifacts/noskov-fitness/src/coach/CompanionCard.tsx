/**
 * Food for one person. FoodChoice is the one choice everyone has (decision 0063): off, Food Assistant or 1:1 coaching,
 * next to the Workouts switch; it is in Members and in the journal. CompanionCard has the settings of a 1:1 client's
 * journal (decision 0055). Someone never switched on has no settings at all, and their app is exactly as before.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetCoachCompanionQueryKey, getGetCoachFoodTestQueryKey, getGetCoachJournalQueryKey, getGetCoachOverviewQueryKey, useGetCoachCompanion, useSetCoachCompanion, type CoachCompanion, type CompanionSettings, type CompanionSettingsInput } from '@workspace/api-client-react';
import { localToday, useMe } from '@/lib/session';

/** "Olga and Vadim" */
export const firstNames = (list: { name: string }[]) => list.map((x) => x.name.split(' ')[0]).join(' and ');
const NEW: CompanionSettings = { companion: false, workouts: true, coachId: null, weight: true, numbers: 'off', showMacros: false, showCalories: false, showFiber: false, checkIns: true, checkInHour: 19, goal: null, goalWeight: null, guidance: null, graph: 'client', goalBand: null };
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
export const FOOD = { off: 'Off', assistant: 'Food Assistant', coaching: '1:1 coaching' } as const;
export const STATE = { off: 'Off', start: 'Waiting for their start', waiting: 'Talk with them first', on: 'On', closed: 'Health answer: not in this version', paused: 'Paused by them', ended: 'Ended' } as const;

export function Switch({ on, label, note, disabled, onChange }: { on: boolean; label: string; note?: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="fj-sw"><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><span><b>{label}</b>{note ? <span className="note">{note}</span> : null}</span></label>
  );
}

type Food = keyof typeof FOOD;
/** `start` comes from the Food page: it scrolls here, with the choice already made for "Turn on for someone". */
export function FoodChoice({ athleteId, name, start, inJournal }: { athleteId: string; name: string; start?: string | null; inJournal?: boolean }) {
  const me = useMe();
  const { d, isError } = useCompanion();
  const save = useSetCoachCompanion(), refresh = useRefreshJournal();
  const [draft, setDraft] = useState<Food | null>(start === 'assistant' || start === 'coaching' ? start : null), [picked, setPicked] = useState<string | null>(null), [done, setDone] = useState<string | null>(null);
  const card = useRef<HTMLDivElement>(null), ready = !!d;
  useEffect(() => { if (start && ready) card.current?.scrollIntoView({ block: 'center' }); }, [start, ready]);
  const p = d?.people.find((x) => x.id === athleteId);
  if (!d || !p) return <div className="card"><h2>Workouts and Food</h2><div className="note">{!d && !isError ? 'Loading…' : "Couldn't load."}</div></div>;
  const client = d.clients.find((c) => c.id === athleteId), team = d.coaches.filter((c) => c.id !== athleteId), busy = save.isPending;
  const food = draft ?? p.food, coachNow = client?.settings.coachId ?? null, coachId = picked ?? coachNow ?? (team.length === 1 ? team[0]!.id : ''), coach = team.find((c) => c.id === coachId);
  const moved = food !== p.food, otherCoach = food === 'coaching' && !moved && !!coachId && coachId !== coachNow;
  const runs = d.canSetUp || d.readers.some((r) => r.id === me?.user.id), self = d.readers[0]?.id === athleteId, readers = firstNames(d.readers.filter((r) => r.id !== athleteId));
  const set = (i: Omit<CompanionSettingsInput, 'athleteId'>, said: string) => { setDone(null); save.mutate({ data: { athleteId, ...i } }, { onSuccess: () => { setDraft(null); setPicked(null); setDone(said); refresh(); } }); };
  const option = (value: Food, note: string, off?: boolean) => (
    <label className="fj-sw"><input type="radio" name={`food-${athleteId}`} value={value} checked={food === value} disabled={busy || off} onChange={() => { setDraft(value === p.food ? null : value); setPicked(null); setDone(null); save.reset(); }} /><span><b>{FOOD[value]}</b><span className="note">{note}</span></span></label>
  );
  const what = otherCoach ? `${name} agrees to ${coach!.name.split(' ')[0]} first. Until then nobody new sees anything. The goal and notes of the last coach are cleared.`
    : food === 'off' ? `The Food tab disappears from ${name}'s app. What was written is kept.`
      : p.food !== 'off' ? `${name} keeps the Food tab and everything written, and agrees to the new readers first. Until then the new readers see nothing.`
        : `${name} gets the Food tab at once, then reads the start screen and agrees.`;
  return (
    <div className="card" ref={card}>
      <div className="row sp"><h2>Workouts and Food</h2>{p.food !== 'off' ? <span className={`pill ${p.state === 'on' ? 'p-te' : p.state === 'waiting' || p.state === 'start' ? 'p-or' : ''}`}>{STATE[p.state]}</span> : null}</div>
      <Switch label="Workouts" note={p.workouts ? 'The Today and Progress tabs.' : 'Today and Progress are hidden. Results are kept and come back when you turn this on.'} on={p.workouts} disabled={busy} onChange={(workouts) => set({ workouts }, workouts ? 'Workouts are on.' : 'Workouts are off.')} />
      <fieldset className="fj-set"><legend>Food</legend>
        {option('off', 'No Food tab. What was written is kept.')}
        {option('assistant', readers ? `The app answers by itself. ${readers} ${d.readers.length > 1 ? 'read' : 'reads'} everything and step${d.readers.length > 1 ? '' : 's'} in when needed.${p.under18 ? ' Only for adults.' : ''}` : 'The app answers by itself.', !readers || self || !runs || p.under18 === 'known')}
        {option('coaching', 'One coach leads. Only that coach reads the journal.')}
      </fieldset>
      {p.under18 ? <div className="note"><span className="pill p-or">Under 18</span> {p.under18 === 'known' ? `${name}'s birth date says so. Food Assistant is for adults 18 and older.` : `${name} answered that they are under 18. If that was a mistake, turn on Food Assistant again and the app asks once more.`}</div> : null}
      {!d.readers.length ? <div className="note">Before Food Assistant can be turned on, choose who talks with people: <Link href="/food?tab=settings">Food, Settings</Link>.</div>
        : self ? <div className="note">{name} is the one who reads everything in Food Assistant, so for {name} it can only be 1:1 coaching with another coach.</div> : null}
      {food === 'coaching' ? (
        <label className="f">{name}'s coach<select className="in" value={coachId} disabled={busy} onChange={(e) => { setPicked(e.target.value); setDone(null); }}>
          <option value="" disabled>Choose a coach</option>{team.map((c) => <option key={c.id} value={c.id} disabled={!d.canSetUp && c.id !== me?.user.id}>{c.name}</option>)}
        </select></label>
      ) : null}
      {food === 'coaching' && coach && !coach.hasEmail ? <div className="warnbox">{coach.name} has no email in the app, so safety alerts only show in Needs you. Add one in Members.</div> : null}
      {moved || otherCoach ? (
        <>
          <div className="okbox">{what}</div>
          <div className="row"><button className="b t sm" type="button" disabled={busy || (food === 'coaching' && !coachId) || (food === 'assistant' && (!readers || self || !runs))} onClick={() => set({ food, ...(food === 'coaching' ? { coachId } : {}) }, food === 'off' ? 'Food is off.' : otherCoach ? 'Saved.' : `${FOOD[food]} is on. The Food tab is in ${name}'s app now.`)}>{otherCoach ? 'Change the coach' : food === 'off' ? 'Turn Food off' : `Turn on ${FOOD[food]}`}</button>
            <button className="b g sm" type="button" disabled={busy} onClick={() => { setDraft(null); setPicked(null); save.reset(); }}>Cancel</button></div>
        </>
      ) : null}
      {done ? <div className="okbox" role="status">{done}</div> : null}
      {save.isError ? <div className="warnbox" role="alert">{errText(save.error, 'Could not save.')}</div> : null}
      {p.food !== 'off' && p.state !== 'start' && !moved && !inJournal && (client ? client.mine : d.readers.some((r) => r.id === me?.user.id)) ? <div className="row"><Link className="b g sm" href={`/food?a=${athleteId}`}>{`Open ${name}'s journal`}</Link><span className="note">Goal, notes and the graph are there.</span></div> : null}
    </div>
  );
}

export function CompanionCard({ athleteId, name }: { athleteId: string; name: string }) {
  const me = useMe();
  const { d, isError } = useCompanion();
  const save = useSetCoachCompanion();
  const refresh = useRefreshJournal();
  const client = d?.clients.find((c) => c.id === athleteId);
  const s = client?.settings ?? NEW;
  const [goal, setGoal] = useState(''), [goalWeight, setGoalWeight] = useState(''), [guidance, setGuidance] = useState('');
  useEffect(() => { setGoal(s.goal ?? ''); setGoalWeight(s.goalWeight ? String(s.goalWeight) : ''); setGuidance(s.guidance ?? ''); }, [s.goal, s.goalWeight, s.guidance]);
  const [saved, setSaved] = useState(false);
  if (!d) return <div className="card"><h2>Journal settings</h2><div className="note">{isError ? "Couldn't load." : 'Loading…'}</div></div>;
  const mine = s.coachId === me?.user.id, busy = save.isPending;
  const set = (i: Omit<CompanionSettingsInput, 'athleteId'>) => { setSaved(false); save.mutate({ data: { athleteId, ...i } }, { onSuccess: () => { setSaved(true); refresh(); } }); };
  const team = d.coaches.filter((c) => c.id !== athleteId), coach = team.find((c) => c.id === s.coachId);
  const changed = goal !== (s.goal ?? '') || guidance !== (s.guidance ?? '') || goalWeight !== (s.goalWeight ? String(s.goalWeight) : '');
  const numbers = (value: CompanionSettings['numbers'], label: string, note: string) => (
    <label className="fj-sw"><input type="radio" name={`numbers-${athleteId}`} value={value} checked={s.numbers === value} disabled={busy} onChange={() => set({ numbers: value })} /><span><b>{label}</b><span className="note">{note}</span></span></label>
  );
  const tick = (key: 'showMacros' | 'showCalories' | 'showFiber', label: string) => (
    <label className="fj-sw"><input type="checkbox" checked={s[key]} disabled={busy} onChange={(e) => set({ [key]: e.target.checked })} /><span>{label}</span></label>
  );
  return (
    <div className="card">
      <h2>Journal settings</h2>
      {s.companion ? (
        <>
          <Switch label="Weight" note="One short number field in the journal. The balance graph needs it." on={s.weight} disabled={busy} onChange={(weight) => set({ weight })} />
          <fieldset className="fj-set"><legend>Numbers {name} sees</legend>
            <span className="note">You always see all of them. They are estimates.</span>
            {numbers('off', 'None', 'Best for the first weeks. This is how every client starts.')}
            {numbers('on', 'I choose', `${name} sees only what you tick.`)}
            {s.numbers === 'on' ? <div className="fj-ticks">{tick('showMacros', 'Macros: protein, carbs, fat')}{tick('showCalories', 'Calories')}{tick('showFiber', 'Fiber')}
              {s.showMacros || s.showCalories || s.showFiber ? null : <span className="note">Nothing is ticked, so {name} sees no numbers yet.</span>}</div> : null}
            {numbers('client', `${name} chooses`, `${name} gets the switches in Food settings, all off at first.`)}
          </fieldset>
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
    </div>
  );
}
