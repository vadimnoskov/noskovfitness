import { useEffect, useState, type DragEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { WarmUpEditor, type DayWarmUp } from '@/components/WarmUp';
import { useFitnessAction, useGetDrafts, getGetDraftsQueryKey } from '@workspace/api-client-react';
import { WorkoutFinder } from '@/components/WorkoutFinder';
import { movementLine, structureLabel, workoutTitle, workoutLines, workoutText, type ScoreBreakdown, type Workout } from '@workspace/fitness-core';
import type { PlannedDay as BasePlannedDay } from '@/lib/data';
import { addDays, weekStart, longDate, short, DOW } from '@/lib/dates';
import { Chips } from '@/components/Chips';
import { usePage, PageStatus, ActionForm } from '@/lib/api';
import { ProgramPicker } from '@/lib/program';
import { AsWritten } from '@/pages/today';

type PlannedDay = BasePlannedDay & { held?: boolean; writtenText?: string | null; repeat?: { everyDays: number; until: string | null; times: number | null; from?: string | null } | null; warmUp: DayWarmUp };
type ProgramData = { days: PlannedDay[]; profiles: { id: string; name: string }[]; group: { training_days: number[]; default_equipment_id?: string | null; track?: string } };
type Profile = { id: string; name: string };

const localToday = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const ZOOMS = ['Compact', 'Normal', 'Detailed'] as const;

/** Run a coach action from code (drag & drop, pick a workout) and reload, like the form-based actions do. */
function useRun() {
  const m = useFitnessAction();
  const run = (action: Parameters<typeof m.mutate>[0]['action'], data: Record<string, string>) =>
    m.mutate({ action, data }, { onSuccess: () => window.location.reload() });
  return { run, pending: m.isPending, error: m.error as { data?: { error?: string } } | null };
}

export default function ProgramPage() {
  const [here] = useLocation(); // /program, or /program/full inside the new console
  const sp = Object.fromEntries(new URLSearchParams(useSearch())) as { from?: string; weeks?: string };
  const from = weekStart(sp.from && /^\d{4}-\d\d-\d\d$/.test(sp.from) ? sp.from : localToday());
  const weeks = Math.min(8, Math.max(1, Number(sp.weeks) || 2));
  const to = addDays(from, weeks * 7 - 1);
  const [zoom, setZoom] = useState<number>(() => { try { return Number(localStorage.getItem('nf-program-zoom') ?? 1); } catch { return 1; } });
  useEffect(() => { try { localStorage.setItem('nf-program-zoom', String(zoom)); } catch { /* private mode */ } }, [zoom]);
  const q = usePage<ProgramData>({ screen: 'program', from, to });
  const { run, pending, error } = useRun();
  const [dragId, setDragId] = useState<string | null>(null);
  if (!q.data) return <><h1>Program</h1><ProgramPicker /><PageStatus q={q} /></>;
  const { days, profiles, group } = q.data;
  const proposed = days.filter((d) => d.status === 'proposed').length;
  const trainingNames = group.training_days.map((d) => DOW[d - 1]).join(', ');
  const today = localToday();
  // The minimal-equipment program follows the family's: its days come from there, so nothing is planned here.
  const following = group.track === 'minimal';

  const onDrop = (date: string) => (e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || dragId;
    setDragId(null);
    if (id) run('move', { id, date });
  };

  return (
    <>
      <h1>Program</h1><ProgramPicker />
      {following ? null : <p className="small">The engine proposes a workout for each training day ({trainingNames}). Approve, or drag a workout to another day: onto an empty day it moves (the old day becomes rest), onto another workout the two swap. "More…" on each day has move (or keep both on one day), skip and bring back later, time cap, repeat, pick any workout and alternatives. Targets and rules are in <Link href="/settings">Settings</Link>.</p>}

      {following ? (
        <div className="panel">
          <p><b>This program follows the family's program.</b> Each day is the family's workout in its minimal-equipment version: dumbbells at 25/15 lb per hand (or the heaviest pair you have), running instead of machines, single-unders or jumping jacks instead of double-unders, no muscle-ups, handstands, rope climbs or other high-skill gymnastics, and heavy days as slow sets (about 4 seconds down, a 2-second pause, then up fast). Each card shows the family's workout and what changed.</p>
          <p>You can change any day here too: approve, swap to an alternative or any library workout (it becomes its home version), move, skip, time cap, warm-up. A day you change here is <b>yours</b>: the family's re-plans no longer touch it. "Use the family's version again" under More… undoes that.</p>
        </div>
      ) : null}
      <div className="panel">
        {following ? null : <ActionForm key={from + weeks} action="propose" className="bar">
          <input type="hidden" name="today" value={today} />
          <label>From <input type="date" name="from" defaultValue={from} required /></label>
          <label>Weeks <select name="weeks" defaultValue={String(weeks)}>{[1, 2, 3, 4, 6, 8].map((w) => <option key={w} value={w}>{w}</option>)}</select></label>
          <button className="btn primary" type="submit">Propose workouts</button>
        </ActionForm>}
        <div className="bar">
          <ActionForm action="approveAll"><input type="hidden" name="from" value={from} /><input type="hidden" name="to" value={to} /><button className="btn" disabled={!proposed}>Approve all {proposed} proposed</button></ActionForm>
          {following ? null : <ActionForm action="replan"><input type="hidden" name="today" value={today} /><input type="hidden" name="from" value={from} /><input type="hidden" name="to" value={to} /><button className="btn" disabled={!proposed}>Re-plan proposed days</button></ActionForm>}
          <span style={{ flex: 1 }} />
          <span className="zoom" role="group" aria-label="Zoom">
            <button className="btn sm" type="button" onClick={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0} aria-label="Zoom out">−</button>
            <span className="small">{ZOOMS[zoom]}</span>
            <button className="btn sm" type="button" onClick={() => setZoom(Math.min(2, zoom + 1))} disabled={zoom === 2} aria-label="Zoom in">+</button>
          </span>
        </div>
        <div className="bar small">
          <Link className="btn" href={`${here}?from=${addDays(from, -7 * weeks)}&weeks=${weeks}`}>← Earlier</Link>
          <span>{longDate(from)} – {longDate(to)}</span>
          <Link className="btn" href={`${here}?from=${addDays(from, 7 * weeks)}&weeks=${weeks}`}>Later →</Link>
          {[1, 2, 4].map((w) => <Link key={w} className="btn" aria-current={w === weeks} href={`${here}?from=${from}&weeks=${w}`}>{w} wk</Link>)}
        </div>
        {error ? <p className="warn" role="alert">{error.data?.error ?? 'That change could not be saved.'}</p> : null}
      </div>

      <div className={`pweeks z${zoom}`} aria-busy={pending}>
        <div className="pw-head"><span />{DOW.map((d) => <span key={d}>{d}</span>)}</div>
        {Array.from({ length: weeks }, (_, w) => addDays(from, w * 7)).map((ws) => (
          <div key={ws} className="pw-row">
            <span className="pw-label">{short(ws)}</span>
            {DOW.map((_, i) => {
              const date = addDays(ws, i);
              const here = days.filter((d) => d.date === date && d.status !== 'skipped');
              const skipped = days.filter((d) => d.date === date && d.status === 'skipped');
              return (
                <div key={date} className={`pw-cell${date === today ? ' today' : ''}${dragId ? ' droppable' : ''}`}
                  onDragOver={(e) => { if (dragId) e.preventDefault(); }} onDrop={onDrop(date)}>
                  <div className="pw-date">{short(date)}</div>
                  {here.map((d) => (
                    <DayCard key={d.id} d={d} zoom={zoom} profiles={profiles} run={run} following={following}
                      onDragStart={(e) => { e.dataTransfer.setData('text/plain', d.id); e.dataTransfer.effectAllowed = 'move'; setDragId(d.id); }}
                      onDragEnd={() => setDragId(null)} />
                  ))}
                  {!here.length ? (
                    <div className="pw-rest">
                      <span className="small">Rest{skipped.length ? ' (skipped)' : ''}</span>
                      {date >= today ? <>
                        <button className="btn sm" type="button" disabled={pending} onClick={() => run('insert', { date })}>+ Add</button>
                        <button className="btn ghost sm" type="button" disabled={pending} title="A run, row, bike or other single machine piece" onClick={() => run('insert', { date, mono: '1' })}>{following ? '+ Run' : '+ Run/row'}</button>
                      </> : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}

/** "Why this workout": the facts behind the planner's pick, in plain words. */
function WhyCard({ d }: { d: PlannedDay }) {
  const s = d.origin.score;
  const why = s?.why;
  const plain = (n: string) => n.replace(/^fills (.*) gap$/, 'fills a gap in $1');
  return (
    <details className="why small">
      <summary>Why this workout</summary>
      <div className="why-body">
      <button type="button" className="btn sm why-close" onClick={(e) => { (e.currentTarget.closest('details') as HTMLDetailsElement).open = false; }}>Close</button>
      <b className="why-title">{d.name ?? 'Workout'} · {d.date}</b>
      {d.origin.by !== 'engine' ? <p>Chosen by the coach.</p> : !why ? <p>Proposed before explanations were stored; re-plan the day to see one.</p> : (
        <>
          {s!.notes.length ? <p><b>Deciding points:</b> {s!.notes.map(plain).join('; ')}.</p> : null}
          <p><b>The mix</b> over the last {why.windowDays} days ({why.windowWorkouts} workouts, done and planned), share against your target:</p>
          <ul>{why.mix.map((m, i) => <li key={i}>{m.label}: <b>{m.bucket}</b> {m.recent}% vs {m.target}%{m.recent < m.target - 3 ? ' (below target)' : m.recent > m.target + 3 ? ' (above target)' : ''}</li>)}</ul>
          <p><b>Movements:</b> {why.movements.map((m) => `${m.name} ${m.daysSince === null ? `not in the last ${why.lookbackDays ?? 180} days` : m.daysSince === 0 ? 'planned the same day' : `${m.daysSince} days ago`}`).join('; ')}.</p>
          <p><b>Rules checked:</b></p>
          <ul>{why.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          {d.alternatives.length ? <p>{d.alternatives.length} close alternatives are under More…</p> : null}
        </>
      )}
      </div>
    </details>
  );
}

function ScoreBars({ s }: { s?: ScoreBreakdown }) {
  if (!s) return null;
  const rows: [string, number][] = [['variety', s.variety], ['freshness', s.freshness], ['benchmark', s.benchmark], ['weakness', s.weakness]];
  return (
    <div className="score" title={`total ${s.total}${s.penalty ? `, penalty ${s.penalty}` : ''}`}>
      {rows.map(([k, v]) => <div key={k} className="sr"><span>{k}</span><div className="trk"><div className="fill" style={{ width: `${Math.round(v * 100)}%` }} /></div></div>)}
      {s.notes.length ? <div className="small">{s.notes.join(' · ')}</div> : null}
    </div>
  );
}

/** Search the whole library and put any workout on this day (the no-repeat rule doesn't apply to your own choices). */
function PickAny({ d, run }: { d: PlannedDay; run: ReturnType<typeof useRun>['run'] }) {
  return <div className="pick"><WorkoutFinder label="Pick any workout" pickLabel="Put this workout on this day" onPick={(w) => run('swap', { id: d.id, workoutId: w.id })} /></div>;
}

type DraftRow = { index: number; template: string; title: string; workout: Workout; why: string[]; cards: string[] };
/** The workout designer: drafts from the methodology templates for this day; the coach picks one (it joins the library). */
function Drafts({ d, run }: { d: PlannedDay; run: ReturnType<typeof useRun>['run'] }) {
  const [open, setOpen] = useState(false);
  const q = useGetDrafts({ dayId: d.id }, { query: { enabled: open, queryKey: getGetDraftsQueryKey({ dayId: d.id }) } });
  const rows = (q.data as { drafts?: DraftRow[] } | undefined)?.drafts;
  return (
    <div className="drafts">
      {!open ? <button type="button" className="btn sm" onClick={() => setOpen(true)}>Draft a workout</button> : (
        <>
          <b className="small">Drafts for this day</b>
          <p className="small">Built from the methodology templates (couplet, triplet, intervals, dumbbell Tabata) with movements that fit this location and weren't done in the 2 days around it; reps and Rx loads are each movement's most common prescription in published workouts. Nothing is saved until you pick one; the one you pick joins the library.</p>
          {!rows ? <p className="small">{q.isError ? 'Could not draft.' : 'Drafting…'}</p> : !rows.length ? <p className="small">No draft fits this location.</p> : rows.map((r) => (
            <div key={r.index} className="alt">
              <div>
                <b>{r.title}</b>
                <div className="small">{structureLabel(r.workout.structure)} · {r.workout.movements.map((m) => movementLine(m)).join(' · ')}</div>
                <ul className="small">{r.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </div>
              <button type="button" className="btn sm" onClick={() => run('useDraft', { id: d.id, draft: String(r.index) })}>Use this draft</button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

/** The workout as BTWB writes it: "21-15-9 reps, for time of:", then a line per movement (selectable, copyable). */
function WorkoutLines({ w, max }: { w: Workout; max: number }) {
  const [head, ...rest] = workoutLines(w);
  return (
    <div className="wtext">
      <div className="small">{head}</div>
      <ul className="mv">{rest.slice(0, max).map((l, i) => <li key={i}>{l}</li>)}{rest.length > max ? <li className="small">+{rest.length - max} more</li> : null}</ul>
    </div>
  );
}

/** The family's workout this day follows, and what changed for minimal equipment. */
function FamilyCompare({ d, zoom }: { d: PlannedDay; zoom: number }) {
  const fam = d.family!;
  const title = workoutTitle({ ...fam.workout, benchmark: fam.benchmark as never });
  return (
    <details className="compare small" open={zoom === 2}>
      <summary>Family: <b>{title}</b>{d.origin.alternative ? ' (no home version; using an alternative)' : ''}</summary>
      {zoom >= 1 ? <WorkoutLines w={fam.workout} max={zoom === 2 ? 40 : 7} /> : null}
      {d.origin.changes?.length ? <ul className="changes">{d.origin.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p>Same as the family's.</p>}
    </details>
  );
}

/** Copies the workout's text (title, header, movements, cap) to the clipboard. */
export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1500);
  };
  return <button type="button" className="btn sm copy" onClick={copy} title="Copy the workout as text">{done ? 'Copied' : 'Copy text'}</button>;
}

function DayCard({ d, zoom, profiles, run, following, onDragStart, onDragEnd }: {
  d: PlannedDay; zoom: number; profiles: Profile[]; run: ReturnType<typeof useRun>['run']; following?: boolean;
  onDragStart: (e: DragEvent) => void; onDragEnd: () => void;
}) {
  const title = workoutTitle({ ...d.workout, benchmark: d.benchmark as never });
  const isBm = d.benchmark && d.benchmark.category !== 'lift';
  // Days on a following program can be changed here too; that day is then held (the family's changes skip it).
  const open = d.status === 'proposed' || d.status === 'approved';
  const cap = d.workout.structure.kind === 'for-time' ? d.workout.structure.capMin : undefined;
  return (
    <article className={`pday ${d.status}`}>
      <div className="pday-top" draggable={open} onDragStart={onDragStart} onDragEnd={onDragEnd} title={open ? 'Drag to another day' : undefined}>
        {open ? <span className="grip" aria-hidden="true">⠿</span> : null}
        <span className={`status ${d.status}`}>{d.status}</span>
        {d.origin.by === 'coach' ? <span className="small">your choice</span> : null}
        {following && d.held ? <span className="small" title="You changed this day here; the family's re-plans leave it alone">yours</span> : null}
        {d.repeat ? <span className="small" title="Repeats on a schedule you set">↻ {d.repeat.everyDays}d{d.repeat.times ? ` ×${d.repeat.times}` : ''}</span> : null}
      </div>
      <Chips mods={d.tags.modalityPattern} load={d.tags.load} volume={d.tags.volume} priority={d.tags.priority} />
      <h3>{isBm ? <span className="bm">★ </span> : null}{title}</h3>
      {zoom >= 1 ? (
        <>
          {d.workout.originalText ? <AsWritten text={d.workout.originalText} /> : null}
          <WorkoutLines w={d.workout} max={zoom === 2 ? 40 : 7} />
          <CopyButton text={workoutText({ ...d.workout, benchmark: d.benchmark as never, originalText: d.writtenText ?? d.workout.originalText })} />
        </>
      ) : null}
      {d.origin.by === 'minimal' && d.family ? <FamilyCompare d={d} zoom={zoom} /> : null}
      {zoom === 2 && d.warnings.length ? <p className="warn">{d.warnings.join(' · ')}</p> : null}
      {d.ruleIssue && !following ? (
        <div className="warn" role="note">Breaks a rule here: {d.ruleIssue}.
          <ActionForm action="fixDay"><input type="hidden" name="id" value={d.id} /><button className="btn sm">{d.status === 'approved' ? 'Unapprove and re-plan this day' : 'Re-plan this day'}</button></ActionForm>
        </div>
      ) : null}
      {d.volume?.length ? (zoom === 2
        ? <div className="warn" role="note"><b>Volume</b>{d.volume.map((v) => <div key={v.athleteId}>{v.name}: {v.warnings.join('; ')}</div>)}</div>
        : <details className="warn small"><summary>Volume warning: {d.volume.map((v) => v.name).join(', ')}</summary>{d.volume.map((v) => <div key={v.athleteId}>{v.name}: {v.warnings.join('; ')}</div>)}</details>) : null}
      {zoom >= 1 && open ? <WhyCard d={d} /> : null}
      {zoom === 2 && d.origin.by === 'engine' ? <ScoreBars s={d.origin.score} /> : null}
      <div className="actions">
        {d.status === 'proposed' ? <ActionForm action="approve"><input type="hidden" name="id" value={d.id} /><button className="btn primary sm">Approve</button></ActionForm> : null}
        {d.status === 'approved' ? <ActionForm action="unapprove"><input type="hidden" name="id" value={d.id} /><button className="btn sm">Unapprove</button></ActionForm> : null}
      </div>
      {open ? (
        <details className="more">
          <summary>More…</summary>
          {following && d.held ? (
            <ActionForm action="followFamily" className="row">
              <input type="hidden" name="id" value={d.id} />
              <button className="btn sm">Use the family's version again</button>
              <span className="small">Drops your change on this day.</span>
            </ActionForm>
          ) : null}
          <details className="wu">
            <summary>Warm-up{d.warmUp.source !== 'suggested' ? ' (coach\'s)' : ''}</summary>
            <WarmUpEditor dayId={d.id} warmUp={d.warmUp} reload />
          </details>
          <ActionForm action="move" className="row">
            <input type="hidden" name="id" value={d.id} />
            <label>Move to <input type="date" name="date" defaultValue={d.date} required /></label>
            <label>If that day has a workout <select name="both" defaultValue="">
              <option value="">swap the two</option>
              <option value="first">keep both, this one first</option>
              <option value="second">keep both, this one second</option>
            </select></label>
            <button className="btn sm">Move</button>
          </ActionForm>
          <p className="small">Keep both for a two-workout day, e.g. a mile run before the day's lift. Dragging onto another workout swaps them.</p>
          <ActionForm action="setLocation" className="row">
            <input type="hidden" name="id" value={d.id} />
            <label>Location <select name="equipmentId" defaultValue={d.equipmentId ?? ''}>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <button className="btn sm">Set</button>
          </ActionForm>
          {d.workout.structure.kind === 'for-time' ? (
            <ActionForm action="setCap" className="row">
              <input type="hidden" name="workoutId" value={d.workoutId} />
              <label>Time cap <input type="number" name="capMin" min={0} max={120} defaultValue={cap ?? ''} placeholder="min" /> min</label>
              <button className="btn sm">Save</button>
            </ActionForm>
          ) : null}
          <ActionForm action="setRepeat" className="row wrap">
            <input type="hidden" name="workoutId" value={d.workoutId} />
            <input type="hidden" name="today" value={localToday()} />
            <label>Repeat in <input type="number" name="everyDays" min={0} max={365} defaultValue={d.repeat?.everyDays ?? ''} placeholder="days" /> days,</label>
            <label><input type="number" name="times" min={0} max={52} defaultValue={d.repeat?.times ?? 1} style={{ width: '4em' }} /> time(s)</label>
            <label>or until <input type="date" name="until" defaultValue={d.repeat?.until ?? ''} /></label>
            <button className="btn sm">Save</button>
          </ActionForm>
          <p className="small">Plans this workout again that many days after it was last done, an exception to the no-repeat rule for this workout only. Once by default (a re-test in a couple of months); more times for a test block. 0 days removes it; 0 times repeats until the end date.</p>
          <div className="row">
            <ActionForm action="skip"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="mode" value="push" /><button className="btn sm" title="Move this and all later open days to the next training day">Push forward</button></ActionForm>
            <ActionForm action="skip"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="mode" value="drop" /><button className="btn sm">Skip (rest)</button></ActionForm>
          </div>
          <ActionForm action="skip" className="row wrap">
            <input type="hidden" name="id" value={d.id} /><input type="hidden" name="mode" value="later" /><input type="hidden" name="today" value={localToday()} />
            <label>Skip, bring back from <input type="date" name="from" defaultValue={addDays(localToday(), 14)} required /></label>
            <button className="btn sm">Skip, bring back</button>
          </ActionForm>
          <p className="small">For a good workout you missed: it is planned again once, ahead of the engine's own picks, on the first training day from that date. Days planned before then keep their workouts.{d.repeat?.from ? ` This workout is set to come back from ${d.repeat.from}.` : ''}</p>
          <div className="row">
            {d.status === 'proposed' ? <ActionForm action="neverPropose"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="workoutId" value={d.workoutId} /><button className="btn ghost sm" title="Exclude this workout from future proposals">Never propose</button></ActionForm> : null}
          </div>
          <PickAny d={d} run={run} />
          <Drafts d={d} run={run} />
          {d.alternatives.length ? (
            <div className="alts">
              <b className="small">Engine's alternatives</b>
              {d.alternatives.map((a) => a.workout && a.tags ? (
                <ActionForm key={a.candidateId} action="swap" className="alt">
                  <input type="hidden" name="id" value={d.id} /><input type="hidden" name="workoutId" value={a.candidateId} />
                  <div>
                    <Chips mods={a.tags.modalityPattern} load={a.tags.load} volume={a.tags.volume} priority={a.tags.priority} />
                    <b>{workoutTitle({ ...a.workout })}</b>
                    <div className="small">{a.workout.movements.slice(0, 4).map((m) => movementLine(m)).join(' · ')}{a.score?.notes?.length ? ` · ${a.score.notes.join(', ')}` : ''}</div>
                  </div>
                  <button className="btn sm">Use</button>
                </ActionForm>
              ) : null)}
            </div>
          ) : null}
        </details>
      ) : null}
    </article>
  );
}
