/** Everything about one day of a program: the workout, swapping it, moving or repeating it, and why it is there. */
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { createWorkout, useGetDrafts, getGetDraftsQueryKey } from '@workspace/api-client-react';
import { bucketsOf, sharesOf, workoutText, workoutTitle, workoutLines, structureLabel, WORKSHEET, SECTIONS, type Workout } from '@workspace/fitness-core';
import { CopyButton } from '@/components/CopyButton';
import { NoteText, WarmUpEditor } from '@/components/WarmUp';
import { addDays, DOW, weekStart } from '@/lib/dates';
import { niceDate, shortDay } from '../format';
import { ReviewPanel, useLibraryAct } from '../Library';
import { WorkoutBody } from '../Program';
import { Drawer } from '../Shell';
import { Finder } from './Finder';
import { BUCKETS, BoardChips, LOAD, Muscles, Seg, TargetBar, asProgram, errText, isMine, itemOf, lengthOf, live, schemeName, useWeeks, type Action, type Board, type Day, type Prog, type ProgramData, type useProgramRun } from './shared';

export type Pick = { program: string; date: string; id?: string };
type Act = ReturnType<typeof useProgramRun>;
type Do = (action: Action, data: Record<string, string>, said: string, after?: () => void) => void;
const TABS = [['w', 'Workout'], ['s', 'Swap'], ['m', 'Move and repeat'], ['y', 'Why']] as const;
type Tab = (typeof TABS)[number][0];
const cleaned = (s: string) => s.replace(/ \(minimal equipment\)$/i, '');

export function DayPanel({ pick, main, home, today, full, min, board, act, onPick, onClose }: {
  pick: Pick; main: Prog; home?: Prog; today: string; full: ProgramData; min?: ProgramData; board: Board; act: Act; onPick: (p: Pick) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>('w');
  const isHome = pick.program === home?.id || main.track === 'minimal';
  const data = pick.program === home?.id ? min : full;
  // By date when the id is gone: just added, or re-planned under a new id.
  const days = live(data?.days), day = days.find((d) => d.id === pick.id) ?? days.find((d) => d.date === pick.date);
  const run: Do = (action, d, said, after) => act.run(pick.program, action, d, said, after);
  const error = act.error ? <div className="warnbox" role="alert">{act.error}</div> : null;
  const track = home ? (isHome ? ' · Home' : '') : '';

  if (!day) return (
    <Drawer title={`${niceDate(pick.date)}${track}`} onClose={onClose}>
      {error}
      {pick.date >= today ? <Empty pick={pick} isHome={isHome} challenge={main.track === 'challenge'} act={act} run={run} /> : <p className="card">Nothing was planned on this day.</p>}
    </Drawer>
  );

  const open = day.status === 'proposed' || day.status === 'approved';
  const homeDay = !isHome && home ? live(min?.days).find((d) => d.date === day.date && d.seq === day.seq) : undefined;
  const status = { proposed: 'Proposed', approved: 'Approved', done: 'Done', skipped: 'Skipped' }[day.status];
  return (
    <Drawer title={`${day.facts.benchmark ? '★ ' : ''}${cleaned(day.facts.short)}`} onClose={onClose}>
      <p className="note">{niceDate(day.date)}{track} · {status}{isMine(day) ? ' · your choice, a re-plan leaves it alone' : ''}</p>
      {open ? <Seg<Tab> label="About this day" options={TABS.map(([k, l]): [Tab, string] => [k, l])} value={tab} onPick={setTab} /> : null}
      {error}
      {!open || tab === 'w' ? <WorkoutTab day={day} open={open} isHome={isHome} homeDay={homeDay} hasHome={!!home && !isHome} profiles={data?.profiles ?? []} program={pick.program} act={act} run={run}
        onSwap={() => setTab('s')} onHome={(h) => { setTab('w'); onPick({ program: home!.id, date: h.date, id: h.id }); }} /> : null}
      {open && tab === 's' ? (
        <>
          <section className="card"><span className="note">On this day now</span><BoardChips tags={day.tags} facts={day.facts} /><span>{workoutLines(day.workout).join(' · ')}</span></section>
          {isHome ? <p className="note">A library workout goes in as its home version.</p> : null}
          <Finder program={pick.program} date={day.date} day={day} days={days} busy={act.pending} label="Use this"
            onUse={(o) => run('swap', { id: day.id, workoutId: o.id }, `Swapped for ${o.facts.short}`, () => setTab('w'))} />
          <Drafts day={day} program={pick.program} busy={act.pending} onUse={(i, title) => run('useDraft', { id: day.id, draft: String(i) }, `Swapped for ${title}`, () => setTab('w'))} />
        </>
      ) : null}
      {open && tab === 'm' ? <MoveTab day={day} program={pick.program} isHome={isHome} today={today} busy={act.pending} run={run} onPick={onPick} onClose={onClose} /> : null}
      {open && tab === 'y' ? <WhyTab day={day} days={days} board={board} isHome={isHome || main.track === 'challenge'} /> : null}
    </Drawer>
  );
}

// ---------- an empty day ----------

function Empty({ pick, isHome, challenge, act, run }: { pick: Pick; isHome: boolean; challenge: boolean; act: Act; run: Do }) {
  const [write, setWrite] = useState(false);
  const [text, setText] = useState('');
  const save = useMutation({ mutationFn: () => createWorkout({ text }, asProgram(pick.program)), onSuccess: (r) => { if (r.id) run('insert', { date: pick.date, workoutId: r.id }, `Added to ${shortDay(pick.date)}`); } });
  return (
    <>
      <p className="note">Nothing planned.</p>
      <div className="row">
        {challenge ? null : <button className="b" type="button" disabled={act.pending} onClick={() => run('insert', { date: pick.date }, 'The planner picked one')}>Let the planner pick</button>}
        {challenge ? null : <button className="b g" type="button" disabled={act.pending} onClick={() => run('insert', { date: pick.date, mono: '1' }, 'Cardio day added')}>{isHome ? 'Add a run' : 'Run, row or bike'}</button>}
        <button className="b g" type="button" aria-expanded={write} onClick={() => setWrite(!write)}>Write my own</button>
      </div>
      {write ? (
        <form className="card" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <h2>Write a workout</h2>
          <textarea className="in lb-ta" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'21-15-9 reps, for time of:\nThruster, 95/65 lb\nPull-up'} aria-label="Workout text" />
          <p className="note">The format on the first line, then one movement per line. It is also saved in the library.</p>
          {save.isError ? <div className="warnbox" role="alert">{errText(save.error)}</div> : null}
          <div><button className="b sm" disabled={!text.trim() || save.isPending || act.pending}>Add to this day</button></div>
        </form>
      ) : null}
      <h2>Or add any workout from the library</h2>
      {isHome ? <p className="note">It goes in as its home version.</p> : null}
      <Finder program={pick.program} date={pick.date} days={[]} busy={act.pending} label="Add" onUse={(o) => run('insert', { date: pick.date, workoutId: o.id }, `Added to ${shortDay(pick.date)}`)} />
    </>
  );
}

// ---------- the workout ----------

function WorkoutTab({ day, open, isHome, homeDay, hasHome, profiles, program, act, run, onSwap, onHome }: {
  day: Day; open: boolean; isHome: boolean; homeDay?: Day; hasHome: boolean; profiles: { id: string; name: string }[]; program: string; act: Act; run: Do; onSwap: () => void; onHome: (h: Day) => void;
}) {
  const [editing, setEditing] = useState(false);
  const f = day.facts, t = day.tags, fam = isHome && day.origin.by === 'minimal' ? day.family : null;
  const cap = day.workout.structure.kind === 'for-time' ? day.workout.structure.capMin : undefined;
  const amount = f.heavyReps ? `${f.heavyReps} working reps` : [f.reps ? `about ${f.reps} reps` : '', f.meters ? `${f.meters.toLocaleString()} m` : ''].filter(Boolean).join(' + ') || 'to a max';
  return (
    <>
      <section className="card">
        <BoardChips tags={t} facts={f} />
        <div className="pb-lines"><WorkoutBody w={day.workout} written={day.writtenText ?? day.workout.originalText} /></div>
        {day.review && day.review.status !== 'reviewed' ? <NotReviewed id={day.workoutId} draft={day.review.draft} /> : null}
        <div className="row">
          {day.status === 'proposed' ? <button className="b" type="button" disabled={act.pending} onClick={() => run('approve', { id: day.id }, 'Approved')}>Approve</button> : null}
          {day.status === 'approved' ? <button className="b g" type="button" disabled={act.pending} onClick={() => run('unapprove', { id: day.id }, 'Back to proposed')}>Unapprove</button> : null}
          {open ? <button className="b g" type="button" onClick={onSwap}>Swap</button> : null}
          <CopyButton className="b g" text={workoutText({ ...day.workout, benchmark: day.benchmark as never, originalText: day.writtenText ?? day.workout.originalText })} />
        </div>
        {day.ruleIssue && !isHome ? <div className="warnbox">Against a rule here: {day.ruleIssue}.{open ? <> <button className="b g sm" type="button" disabled={act.pending} onClick={() => run('fixDay', { id: day.id }, 'The planner picked another one')}>Pick another one</button></> : null}</div> : null}
        {day.volume?.length ? <div className="warnbox">A big jump in volume: {day.volume.map((v) => `${v.name}: ${v.warnings.join('; ')}`).join(' · ')}</div> : null}
        {day.warnings.length ? <div className="note">{day.warnings.join(' · ')}</div> : null}
      </section>
      <div className="pb-sheet">
        <div>Time<b>{lengthOf(t, f).replace(/^h/, 'H')}</b></div><div>Total reps<b>{amount}</b>{t.volume}</div><div>Scheme<b>{schemeName(t.movementCount)}</b></div>
        <div>Load<b>{t.loadUnknown ? 'Not given' : LOAD[t.load].replace(/^./, (c) => c.toUpperCase())}</b></div>
        <div>Muscles<Muscles f={f} />{Object.keys({ ...f.stress.volume, ...f.stress.heavy }).length ? '' : 'none with high volume'}</div>
      </div>
      {hasHome ? (homeDay ? (
        <section className="card pb-home">
          <div className="row sp"><h2>Home version{homeDay.held ? ' (yours)' : ''}</h2><button className="b sm t" type="button" onClick={() => onHome(homeDay)}>Change it</button></div>
          <b>{cleaned(homeDay.facts.short)}</b><WorkoutBody w={homeDay.workout} />
          <Changes list={homeDay.origin.changes} />
        </section>
      ) : <p className="note">This workout has no home version on this day.</p>) : null}
      {fam ? (
        <section className="card">
          <h2>From the family's workout</h2>
          <b>{workoutTitle({ ...fam.workout, benchmark: fam.benchmark as never })}</b>{day.origin.alternative ? <span className="note">It has no home version, so another one is used.</span> : null}
          <Changes list={day.origin.changes} open />
        </section>
      ) : null}
      {isHome && day.held && open ? (
        <section className="card"><h2>Use the family's version again</h2><p className="note">Drops your change; this day follows the family's plan again.</p>
          <div><button className="b t sm" type="button" disabled={act.pending} onClick={() => run('followFamily', { id: day.id }, 'Follows the family again')}>Use the family's version</button></div></section>
      ) : null}
      <details className="card">
        <summary><b>Warm-up, about {day.warmUp.minutes} min</b>{day.warmUp.source !== 'suggested' ? <span className="note"> · yours</span> : null}</summary>
        {editing ? <div className="pb-wu"><WarmUpEditor key={day.warmUp.text} dayId={day.id} warmUp={day.warmUp} program={program} onDone={() => setEditing(false)} /></div>
          : <><div className="pb-note"><NoteText text={day.warmUp.text} /></div>{open ? <div><button className="b g sm" type="button" onClick={() => setEditing(true)}>Edit the warm-up</button></div> : null}</>}
      </details>
      {open && (day.workout.structure.kind === 'for-time' || profiles.length > 1) ? (
        <details className="card">
          <summary><b>Time cap and place</b></summary>
          {day.workout.structure.kind === 'for-time' ? (
            <form className="row" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('cap') || '0'); run('setCap', { workoutId: day.workoutId, capMin: v }, v === '0' ? 'No time cap' : `Time cap ${v} min`); }}>
              <label className="row">Time cap <input className="in" style={{ width: 90 }} key={cap} name="cap" type="number" min={0} max={120} defaultValue={cap ?? ''} placeholder="none" /> min</label><button className="b g sm" disabled={act.pending}>Save</button>
            </form>
          ) : null}
          {profiles.length > 1 ? (
            <label className="row">Place <select className="in" style={{ width: 'auto' }} value={day.equipmentId ?? ''} disabled={act.pending} onChange={(e) => run('setLocation', { id: day.id, equipmentId: e.target.value }, 'Place changed')}>
              {day.equipmentId ? null : <option value="">Not set</option>}{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          ) : null}
        </details>
      ) : null}
    </>
  );
}

function Changes({ list, open }: { list?: string[]; open?: boolean }) {
  if (!list?.length) return <span className="note">Nothing had to change.</span>;
  return <details open={open}><summary className="note">What changed</summary><ul>{list.map((c) => <li key={c}>{c}</li>)}</ul></details>;
}

/** A day whose workout isn't Reviewed (a new planner draft, or planned before the library review): review it here. */
function NotReviewed({ id, draft }: { id: string; draft: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = useLibraryAct();
  return (
    <>
      <div className="warnbox row sp">
        <span><b>{draft ? 'New draft, not reviewed' : 'Not reviewed'}</b><br />Marked Reviewed, it can come back in later plans. Left as it is, it stays on this day only.</span>
        <button className="b sm" type="button" onClick={() => setOpen(true)}>Review →</button>
      </div>
      {open ? (
        <Drawer title={draft ? 'Review this draft' : 'Review this workout'} onClose={() => setOpen(false)}>
          <div className="card"><ReviewPanel id={id} busy={busy} onSaved={() => undefined} onMark={async (a) => { setBusy(true); try { await act([id], a); setOpen(false); } finally { setBusy(false); } }} /></div>
        </Drawer>
      ) : null}
    </>
  );
}

type DraftRow = { index: number; title: string; workout: Workout; why: string[] };
/** The designer's drafts from the methodology templates; the one the coach uses joins the library. */
function Drafts({ day, program, busy, onUse }: { day: Day; program: string; busy: boolean; onUse: (index: number, title: string) => void }) {
  const [open, setOpen] = useState(false);
  const q = useGetDrafts({ dayId: day.id }, { query: { enabled: open, queryKey: [...getGetDraftsQueryKey({ dayId: day.id }), program, day.workoutId] }, request: asProgram(program) });
  const rows = (q.data as { drafts?: DraftRow[] } | undefined)?.drafts;
  return (
    <details className="card" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary><b>Draft a new workout</b></summary>
      <p className="note">Built from the methodology templates with movements that fit this place and were not done two days around it. The one you use joins the library.</p>
      {!rows ? <p className="note">{q.isError ? 'Could not draft.' : 'Drafting…'}</p> : !rows.length ? <p className="note">No draft fits this place.</p> : rows.map((r) => (
        <div key={r.index} className="item">
          <div className="row sp"><b>{r.title}</b><button className="b g sm" type="button" disabled={busy} onClick={() => onUse(r.index, r.title)}>Use this</button></div>
          <span className="note">{structureLabel(r.workout.structure)}</span><WorkoutBody w={r.workout} />
          <ul className="note">{r.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      ))}
    </details>
  );
}

// ---------- move and repeat ----------

const AGAIN: [number, string][] = [[4, 'In 4 weeks'], [8, 'In 8 weeks'], [12, 'In 12 weeks'], [26, 'In 6 months']];

function MoveTab({ day, program, isHome, today, busy, run, onPick, onClose }: { day: Day; program: string; isHome: boolean; today: string; busy: boolean; run: Do; onPick: (p: Pick) => void; onClose: () => void }) {
  const [both, setBoth] = useState<'' | 'first' | 'second'>('');
  const [start, setStart] = useState(() => { const w = weekStart(day.date), now = weekStart(today); return addDays(w, -7) < now ? now : addDays(w, -7); });
  const cal = useWeeks(program, start, addDays(start, 27)), days = live(cal.data?.days);
  const again = (weeks: number) => addDays(day.date, weeks * 7);
  return (
    <>
      <section className="card">
        <div className="row sp"><h2>Move to</h2><div className="row"><button className="b g sm" type="button" disabled={start <= weekStart(today)} onClick={() => setStart(addDays(start, -28))} aria-label="Earlier">←</button><button className="b g sm" type="button" onClick={() => setStart(addDays(start, 28))} aria-label="Later">→</button></div></div>
        <Seg<'' | 'first' | 'second'> label="If that day has a workout" options={[['', 'Trade places'], ['first', 'Both, this one first'], ['second', 'Both, this one second']]} value={both} onPick={setBoth} />
        <p className="note">{both ? 'Tap a day. Its workout stays there too, for a two-workout day.' : 'Tap a day. If it has a workout, the two trade places.'}</p>
        <div className="pb-cal">
          {DOW.map((d) => <span key={d} className="note">{d}</span>)}
          {Array.from({ length: 28 }, (_, i) => addDays(start, i)).map((date) => {
            const there = days.filter((d) => d.date === date), fixed = there.some((d) => d.status === 'done');
            return <button key={date} type="button" className={date === day.date ? 'me' : there.length ? '' : 'free'} disabled={busy || date < today || date === day.date || fixed}
              aria-label={`${niceDate(date)}: ${there.map((d) => d.facts.short).join(' and ') || 'free'}`}
              onClick={() => run('move', { id: day.id, date, both: there.length ? both : '' }, `Moved to ${shortDay(date)}`, () => onPick({ program, date, id: day.id }))}>
              <b>{shortDay(date)}</b><span>{there.map((d) => d.facts.short).join(' + ') || 'free'}</span></button>;
          })}
        </div>
      </section>
      <section className="card">
        <h2>Do it again</h2>
        <div className="row">{AGAIN.map(([w, l]) => <button key={w} className={`b sm ${day.again === again(w) ? 't' : 'g'}`} type="button" disabled={busy || day.again === again(w)} onClick={() => run('again', { id: day.id, date: again(w) }, `Planned again on ${shortDay(again(w))}`)}>{l}</button>)}</div>
        <p className="note">{day.again ? `Planned again on ${niceDate(day.again)}. To take it off, open that day.` : 'A re-test shows if the program is working. It goes on that date and a re-plan leaves it there.'}</p>
        {isHome ? null : (
          <details><summary className="note">Repeat it on a schedule{day.repeat ? `: every ${day.repeat.everyDays} days` : ''}</summary>
            <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const n = String(f.get('n') || '0'); run('setRepeat', { workoutId: day.workoutId, today, everyDays: n, times: String(f.get('times') || '1'), until: day.repeat?.until ?? '' }, n === '0' ? 'No repeat' : `Repeats every ${n} days`); }}>
              <label className="row">Every <input className="in" style={{ width: 80 }} name="n" type="number" min={0} max={365} defaultValue={day.repeat?.everyDays ?? ''} /> days,</label>
              <label className="row"><input className="in" style={{ width: 70 }} name="times" type="number" min={1} max={52} defaultValue={day.repeat?.times ?? 1} /> times</label>
              <button className="b g sm" disabled={busy}>Save</button>
            </form>
            <p className="note">For a test block. The planner puts it in when it is due, the next time these weeks are planned. 0 days takes the repeat off.</p>
          </details>
        )}
      </section>
      <section className="card">
        <h2>Not this day</h2>
        <div className="row">
          <button className="b g sm" type="button" disabled={busy} onClick={() => run('skip', { id: day.id, mode: 'drop' }, 'Rest day', onClose)}>Make it a rest day</button>
          <button className="b g sm" type="button" disabled={busy} onClick={() => run('skip', { id: day.id, mode: 'push' }, 'Pushed one training day forward', onClose)}>Push this and later days forward</button>
          {isHome ? null : <button className="b g sm" type="button" disabled={busy} onClick={() => run('skip', { id: day.id, mode: 'later', today, from: addDays(today, 14) }, 'Rest day; it comes back in two weeks', onClose)}>Skip, bring back in 2 weeks</button>}
          {day.status === 'proposed' && !isHome ? <button className="b g sm" type="button" disabled={busy} onClick={() => run('neverPropose', { id: day.id, workoutId: day.workoutId }, 'It will not be proposed again', onClose)}>Never propose it</button> : null}
        </div>
      </section>
    </>
  );
}

// ---------- why ----------

const SAME_DAY = (n: number) => (n === 1 ? '1 day' : `${n} days`);

function WhyTab({ day, days, board, isHome }: { day: Day; days: Day[]; board: Board; isHome: boolean }) {
  if (isHome) return <p className="card">This day follows another program. Open the full workout of the day to see why it was picked.</p>;
  const items = days.map(itemOf), why = day.origin.score?.why, notes = day.origin.score?.notes ?? [];
  const rows = SECTIONS.flatMap((s) => [...new Set(bucketsOf(s, day.tags))].map((k) => ({ s, k, now: sharesOf(s, items).get(k) ?? 0, target: (board.policy.targets[s] as Record<string, number>)[k]! })));
  const near = Object.keys(day.facts.rows).map((id) => {
    const gaps = days.filter((d) => d.id !== day.id && d.facts.rows[id]).map((d) => Math.abs(Date.parse(d.date) - Date.parse(day.date)) / 86400000);
    return { name: WORKSHEET.find((r) => r.id === id)?.name ?? id, gap: gaps.length ? Math.min(...gaps) : null };
  });
  return (
    <>
      <section className="card">
        <h2>What it adds to the mix</h2>
        {rows.map((r) => <div className="pb-br" key={r.s + r.k}><span>{BUCKETS[r.s].find(([k]) => k === r.k)![1]}{r.s === 'volume' ? ' reps' : r.s === 'load' && r.k !== 'bodyweight' ? ' load' : ''}</span><TargetBar now={r.now} target={r.target} /><span><b>{Math.round(r.now)}</b> / {r.target}%</span></div>)}
        <p className="note">Teal: its share of the weeks shown. Orange line: your target.</p>
      </section>
      {near.length ? <section className="card"><h2>Movements</h2>{near.map((m) => <p key={m.name}><b>{m.name}</b>: {m.gap === null ? 'on no other day of the weeks shown' : m.gap === 0 ? 'also in the other workout of the day' : `nearest other day is ${SAME_DAY(m.gap)} away`}</p>)}</section> : null}
      <section className="card">
        <h2>Why the planner picked it</h2>
        {day.origin.by === 'coach' ? <p>You chose this one.</p> : !notes.length ? <p>It fits the mix; nothing special decided it.</p> : <ul>{notes.map((n) => <li key={n}>{n.replace(/^fills (.*) gap$/, 'fills a gap in $1').replace(/^./, (c) => c.toUpperCase())}</li>)}</ul>}
        {day.ruleIssue ? <p className="pb-fl">! {day.ruleIssue}</p> : <p>✓ It keeps every rule on the Balance tab and in Settings.</p>}
        {why ? <details><summary className="note">All the rules it was checked against, when it was planned</summary><ul>{why.rules.map((r) => <li key={r}>{r}</li>)}</ul></details> : null}
      </section>
    </>
  );
}
