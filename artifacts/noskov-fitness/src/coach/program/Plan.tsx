/** The Plan tab: how the weeks shown fit the targets, and a short card per workout. Drag a card to move it. */
import { useState, type DragEvent } from 'react';
import { workoutLines } from '@workspace/fitness-core';
import { addDays, DOW } from '@/lib/dates';
import { niceDate, shortDay } from '../format';
import type { Pick } from './Day';
import { Replan } from './Replan';
import { BoardChips, FitStrip, Muscles, Seg, isMine, itemOf, live, weekOf, type Board, type Day, type Prog, type ProgramData, type useProgramRun } from './shared';

export const SHOW = [['full', 'Full'], ['both', 'Full + Home'], ['home', 'Home']] as const;
export type Show = (typeof SHOW)[number][0];
const stored = (k: string) => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const store = (k: string, on: boolean) => { try { localStorage.setItem(k, on ? '1' : '0'); } catch { /* private mode */ } };

export function Plan({ main, home, show, from, to, weeks, today, full, min, board, follows, act, onShow, onBalance, onPick }: {
  main: Prog; home?: Prog; show: Show; from: string; to: string; weeks: number; today: string; full: ProgramData; min?: ProgramData; board: Board; follows: boolean;
  act: ReturnType<typeof useProgramRun>; onShow: (s: Show) => void; onBalance: () => void; onPick: (p: Pick) => void;
}) {
  const [details, setDetails] = useState(() => stored('cx.pb.details'));
  const [muscles, setMuscles] = useState(() => stored('cx.pb.muscles'));
  const [drag, setDrag] = useState<{ id: string; program: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  // On a phone the days are one long list, so this week starts at today.
  const [earlier, setEarlier] = useState(false);
  const [replan, setReplan] = useState(false);
  const fullDays = live(full.days), homeDays = live(min?.days);
  const program = show === 'home' && home ? home : main, days = show === 'home' && home ? homeDays : fullDays;
  const items = fullDays.map(itemOf);
  const training = new Set(full.group.training_days);
  const waiting = [[main.id, fullDays], ...(home ? [[home.id, homeDays]] : [])].map(([p, ds]) => [p as string, (ds as Day[]).filter((d) => d.status === 'proposed' && d.date >= today).length] as const);
  const toApprove = waiting.reduce((a, [, n]) => a + n, 0);
  // The home program takes the family's approvals; its own changed days are approved with them.
  const approve = () => {
    const start = from < today ? today : from;
    const [first, second] = waiting.filter(([, n]) => n);
    if (first) act.run(first[0], 'approveAll', { from: start, to }, 'Approved', () => { if (second) act.run(second[0], 'approveAll', { from: start, to }, 'Approved'); });
  };
  const drop = (date: string) => (e: DragEvent) => {
    e.preventDefault(); setOver(null);
    const d = drag; setDrag(null);
    if (d && days.find((x) => x.id === d.id)?.date !== date) act.run(d.program, 'move', { id: d.id, date, both: '' }, `Moved to ${shortDay(date)}`);
  };

  return (
    <>
      <div className="row sp">
        <div className="row">
          {home ? <Seg label="Tracks" options={SHOW.map(([k, l]) => [k, l])} value={show} onPick={onShow} /> : null}
          <Seg label="Card size" options={[['0', 'Short'], ['1', 'Details']]} value={details ? '1' : '0'} onPick={(v) => { setDetails(v === '1'); store('cx.pb.details', v === '1'); }} />
          <button className="b g sm" type="button" aria-pressed={muscles} onClick={() => { setMuscles(!muscles); store('cx.pb.muscles', !muscles); }}>{muscles ? '✓ Muscles' : 'Muscles'}</button>
        </div>
        <div className="row">
          <button className="b g sm" type="button" disabled={!toApprove || act.pending} onClick={approve}>{toApprove ? `Approve ${toApprove}` : 'All approved'}</button>
          {follows ? null : <button className="b sm" type="button" disabled={act.pending || to < today} onClick={() => setReplan(true)}>{fullDays.length ? 'Re-plan…' : 'Plan these weeks…'}</button>}
        </div>
      </div>
      {show === 'home' ? <p className="note">The home track: each day is the family's workout with light dumbbells, a jump rope and running. A day you change here is marked "yours" and no longer follows the family's.</p>
        : follows ? <p className="note">This program fills Monday to Friday from {home?.name ?? 'Minimal Equipment'} by itself. Add a Sunday park workout on the Sunday.</p>
        : <FitStrip items={items} targets={board.policy.targets} onOpen={onBalance} />}
      <p className="note pb-help">{show === 'home' || follows ? '' : 'Teal bars are this plan, orange lines are your targets. '}<span className="wide-only">Drag a card to move it; on another card the two trade days.</span><span className="phone-only">Tap a card to read, swap or move it.</span>{muscles ? ' Muscle bars, left to right: legs, hips and back, pressing, pulling, midline. Amber is high volume, red is heavy.' : ''}</p>
      <div className="scroll">
        <div className="pb-board" aria-busy={act.pending}>
          <div className="pb-wk h" aria-hidden="true"><span />{DOW.map((d) => <span key={d}>{d}</span>)}</div>
          {Array.from({ length: weeks }, (_, w) => addDays(from, w * 7)).map((mon) => {
            const c = weekOf(items, mon), r = board.policy.rules;
            const mark = (ok: boolean, t: string) => <span className={ok ? '' : 'no'}>{ok ? '✓' : '✕'} {t}</span>;
            return (
              <div className={`pb-wk${mon < today && addDays(mon, 7) > today && !earlier ? ' now' : ''}`} key={mon}>
                <div className="pb-wl"><b>{shortDay(mon)}</b>{show === 'home' || follows || !c.workouts ? null : <>
                  {r.heavyPerWeek ? mark(c.heavy >= r.heavyPerWeek, 'heavy') : null}{r.cardioPerWeek ? mark(c.cardio >= r.cardioPerWeek, 'cardio') : null}{mark(c.skill > 0, 'skill')}
                  <span>{c.benchmarks ? `★ ${c.benchmarks}` : 'no ★'}</span></>}</div>
                {mon < today && addDays(mon, 7) > today ? <button type="button" className="pb-earlier" aria-expanded={earlier} onClick={() => setEarlier(!earlier)}>{earlier ? 'Hide earlier days' : 'Show earlier days this week'}</button> : null}
                {DOW.map((dow, i) => {
                  const date = addDays(mon, i), here = days.filter((d) => d.date === date);
                  return (
                    <section key={date} aria-label={niceDate(date)} className={`pb-cell${over === date ? ' over' : ''}${date === today ? ' today' : ''}${date < today ? ' past' : ''}`}
                      onDragOver={(e) => { if (drag) { e.preventDefault(); if (over !== date) setOver(date); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null); }} onDrop={drop(date)}>
                      <span className="pb-dt"><span className="pb-dow">{dow} </span>{shortDay(date)}{date === today ? ' · today' : ''}</span>
                      {here.map((d) => <Card key={d.id} d={d} details={details} muscles={muscles} home={show === 'home'}
                        homeDay={show === 'both' ? homeDays.find((h) => h.date === date && h.seq === d.seq) ?? null : undefined}
                        onOpen={() => onPick({ program: program.id, date, id: d.id })} onHome={(h) => home && onPick({ program: home.id, date, id: h.id })}
                        onDrag={(on) => { setDrag(on ? { id: d.id, program: program.id } : null); if (!on) setOver(null); }} />)}
                      {!here.length ? (date >= today
                        ? <button type="button" className="pb-add" onClick={() => onPick({ program: program.id, date })}>{training.has(i + 1) ? '+ Add a workout' : 'Rest · add'}</button>
                        : <span className="pb-add off">Rest</span>) : null}
                    </section>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {replan ? <Replan program={main.id} from={from} to={to} weeks={weeks} today={today} days={fullDays} targets={board.policy.targets} act={act} onClose={() => setReplan(false)} /> : null}
    </>
  );
}

const noun = (s: string) => s.replace(/ \(minimal equipment\)$/i, '');

function Card({ d, details, muscles, home, homeDay, onOpen, onHome, onDrag }: {
  d: Day; details: boolean; muscles: boolean; home: boolean; homeDay?: Day | null; onOpen: () => void; onHome: (h: Day) => void; onDrag: (on: boolean) => void;
}) {
  const open = d.status === 'proposed' || d.status === 'approved';
  const lines = details ? workoutLines(d.workout).slice(1) : [];
  const flag = home ? null : d.ruleIssue ?? (d.volume?.length ? `Big volume jump: ${d.volume.map((v) => v.name).join(', ')}` : null);
  return (
    <article className={`pb-w ${d.status}`} draggable={open} onDragStart={(e) => { e.dataTransfer.setData('text/plain', d.id); e.dataTransfer.effectAllowed = 'move'; onDrag(true); }} onDragEnd={() => onDrag(false)}>
      <button type="button" className="pb-open" onClick={onOpen}>
        <span className="pb-st">{d.status === 'approved' ? <em>✓ Approved</em> : d.status === 'done' ? <em>✓ Done</em> : <span>Proposed</span>}
          <span>{isMine(d) ? <span title="Your choice: a re-plan leaves it alone">yours</span> : null}{d.again ? <span title={`Planned again ${shortDay(d.again)}`}> ↻</span> : null}</span></span>
        <BoardChips tags={d.tags} facts={d.facts} />
        <b>{d.facts.benchmark ? '★ ' : ''}{noun(d.facts.short)}</b>
        <small>{d.facts.format}</small>
        {lines.length ? <span className="pb-ls">{lines.slice(0, 8).map((l, i) => <span key={i}>{l}</span>)}</span> : null}
        {muscles ? <Muscles f={d.facts} /> : null}
        {d.review && d.review.status !== 'reviewed' ? <span className="pb-fl">{d.review.draft ? 'New draft, not reviewed' : 'Not reviewed'}</span> : null}
        {flag ? <span className="pb-fl">! {flag}</span> : null}
      </button>
      {homeDay ? <button type="button" className="pb-hm" onClick={() => onHome(homeDay)}><b>Home:</b> {noun(homeDay.facts.short) === d.facts.short ? 'the same' : noun(homeDay.facts.short)}{homeDay.held ? ' · yours' : ''}</button>
        : homeDay === null ? <span className="pb-hm off">No home version</span> : null}
    </article>
  );
}
