/**
 * Settings (new console): everything the planner uses, for either track, as cards like the coach admin prototype.
 * All planner fields stay in ONE form, because the server fills anything missing with defaults (a missing checkbox
 * means "off", no training days means the standard five). Saving goes straight to the API with the program's
 * X-Program header and stays on this screen. The workout library and usual weights sit underneath; the old page
 * stays at /coach/settings/full.
 */
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getFitnessPage, fitnessAction } from '@workspace/api-client-react';
import type { ProgrammingPolicy } from '@workspace/fitness-core';
import { DOW } from '@/lib/dates';
import { LibrarySection } from '@/components/LibrarySection';
import { UsualWeights } from '@/pages/account';
import { usePrograms } from './Program';
import { FirstRunEditor } from './FirstRun';
import { PriceCard } from './Billing';
import { DaysAheadCard } from './Ahead';
import { ProgramDetailsCard } from './Details';

type Profile = ProgrammingPolicy['targets'] & { workouts: number };
type SettingsData = { policy: ProgrammingPolicy; group: { training_days: number[]; default_equipment_id?: string | null; track?: string }; profiles: { id: string; name: string }[];
  published?: { all: Profile; era: Profile; blend: Profile; eraLabel: string } };
type Action = 'savePolicyAction' | 'resetPolicyAction' | 'usePublishedProfileAction';

const TRACKS = ['Family', 'Minimal Equipment'] as const;
const KEY = 'cxsettings';
const errText = (e: unknown) => (e as { data?: { error?: string } } | null)?.data?.error ?? 'The settings could not be saved.';

const GROUPS: Record<string, { title: string; help: string }> = {
  movementCount: { title: 'Movements per workout', help: 'Single-movement efforts, couplets, triplets, or chippers.' },
  volume: { title: 'Total reps', help: 'Every round counted; 800 m of running or rowing counts like 50 reps.' },
  timeDomain: { title: 'Length', help: 'How long workouts run. Heavy days are sets of 1 to 5 and max lifts.' },
  priority: { title: 'Scoring', help: 'For time (task) or a fixed time like AMRAP and EMOM.' },
  load: { title: 'Load', help: 'Bodyweight only, light, medium or heavy weights.' },
  modality: { title: 'Kinds of movement', help: 'Share of movements, not of workouts.' },
};
const LABELS: Record<string, string> = {
  '1': 'One movement', '2': 'Two (couplet)', '3': 'Three (triplet)', '4+': 'Four or more', low: 'Low, under 50', 'volume.medium': 'Medium, 50 to 200', high: 'High, over 200', short: 'Under 5 min', medium: '5 to 10 min', long: '11 to 20 min', endurance: 'Over 20 min', 'timeDomain.heavy': 'Heavy day',
  task: 'For time', time: 'AMRAP, EMOM', bodyweight: 'Bodyweight', light: 'Light', 'load.medium': 'Medium', 'load.heavy': 'Heavy',
  G: 'Gymnastics (bodyweight)', W: 'Weights', M: 'Cardio (run, row, rope)',
  variety: 'Fill the gaps in the mix', freshness: 'Movements not done lately', weakness: 'Each person\'s weak spots', benchmark: 'Benchmarks that are due', outline: 'The week\'s outline',
};

function Num({ name, label, value, min = 0, max = 365, step, unit, help }: { name: string; label: string; value: number; min?: number; max?: number; step?: number; unit?: string; help?: string }) {
  return (
    <label className="st-num">
      <span>{label}{help ? <small className="note">{help}</small> : null}</span>
      <span className="st-in"><input className="in" type="number" name={name} min={min} max={max} step={step} defaultValue={value} />{unit ? <small>{unit}</small> : null}</span>
    </label>
  );
}

function Check({ name, label, value }: { name: string; label: string; value: boolean }) {
  return <label className="st-check"><input type="checkbox" name={name} defaultChecked={value} /> {label}</label>;
}

const NAV = [['schedule', 'Schedule'], ['mix', 'Mix of workouts'], ['ranking', 'How the planner picks'], ['rules', 'Rules'], ['library', 'Workout library'], ['people', 'Weights and logins'], ['ahead', 'Days ahead in the app'], ['price', 'Membership price'], ['first-run', 'First-run questions']] as const;

export default function SettingsScreen() {
  const sp = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const track = sp.get('track') === 'Minimal Equipment' ? 'Minimal Equipment' : 'Family';
  const { family, home } = usePrograms();
  const program = (track === 'Family' ? family : home)?.id;
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [KEY, program],
    enabled: !!program,
    queryFn: () => getFitnessPage({ screen: 'settings' }, { headers: { 'x-program': program! } }) as Promise<SettingsData>,
  });
  const [saved, setSaved] = useState<string | null>(null);
  const run = useMutation({
    mutationFn: ({ action, data }: { action: Action; data: Record<string, string | string[]> }) => fitnessAction(action, data, { headers: { 'x-program': program! } }),
    onSuccess: (_r, v) => {
      setSaved(v.action === 'resetPolicyAction' ? 'Back to the defaults.' : v.action === 'usePublishedProfileAction' ? 'Targets now match the published mix.' : 'Saved. New proposals use these settings; approved days are not changed.');
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['cxprog'] });
    },
  });
  const go = (t: string) => { setSaved(null); run.reset(); navigate(`/settings?track=${encodeURIComponent(t)}`); };
  const jump = (id: string) => document.getElementById(`st-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const onSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data: Record<string, string | string[]> = {};
    for (const [k, v] of new FormData(e.currentTarget)) {
      const s = String(v);
      if (k === 'trainingDays') data[k] = [...((data[k] as string[] | undefined) ?? []), s];
      else data[k] = s;
    }
    setSaved(null);
    run.mutate({ action: 'savePolicyAction', data });
  };
  const reset = () => { if (window.confirm('Put the targets, ranking and rules back to the defaults? Training days and location stay.')) { setSaved(null); run.mutate({ action: 'resetPolicyAction', data: {} }); } };

  const d = q.data;
  const p = d?.policy;
  const pub = (g: string, k: string) => (d?.published ? (d.published.blend as unknown as Record<string, Record<string, number>>)[g]?.[k] : undefined);

  return (
    <div className="x" style={{ display: 'contents' }}>
      <div className="row sp">
        <h1>Settings</h1>
        <Link className="b g sm" href="/settings/full">Old page</Link>
      </div>
      <div className="tabs" role="group" aria-label="Track">{TRACKS.map((t) => <button key={t} type="button" aria-pressed={track === t} onClick={() => go(t)}>{t}</button>)}</div>
      {track === 'Minimal Equipment'
        ? <p className="sub">The home track follows the family's plan day by day, so today only its home location (what equipment it has) changes what people get. The mix, ranking and rules here are used once it's planned on its own.</p>
        : <p className="sub">What the planner aims for when it proposes the family's workouts. Changes apply to new proposals; days you already approved stay as they are.</p>}

      <div className="st-nav">
        {NAV.map(([id, label]) => <button key={id} type="button" className="st-tile" onClick={() => jump(id)}><b>{label}</b><small className="note">{tileNote(id, d)}</small></button>)}
      </div>

      {saved ? <div className="okbox" role="status">{saved}</div> : null}
      {run.isError ? <div className="warnbox" role="alert">{errText(run.error)}</div> : null}
      {q.isError ? <div className="warnbox">Couldn't load the settings. {errText(q.error)}</div> : !d || !p ? <p className="sub">Loading…</p> : (
        <form key={`${program}|${p.version}`} className="st-form" onSubmit={onSave} aria-busy={run.isPending}>
          <section className="card" id="st-schedule">
            <h2>Schedule</h2>
            <div className="st-days" role="group" aria-label="Training days">
              {DOW.map((dow, i) => <label key={dow} className="st-day"><input type="checkbox" name="trainingDays" value={i + 1} defaultChecked={d.group.training_days.includes(i + 1)} /><span>{dow}</span></label>)}
            </div>
            <div className="st-grid">
              <label className="f">{track === 'Family' ? 'Usual location' : 'Home location (equipment)'}
                <select className="in" name="defaultEquipmentId" defaultValue={d.group.default_equipment_id ?? 'gym'}>{d.profiles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              </label>
              <Num name="windowDays" label="Look back this far for the mix" value={p.windowDays} min={7} max={120} unit="days" />
            </div>
          </section>

          <section className="card" id="st-mix">
            <div className="row sp">
              <h2>Mix of workouts</h2>
              {d.published ? <button className="b g sm" type="button" disabled={run.isPending} onClick={() => { setSaved(null); run.mutate({ action: 'usePublishedProfileAction', data: {} }); }}>Use the published mix</button> : null}
            </div>
            <p className="note">The share (%) of workouts you want in each group over the last {p.windowDays} days. Each group should add up to 100.
              {d.published ? ` "Published" is what the main-site programming did (${d.published.all.workouts.toLocaleString()} workouts since 2005, the ${d.published.eraLabel} counted for a quarter).` : ''}</p>
            <div className="st-groups">
              {(Object.entries(p.targets) as [string, Record<string, number>][]).map(([g, rec]) => <Group key={g} g={g} rec={rec} pub={pub} />)}
            </div>
          </section>

          <section className="card" id="st-ranking">
            <h2>How the planner picks</h2>
            <p className="note">When it ranks workouts for a day, how much each reason counts compared with the others. Weak spots are capped so variety always leads.</p>
            <div className="st-grid">{Object.entries(p.weights).map(([k, v]) => <Num key={k} name={`weights.${k}`} label={LABELS[k] ?? k} value={v} max={100} />)}</div>
          </section>

          <section className="card" id="st-rules">
            <h2>Rules</h2>
            <p className="note">0 makes a "once every" rule strict. When the planner uses an exception it says so on the day.</p>
            <div className="st-rules">
              <div>
                <h3>Every week</h3>
                <Num name="rules.heavyPerWeek" label="Heavy days" value={p.rules.heavyPerWeek} max={3} />
                <Num name="rules.cardioPerWeek" label="Interval or cardio-only days" value={p.rules.cardioPerWeek} max={3} />
                <Num name="rules.heavyRepsMax" label="Most working reps on a heavy day" value={p.rules.heavyRepsMax} min={5} max={100} unit="reps" help="The Level 2 guide says 7 to 25 in total." />
                <Num name="rules.shortMixShare" label="Couplets and triplets of 15 minutes or less" value={p.rules.shortMixShare} max={100} unit="%" help="The bulk of the programming. The planner leans towards them while there are fewer." />
                <Num name="rules.movementGapDays" label="Bring back a movement not used for" value={p.rules.movementGapDays} max={120} unit="days" help="The movements on the guide's worksheet. 0 turns it off." />
                <h3>Variety</h3>
                <Num name="rules.noRepeatWorkoutDays" label="Don't repeat a workout within" value={p.rules.noRepeatWorkoutDays} max={730} unit="days" help="90 to 180 is sensible. Benchmarks keep their own retest times, and you can always pick any workout yourself." />
                <Check name="rules.noSameMovementConsecutiveDays" label="Avoid the same movement two days in a row" value={p.rules.noSameMovementConsecutiveDays} />
                <Num name="rules.movementExceptionDays" label="…but allow it once every" value={p.rules.movementExceptionDays} unit="days" />
                <p className="note">Always on: no heavy lifting the day after a lot of volume for the same muscles.</p>
                <Check name="rules.noConsecutiveHeavyDays" label="Avoid heavy days back to back" value={p.rules.noConsecutiveHeavyDays} />
                <Num name="rules.heavyExceptionDays" label="…but allow it once every" value={p.rules.heavyExceptionDays} unit="days" help="A few heavy days back to back on occasion can be right. The two rules are separate." />
              </div>
              <div>
                <h3>Benchmarks and tests</h3>
                <Num name="rules.maxBenchmarksPerWeek" label="Benchmarks in a week, at most" value={p.rules.maxBenchmarksPerWeek} max={7} />
                <Num name="rules.benchmarkExceptionDays" label="…but allow one more once every" value={p.rules.benchmarkExceptionDays} unit="days" />
                <Num name="rules.minDaysBetweenLiftTests" label="Days between lift tests (1RM, 3RM…)" value={p.rules.minDaysBetweenLiftTests} max={90} unit="days" help="Each lift comes due 90 days after its last test, and tests only fall on heavy days." />
                <h3>Length</h3>
                <Num name="rules.maxMinutes" label="Longest workout ever" value={p.rules.maxMinutes} min={5} max={120} unit="min" />
                <Num name="rules.longMinutes" label="Workouts longer than" value={p.rules.longMinutes} min={5} max={120} unit="min" />
                <Num name="rules.longEveryDays" label="…at most once every" value={p.rules.longEveryDays} unit="days" />
              </div>
              <div>
                <h3>Safety</h3>
                <Num name="rules.volumeJumpFactor" label="Warn when reps jump past" value={p.rules.volumeJumpFactor} min={1} max={10} step={0.1} unit="× most" help="Compared with the person's most reps of that movement in one workout in the last 12 months." />
                <Num name="rules.volumeJumpMinReps" label="…from this many reps up" value={p.rules.volumeJumpMinReps} max={500} unit="reps" help="Half for jumping pull-ups and GHD sit-ups." />
                <Num name="rules.returnAfterDays" label="After a break this long, warn to scale for two weeks" value={p.rules.returnAfterDays} min={7} unit="days" />
                <h3>Group</h3>
                <Num name="rules.groupSize" label="People training together" value={p.rules.groupSize} min={1} max={30} />
              </div>
            </div>
          </section>

          <div className="st-save">
            <button className="b" type="submit" disabled={run.isPending}>{run.isPending ? 'Saving…' : 'Save settings'}</button>
            <button className="b g sm" type="button" disabled={run.isPending} onClick={reset}>Reset to defaults</button>
            <small className="note">Version {p.version}</small>
          </div>
        </form>
      )}

      <section className="legacy" id="st-library"><LibrarySection /></section>
      <section id="st-people" className="st-people">
        <div className="card">
          <h2>Logins</h2>
          <p className="note">Add people and set their passwords on <Link href="/members">Members</Link>. They sign in with their first name.</p>
        </div>
        <div className="legacy"><UsualWeights /></div>
      </section>
      <DaysAheadCard />
      <ProgramDetailsCard />
      <PriceCard />
      <section className="card" id="st-first-run">
        <h2>First-run questions</h2>
        <p className="note">The four questions people answer when they first open the app (and any time from Profile). Answers show in each person's panel on Members.</p>
        <FirstRunEditor />
      </section>
    </div>
  );
}

function Group({ g, rec, pub }: { g: string; rec: Record<string, number>; pub: (g: string, k: string) => number | undefined }) {
  const [vals, setVals] = useState(rec);
  const sum = Object.values(vals).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  return (
    <fieldset className="st-group">
      <legend><b>{GROUPS[g]?.title ?? g}</b> <span className={sum === 100 ? 'note' : 'st-off'}>{sum}%</span></legend>
      <small className="note">{GROUPS[g]?.help}</small>
      {Object.entries(rec).map(([k, v]) => (
        <label key={k} className="st-pct">
          <span>{LABELS[`${g}.${k}`] ?? LABELS[k] ?? k}</span>
          <span className="st-in"><input className="in" type="number" name={`${g}.${k}`} min={0} max={100} defaultValue={v} onChange={(e) => setVals((o) => ({ ...o, [k]: Number(e.target.value) }))} /><small>%</small></span>
          {pub(g, k) !== undefined ? <small className="note">published {pub(g, k)}%</small> : <small />}
        </label>
      ))}
    </fieldset>
  );
}

function tileNote(id: string, d: SettingsData | undefined): string {
  if (!d) return '';
  const p = d.policy;
  switch (id) {
    case 'schedule': return `${d.group.training_days.length} days a week · ${d.profiles.find((x) => x.id === d.group.default_equipment_id)?.name ?? 'no location'}`;
    case 'mix': return `${p.targets.priority.task}% for time · ${p.targets.load.heavy}% heavy`;
    case 'ranking': return `Variety ${p.weights.variety} · freshness ${p.weights.freshness}`;
    case 'rules': return `No repeat within ${p.rules.noRepeatWorkoutDays} days · max ${p.rules.maxMinutes} min`;
    case 'library': return 'Published workouts, import';
    case 'ahead': return 'How far people can look, per program';
    case 'people': return 'Usual weights, passwords';
    default: return 'Comes with sign-up';
  }
}
