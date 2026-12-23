/** Workouts for a day, each one readable in full, with what is different and which rule speaks against it. */
import { useDeferredValue, useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getPlannerOptions } from '@workspace/api-client-react';
import { WORKSHEET, type Workout, type WorkoutFacts, type WorkoutTags } from '@workspace/fitness-core';
import { WorkoutBody } from '../Program';
import { BUCKETS, BoardChips, KEY, LOAD, REPS, Seg, asProgram, errText, lengthOf, schemeName, type Day } from './shared';

export type Option = { id: string; workout: Workout; tags: WorkoutTags; facts: WorkoutFacts; conflict: string | null; reviewed: boolean; home: { workout: Workout; changes: string[] } | null };

function differences(o: Option, day: Day | undefined, days: Day[]): string[] {
  const out: string[] = [];
  if (day) {
    const a = lengthOf(o.tags, o.facts), b = lengthOf(day.tags, day.facts);
    out.push(a === b ? 'Same length' : `${a}, was ${b}`);
    if (o.tags.volume !== day.tags.volume) out.push(`${REPS[o.tags.volume]}, was ${REPS[day.tags.volume]}`);
    if (o.tags.load !== day.tags.load && o.tags.timeDomain !== 'heavy') out.push(`${LOAD[o.tags.load]}${o.tags.load === 'bodyweight' ? '' : ' load'}, was ${LOAD[day.tags.load]}`);
    if (o.tags.movementCount !== day.tags.movementCount) out.push(schemeName(o.tags.movementCount));
  }
  if (days.length) {
    const fresh = WORKSHEET.filter((r) => o.facts.rows[r.id] && !days.some((d) => d.facts.rows[r.id])).map((r) => r.name);
    if (fresh.length) out.push(`Brings in ${fresh.slice(0, 2).join(' and ')}`);
  }
  return out;
}

export function Finder({ program, date, day, days, busy, label, onUse }: { program: string; date: string; day?: Day; days: Day[]; busy: boolean; label: string; onUse: (o: Option) => void }) {
  const [f, setF] = useState({ q: '', time: '', scheme: '', load: '', modality: '' });
  const [like, setLike] = useState<'same' | 'different'>('same');
  const text = useDeferredValue(f.q.trim().length >= 2 ? f.q.trim() : '');
  const params = { date, ...(day ? { dayId: day.id, like } : {}), ...(text ? { q: text } : {}), ...Object.fromEntries((['time', 'scheme', 'load', 'modality'] as const).filter((k) => f[k]).map((k) => [k, f[k]])) };
  const q = useInfiniteQuery({
    queryKey: [KEY, 'options', program, day?.workoutId, params], initialPageParam: 0, placeholderData: keepPreviousData,
    queryFn: ({ pageParam, signal }) => getPlannerOptions({ ...params, offset: pageParam }, { ...asProgram(program), signal }) as unknown as Promise<{ total: number; options: Option[] }>,
    getNextPageParam: (last, all) => { const n = all.reduce((a, p) => a + p.options.length, 0); return n < last.total ? n : undefined; },
  });
  const list = q.data?.pages.flatMap((p) => p.options) ?? [], total = q.data?.pages[0]?.total ?? 0;
  const select = (k: 'time' | 'scheme' | 'load' | 'modality', any: string, options: [string, string][]) => (
    <select className="in" aria-label={any} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}><option value="">{any}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
  );
  return (
    <>
      <input className="in" type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search the library: Fran, rope climb, row…" aria-label="Search the library" />
      <div className="row pb-filters">
        {select('time', 'Any length', BUCKETS.timeDomain)}{select('scheme', 'Any scheme', BUCKETS.movementCount)}{select('load', 'Any load', BUCKETS.load)}
        {select('modality', 'Any modality', [['G', 'Has gymnastics'], ['W', 'Has weights'], ['M', 'Cardio only']])}
      </div>
      <div className="row sp">
        <span className="note" role="status">{q.data ? `${total.toLocaleString()} ${text ? 'found' : 'to choose from'}. Best for this day and your targets first.` : ''}</span>
        {day && !text ? <Seg<'same' | 'different'> label="Compared with this one" options={[['same', 'Similar'], ['different', 'Something different']]} value={like} onPick={setLike} /> : null}
      </div>
      {q.isError ? <div className="warnbox" role="alert">{errText(q.error)}</div> : !q.data ? <p className="sub">Looking…</p> : null}
      <div className="pb-opts" aria-busy={q.isPlaceholderData}>
        {list.map((o) => (
          <article className="pb-opt" key={o.id}>
            <div>
              <h2>{o.facts.benchmark ? '★ ' : ''}{o.facts.short}</h2>
              <BoardChips tags={o.tags} facts={o.facts} />
              <WorkoutBody w={o.workout} />
              {o.home ? <div className="pb-hm still"><b>At home:</b><WorkoutBody w={o.home.workout} /></div> : null}
              <span className="pb-df">{differences(o, day, days).map((x) => <span key={x}>{x}</span>)}{o.reviewed ? null : <span className="n">Not reviewed</span>}{o.conflict ? <span className="n">! {o.conflict}</span> : null}</span>
            </div>
            <button className="b sm" type="button" disabled={busy} onClick={() => onUse(o)} aria-label={`${label}: ${o.facts.short}`}>{label}</button>
          </article>
        ))}
        {q.data && !list.length ? <p className="note">Nothing found. Try fewer words or another filter.</p> : null}
      </div>
      {q.hasNextPage ? <div><button className="b g sm" type="button" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>Show more</button></div> : null}
    </>
  );
}
