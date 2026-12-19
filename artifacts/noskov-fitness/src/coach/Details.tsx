/**
 * How much of the warm-up, stimulus and plan Today shows (decision 0045): each program's default (Settings, a challenge
 * is its own program) and the coach's choice for one person (Members). Members can also choose for themselves in the
 * app's Profile; their own choice wins.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetCoachDetails, getGetCoachDetailsQueryKey, setCoachDetails, useGetCoachMemberDetails, getGetCoachMemberDetailsQueryKey, setCoachMemberDetails,
} from '@workspace/api-client-react';
import type { CoachDetailPrograms, DetailLevel, DetailView } from '@workspace/api-client-react';

const SECTIONS = [
  { key: 'warmUp', label: 'Warm-up', help: { full: 'General, skill, specific (and complex or primer)', simple: 'General and specific only, about 8 min', off: 'Not shown' } },
  { key: 'stimulus', label: 'Stimulus', help: { full: 'How it should feel, checkpoints, when to scale', simple: 'One line: effort and about how long', off: 'Not shown' } },
  { key: 'plan', label: 'Plan for today', help: { full: 'All coach notes: last time, targets, warm-up sets', simple: "Only today's goal (target or working sets)", off: 'Not shown' } },
] as const;
type Key = (typeof SECTIONS)[number]['key'];
const LABEL: Record<DetailLevel, string> = { full: 'Full', simple: 'Simple', off: 'Off' };
const errText = (e: unknown, fallback: string) => (e as { data?: { error?: string } } | null)?.data?.error ?? fallback;

/** Settings card: every program's defaults. */
export function ProgramDetailsCard() {
  const qc = useQueryClient();
  const q = useGetCoachDetails({ query: { queryKey: getGetCoachDetailsQueryKey() } });
  const d = q.data as CoachDetailPrograms | undefined;
  const [err, setErr] = useState<string | null>(null);
  const save = async (programId: string, key: Key, value: string) => {
    setErr(null);
    try { qc.setQueryData(getGetCoachDetailsQueryKey(), await setCoachDetails({ programId, levels: { [key]: value === '' ? null : (value as DetailLevel) } })); }
    catch (e) { setErr(errText(e, "That change couldn't be saved.")); }
  };
  return (
    <section className="card" id="st-details">
      <h2>Workout details on Today</h2>
      <p className="note">How much of the warm-up, stimulus and plan each program shows. A challenge is its own program. People can still choose for themselves in the app's Profile, and you can set one person on <b>Members</b>. "Track default" is Full for the full program and Simple warm-up, Simple stimulus, no plan at home.</p>
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      {!d ? <p className="note">{q.isError ? "Couldn't load programs." : 'Loading…'}</p> : (
        <div className="scroll">
          <table className="t">
            <thead><tr><th>Program</th>{SECTIONS.map((s) => <th key={s.key}>{s.label}</th>)}</tr></thead>
            <tbody>
              {d.programs.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.name}</b>{p.challenge ? <span className="note"> · challenge</span> : p.track !== 'full' ? <span className="note"> · home</span> : null}</td>
                  {SECTIONS.map((s) => (
                    <td key={s.key}>
                      <select className="in" value={p.saved?.[s.key] ?? ''} onChange={(e) => void save(p.id, s.key, e.target.value)} aria-label={`${s.label} for ${p.name}`} title={s.help[p.defaults[s.key]]}>
                        <option value="">Track default ({LABEL[(p.track === 'full' ? 'full' : s.key === 'plan' ? 'off' : 'simple') as DetailLevel]})</option>
                        {(['full', 'simple', 'off'] as const).map((l) => <option key={l} value={l}>{LABEL[l]}</option>)}
                      </select>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ul className="note">{SECTIONS.map((s) => <li key={s.key}><b>{s.label}</b>: Full = {s.help.full.toLowerCase()}; Simple = {s.help.simple.toLowerCase()}.</li>)}</ul>
    </section>
  );
}

/** Members panel card: the coach's choice for one person, and what they see now. */
export function MemberDetailsCard({ athleteId, name }: { athleteId: string; name: string }) {
  const qc = useQueryClient();
  const key = getGetCoachMemberDetailsQueryKey({ athleteId });
  const q = useGetCoachMemberDetails({ athleteId }, { query: { queryKey: key } });
  const d = q.data as DetailView | undefined;
  const [err, setErr] = useState<string | null>(null);
  const save = async (k: Key, value: string) => {
    setErr(null);
    try { qc.setQueryData(key, await setCoachMemberDetails({ athleteId, levels: { [k]: value === '' ? null : (value as DetailLevel) } })); }
    catch (e) { setErr(errText(e, "That change couldn't be saved.")); }
  };
  return (
    <div className="card">
      <h2>Workout details</h2>
      <div className="note">How much of the warm-up, stimulus and plan {name} sees on Today. {name}'s own choice in the app's Profile wins over yours.</div>
      {err ? <div className="warnbox" role="alert">{err}</div> : null}
      {!d ? <p className="note">{q.isError ? "Couldn't load." : 'Loading…'}</p> : (
        <table className="t">
          <thead><tr><th /><th>Your choice</th><th>Sees now</th></tr></thead>
          <tbody>
            {SECTIONS.map((s) => (
              <tr key={s.key}>
                <td>{s.label}</td>
                <td>
                  <select className="in" value={d.coach?.[s.key] ?? ''} onChange={(e) => void save(s.key, e.target.value)} aria-label={`${s.label} for ${name}`}>
                    <option value="">Program's ({LABEL[d.program[s.key]]})</option>
                    {(['full', 'simple', 'off'] as const).map((l) => <option key={l} value={l}>{LABEL[l]}</option>)}
                  </select>
                </td>
                <td>{LABEL[d.effective[s.key]]}{d.mine?.[s.key] ? <span className="note"> · {name}'s own choice</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
