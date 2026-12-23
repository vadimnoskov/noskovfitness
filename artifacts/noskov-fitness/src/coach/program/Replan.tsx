/** A re-plan before it is used: how the balance changes and which days do. Nothing is saved until "Use this plan". */
import { useMutation, useQuery } from '@tanstack/react-query';
import { previewPlan, usePreviewedPlan as savePlan } from '@workspace/api-client-react';
import { SECTIONS, sharesOf, targetFit, type BoardItem, type Targets, type WorkoutFacts, type WorkoutTags } from '@workspace/fitness-core';
import { shortDay } from '../format';
import { Drawer } from '../Shell';
import { BUCKETS, BoardChips, KEY, SECTION_NAME, TargetBar, asProgram, errText, itemOf, type Day, type useProgramRun } from './shared';

type Planned = { date: string; workoutId: string; tags: WorkoutTags; facts: WorkoutFacts };
/** Targets and rules changed on the Balance tab and not saved yet. */
export type Change = { targets?: Targets; rules?: Record<string, number> };

export function Replan({ program, from, to, weeks, today, days, targets, change, act, onClose }: {
  program: string; from: string; to: string; weeks: number; today: string; days: Day[]; targets: Targets; change?: Change; act: ReturnType<typeof useProgramRun>; onClose: () => void;
}) {
  const body = { from, to, today, ...change } as Parameters<typeof previewPlan>[0];
  const q = useQuery({ queryKey: [KEY, 'preview', program, JSON.stringify(body)], gcTime: 0, staleTime: Infinity, queryFn: () => previewPlan(body, asProgram(program)) as unknown as Promise<{ from: string; keep: string[]; days: Planned[] }> });
  const use = useMutation({
    mutationFn: () => savePlan(body, asProgram(program)),
    onSuccess: async (r) => { act.say({ text: 'New plan in place', ...((r as { undo?: boolean }).undo ? { undo: program } : {}) }); onClose(); await act.reload(); },
  });
  const goal = change?.targets ?? targets;
  const kept = q.data ? days.filter((d) => d.date < q.data.from || q.data.keep.includes(d.date)) : [];
  const now: BoardItem[] = days.map(itemOf), next: BoardItem[] = q.data ? [...kept.map(itemOf), ...q.data.days] : [];
  const on = (xs: { date: string; workoutId: string }[], date: string) => xs.filter((x) => x.date === date).map((x) => x.workoutId).sort().join();
  const changed = q.data ? [...new Set([...q.data.days.map((d) => d.date), ...days.filter((d) => !kept.includes(d)).map((d) => d.date)])].sort().filter((date) => on(q.data.days, date) !== on(days.filter((d) => !kept.includes(d)), date)) : [];
  return (
    <Drawer wide title={days.length ? `Re-plan ${weeks === 1 ? 'this week' : `${weeks} weeks`}` : 'Plan these weeks'} onClose={onClose}>
      {q.isError ? <div className="warnbox" role="alert">{errText(q.error)}</div> : !q.data ? <p className="sub">Planning…</p> : (
        <>
          <p>{days.length ? <>Fit to targets goes from <b>{targetFit(goal, now).total}%</b> to <b>{targetFit(goal, next).total}%</b>. </> : <>Fit to targets: <b>{targetFit(goal, next).total}%</b>. </>}
            {changed.length} day{changed.length === 1 ? '' : 's'} change{changed.length === 1 ? 's' : ''}; approved days and your own picks stay.</p>
          <div className="pb-two">
            {SECTIONS.map((s) => {
              const a = sharesOf(s, now), b = sharesOf(s, next), t = goal[s] as Record<string, number>;
              return (
                <section className="card" key={s}><h2>{SECTION_NAME[s]}</h2>
                  <div className="pb-cmp"><span /><span className="note">Now</span><span className="note">After</span>
                    {BUCKETS[s].map(([k, n]) => [<span key={k}>{n}</span>, ...[a, b].map((x, i) => <span key={`${k}${i}`} className={i ? 'after' : ''} title={`${Math.round(x.get(k) ?? 0)}%, target ${t[k]}%`}><TargetBar now={x.get(k) ?? 0} target={t[k]!} /></span>)])}
                  </div>
                </section>
              );
            })}
          </div>
          <h2>What changes</h2>
          {changed.length ? changed.map((date) => (
            <div className="pb-chg" key={date}>
              <b>{shortDay(date)}</b>
              <div className="note">{days.filter((d) => d.date === date && !kept.includes(d)).map((d) => d.facts.short).join(' · ') || 'Empty'}</div>
              <div>{q.data.days.filter((d) => d.date === date).map((d) => <div key={d.workoutId}><b>{d.facts.benchmark ? '★ ' : ''}{d.facts.short}</b> <span className="note">{d.facts.format}</span><br /><BoardChips tags={d.tags} facts={d.facts} /></div>)}{q.data.days.some((d) => d.date === date) ? null : 'Nothing fits this day'}</div>
            </div>
          )) : <p className="note">The planner would pick the same workouts again. Change a target or a rule on the Balance tab to get another plan.</p>}
          {use.isError ? <div className="warnbox" role="alert">{errText(use.error)}</div> : null}
          <div className="row pb-foot">
            <button className="b" type="button" disabled={use.isPending || (!changed.length && !change)} onClick={() => use.mutate()}>{use.isPending ? 'Saving…' : change ? 'Save the targets and use this plan' : 'Use this plan'}</button>
            <button className="b g" type="button" onClick={onClose}>Keep the current one</button>
          </div>
        </>
      )}
    </Drawer>
  );
}
