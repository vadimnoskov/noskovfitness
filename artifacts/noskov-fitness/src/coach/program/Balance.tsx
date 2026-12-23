/**
 * The Balance tab: the weeks shown against the coach's targets, the rules, whether people get better, and the Level 2
 * guide's analysis worksheet filled in from the plan. Targets and rules change here first and are saved, or tried in a
 * re-plan, with the bar at the bottom.
 */
import { useState } from 'react';
import { Link } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { savePlannerBoard } from '@workspace/api-client-react';
import { SECTIONS, WORKSHEET, bucketsOf, moveTarget, mondayOf, ruleChecks, sharesOf, targetFit, type BoardItem, type ProgrammingPolicy, type RuleCheck, type Section, type Targets } from '@workspace/fitness-core';
import { niceDate, shortDay } from '../format';
import { Replan, type Change } from './Replan';
import { AREAS, BUCKETS, SECTION_NAME, SECTION_NOTE, asProgram, errText, itemOf, live, verdict, type Board, type Day, type ProgramData, type useProgramRun } from './shared';

type RuleKey = 'heavyPerWeek' | 'cardioPerWeek' | 'maxBenchmarksPerWeek' | 'heavyRepsMax' | 'shortMixShare' | 'maxMinutes';
type Rule = { check: keyof ReturnType<typeof ruleChecks>; text: string; of: string; key?: RuleKey; range?: [number, number, number] };
const RULES: Rule[] = [
  { check: 'heavyPerWeek', key: 'heavyPerWeek', text: 'Heavy days a week, at least', of: 'weeks', range: [0, 3, 1] },
  { check: 'cardioPerWeek', key: 'cardioPerWeek', text: 'Cardio-only or interval days a week, at least', of: 'weeks', range: [0, 3, 1] },
  { check: 'maxBenchmarksPerWeek', key: 'maxBenchmarksPerWeek', text: 'Named benchmarks a week, usually at most', of: 'weeks', range: [0, 3, 1] },
  { check: 'heavyRepsMax', key: 'heavyRepsMax', text: 'Working reps on a heavy day, at most (the guide says about 7 to 25)', of: 'heavy days', range: [10, 60, 1] },
  { check: 'shortMixShare', key: 'shortMixShare', text: 'Couplets and triplets of 15 minutes or less, at least % of workouts', of: '%', range: [0, 90, 5] },
  { check: 'skill', text: 'High-skill gymnastics every week', of: 'weeks' },
  { check: 'heavyAfterVolume', text: 'No heavy work the day after high volume for the same muscles', of: 'found' },
  { check: 'sameMuscles', text: 'The same muscles two days in a row', of: 'found' },
  { check: 'maxMinutes', key: 'maxMinutes', text: 'Longest workout, minutes', of: 'workouts', range: [15, 90, 5] },
];
const said = (r: Rule, c: RuleCheck) => (r.of === 'found' ? (c.have ? `${c.have} time${c.have === 1 ? '' : 's'}${r.check === 'sameMuscles' ? '; now and then is fine' : ''}` : 'none found') : r.of === '%' ? `${c.have}% now` : `${c.have} of ${c.of} ${r.of}`);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function Balance({ program, from, to, weeks, today, data, board, follows, act, onPick }: {
  program: string; from: string; to: string; weeks: number; today: string; data: ProgramData; board: Board; follows: boolean; act: ReturnType<typeof useProgramRun>; onPick: (d: Day) => void;
}) {
  const [targets, setTargets] = useState<Targets>(board.policy.targets);
  const [rules, setRules] = useState<ProgrammingPolicy['rules']>(board.policy.rules);
  const [saved, setSaved] = useState(board.policy.version);
  const [replan, setReplan] = useState(false);
  // Saved here or in Settings meanwhile: start from what is saved now.
  if (saved !== board.policy.version) { setSaved(board.policy.version); setTargets(board.policy.targets); setRules(board.policy.rules); }
  const days = live(data.days), items = days.map(itemOf);
  const newTargets = !same(targets, board.policy.targets), newRules = RULES.flatMap((r) => (r.key && rules[r.key] !== board.policy.rules[r.key] ? [[r.key, rules[r.key]] as const] : []));
  const change: Change | undefined = newTargets || newRules.length ? { ...(newTargets ? { targets } : {}), ...(newRules.length ? { rules: Object.fromEntries(newRules) } : {}) } : undefined;
  const save = useMutation({ mutationFn: () => savePlannerBoard(change as Parameters<typeof savePlannerBoard>[0], asProgram(program)), onSuccess: async () => { act.say({ text: 'Targets saved. Days change when you re-plan.' }); await act.reload(); } });
  const reset = () => { setTargets(board.policy.targets); setRules(board.policy.rules); save.reset(); };
  const setOne = (s: Section, k: string, v: number) => setTargets((t) => ({ ...t, [s]: moveTarget(t[s] as Record<string, number>, k, v) }));
  const fit = targetFit(targets, items), checks = ruleChecks(items, rules);
  if (follows) return <p className="card">This program follows another one, so its balance is set there.</p>;

  return (
    <>
      <div className="row sp">
        <div className="row"><span className="note">Start targets from</span>
          {([['guide', 'L2 guide'], ['published', 'CrossFit.com since 2005']] as const).map(([k, l]) => <button key={k} className="b g sm" type="button" aria-pressed={same(targets, board.presets[k])} onClick={() => setTargets(board.presets[k])}>{same(targets, board.presets[k]) ? '✓ ' : ''}{l}</button>)}</div>
        <button className="b sm" type="button" disabled={to < today} onClick={() => setReplan(true)}>Preview a re-plan…</button>
      </div>
      <div className="row" style={{ flexWrap: 'nowrap' }}><span className="pb-fit">{items.length ? `${fit.total}%` : '–'}</span>
        <p>fit to your targets over {weeks === 1 ? 'this week' : `${weeks} weeks`}. The teal bar is what is planned. <b>Drag an orange handle</b> to change a target; the others in that box adjust so it stays 100%.</p></div>
      <div className="pb-bal">
        {SECTIONS.map((s) => {
          const a = sharesOf(s, items), v = verdict(s, items, targets), t = targets[s] as Record<string, number>;
          return (
            <section className="card" key={s}>
              <div className="row sp"><h2>{SECTION_NAME[s]}</h2><span className={`pb-say${v.bad ? ' bad' : ''}`}>{v.bad || !items.length ? '' : '✓ '}{v.text}</span></div>
              {BUCKETS[s].map(([k, n]) => (
                <label className="pb-br" key={k}><span>{n}</span>
                  <span className="pb-tk drag"><u style={{ width: `${Math.min(100, (a.get(k) ?? 0) / 0.8)}%` }} /><input type="range" min={0} max={80} value={Math.min(80, t[k]!)} onChange={(e) => setOne(s, k, Number(e.target.value))} aria-label={`Target for ${n}, percent`} /></span>
                  <span><b>{Math.round(a.get(k) ?? 0)}</b> / {t[k]}%</span></label>
              ))}
              {SECTION_NOTE[s] ? <p className="note">{SECTION_NOTE[s]}</p> : null}
            </section>
          );
        })}
      </div>
      <div className="pb-two">
        <section className="card" style={{ gap: 0 }}>
          <h2 style={{ paddingBottom: 8 }}>Rules</h2>
          {RULES.map((r) => {
            const c = checks[r.check], step = (d: number) => { const [lo, hi, by] = r.range!; setRules((x) => ({ ...x, [r.key!]: Math.max(lo, Math.min(hi, x[r.key!] + d * by)) })); };
            return (
              <div className="pb-ru" key={r.check}><span className={c.ok ? 'ok' : 'ko'} aria-label={c.ok ? 'Kept' : 'Not kept'}>{c.ok ? '✓' : '!'}</span>
                <span>{r.text}<br /><span className="note">{items.length ? said(r, c) : 'nothing planned'}</span></span>
                {r.key ? <span className="pb-stp"><button type="button" aria-label={`Less: ${r.text}`} onClick={() => step(-1)}>−</button><b>{rules[r.key]}</b><button type="button" aria-label={`More: ${r.text}`} onClick={() => step(1)}>+</button></span> : <span />}</div>
            );
          })}
          <p className="note" style={{ paddingTop: 10 }}>The finer rules, such as how long before a workout may return, are in <Link href="/settings">Settings</Link>.</p>
        </section>
        <section className="card">
          <h2>Is it working?</h2>
          <p className="note">The guide's test of a program: are most people getting better on benchmarks? Of the people who repeated one as prescribed in the last two years, how many did better the last time than the first.</p>
          {board.benchmarks.length ? board.benchmarks.map((b) => (
            <div className="pb-bm" key={b.id}><span>{b.name}</span><span className="pb-tk"><u style={{ width: `${(b.better / b.of) * 100}%` }} /></span><span>{b.better} of {b.of} better<br /><span className="note">{b.next ? `next: ${shortDay(b.next)}` : 'not planned'}</span></span></div>
          )) : <p>Nobody in this program has repeated a benchmark as prescribed yet. Open a benchmark day and choose "Do it again" to plan a re-test.</p>}
        </section>
      </div>
      <Worksheet days={days} items={items} onPick={onPick} />
      {change ? (
        <div className="pb-save" role="region" aria-label="Changes not saved">
          <span><b>Not saved yet.</b> Try them in a re-plan, or save them for later plans.{save.isError ? <b className="pb-fl"> {errText(save.error)}</b> : null}</span>
          <div className="row"><button className="b sm" type="button" disabled={to < today} onClick={() => setReplan(true)}>Preview a re-plan…</button><button className="b g sm" type="button" disabled={save.isPending} onClick={() => save.mutate()}>Save</button><button className="b g sm" type="button" onClick={reset}>Undo changes</button></div>
        </div>
      ) : null}
      {replan ? <Replan program={program} from={from} to={to} weeks={weeks} today={today} days={days} targets={board.policy.targets} change={change} act={act} onClose={() => setReplan(false)} /> : null}
    </>
  );
}

const GROUPS = [['G', 'Gymnastics movements'], ['W', 'Weightlifting movements'], ['M', 'Cardio movements']] as const;

/** The rows of the guide's Programming Analysis Worksheet (p. 64), one column per workout, plus the muscles. */
function Worksheet({ days, items, onPick }: { days: Day[]; items: BoardItem[]; onPick: (d: Day) => void }) {
  if (!days.length) return null;
  const first = days.map((d, i) => i > 0 && mondayOf(d.date) !== mondayOf(days[i - 1]!.date));
  const count = (d: Day, k: string) => d.tags.modalityPattern.filter((m) => m === k).length;
  const row = (name: string, of: (d: Day) => number, o: { flag?: boolean; tone?: (d: Day) => string; mark?: boolean } = {}) => {
    const v = days.map(of), total = v.reduce((a, b) => a + b, 0);
    return <tr key={name} className={o.flag && !total ? 'zero' : ''}><th scope="row">{name}</th><td className="tot">{total}</td>{v.map((n, i) => <td key={days[i]!.id} className={first[i] ? 'wkb' : ''}>{n ? <i className={o.tone?.(days[i]!)}>{o.mark ? '' : n}</i> : null}</td>)}</tr>;
  };
  const head = (name: string) => <tr key={`h-${name}`} className="sec"><th scope="colgroup">{name}</th><td />{days.map((d, i) => <td key={d.id} className={first[i] ? 'wkb' : ''} />)}</tr>;
  const rowsOf = (s: Section) => [head(SECTION_NAME[s]), ...BUCKETS[s].map(([k, n]) => row(n, (d) => (bucketsOf(s, d.tags).includes(k) ? 1 : 0)))];
  return (
    <section className="card">
      <h2>The guide's analysis worksheet, filled in from the plan</h2>
      <p className="note">The rows of page 64. Click a day to open it. Orange names are not planned at all in these weeks. Muscles: amber is high volume, red is heavy.</p>
      <div className="scroll">
        <table className="pb-ws" style={{ minWidth: 200 + items.length * 26 }}>
          <thead><tr className="hd"><th>Workout</th><th style={{ width: 44 }}>Total</th>{days.map((d, i) => <th key={d.id} className={first[i] ? 'wkb' : ''}><button type="button" title={`${niceDate(d.date)}: ${d.facts.short}`} aria-label={`${niceDate(d.date)}: ${d.facts.short}`} onClick={() => onPick(d)}>{shortDay(d.date).split(' ').map((x) => <span key={x}>{x}</span>)}</button></th>)}</tr></thead>
          <tbody>
            {head('Modality and load')}
            {row('Gymnastics', (d) => count(d, 'G'))}
            {(['light', 'medium', 'heavy'] as const).map((l) => row(`Weights, ${l}`, (d) => (d.tags.load === l && !d.tags.loadUnknown ? count(d, 'W') : 0)))}
            {row('Cardio', (d) => count(d, 'M'))}
            {rowsOf('timeDomain')}{rowsOf('volume')}{rowsOf('movementCount')}{rowsOf('priority')}
            {head('Muscles')}
            {AREAS.map(([a, n]) => row(n, (d) => (d.facts.stress.heavy[a] || d.facts.stress.volume[a] ? 1 : 0), { mark: true, tone: (d) => (d.facts.stress.heavy[a] ? 'x' : 'v') }))}
            {GROUPS.map(([g, n]) => [head(n), ...WORKSHEET.filter((r) => r.group === g).map((r) => row(r.name, (d) => d.facts.rows[r.id] ?? 0, { flag: true }))])}
          </tbody>
        </table>
      </div>
    </section>
  );
}
