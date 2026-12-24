/** Shared by the tabs of the Program screen (decision 0053): its data, its actions, and the chips and bars of a workout. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fitnessAction, getFitnessPage, getPlannerBoard, undoPlannerChange, useGetPeople, getGetPeopleQueryKey } from '@workspace/api-client-react';
import {
  SECTIONS, schemeOf, sharesOf, targetFit, weekCheck, mondayOf,
  type BoardItem, type MuscleArea, type ProgrammingPolicy, type Section, type Targets, type WorkoutFacts, type WorkoutTags,
} from '@workspace/fitness-core';
import type { PlannedDay as BasePlannedDay } from '@/lib/data';
import type { DayWarmUp } from '@/components/WarmUp';

export type Day = BasePlannedDay & {
  facts: WorkoutFacts; again: string | null; held?: boolean; writtenText?: string | null; warmUp: DayWarmUp;
  origin: BasePlannedDay['origin'] & { mine?: boolean };
  repeat?: { everyDays: number; until: string | null; times: number | null; from: string | null } | null;
  review?: { status: 'todo' | 'reviewed' | 'hidden' | 'deleted'; draft: boolean } | null;
};
export type ProgramData = { days: Day[]; profiles: { id: string; name: string }[]; group: { training_days: number[]; track?: string } };
export type Prog = { id: string; name: string; track: string };
export type Action = Parameters<typeof fitnessAction>[0];
export type Bench = { id: string; name: string; better: number; of: number; next: string | null };
export type Board = { policy: ProgrammingPolicy; presets: { guide: Targets; published: Targets }; benchmarks: Bench[]; toCheck: number };
export const KEY = 'cxprog';
export const errText = (e: unknown) => (e as { data?: { error?: string } } | null)?.data?.error ?? 'That change could not be saved.';
export const asProgram = (id: string) => ({ headers: { 'x-program': id } });

export function usePrograms() {
  const people = useGetPeople({ query: { queryKey: getGetPeopleQueryKey() } });
  const all = ((people.data as { programs?: Prog[] } | undefined)?.programs ?? []);
  const home = all.find((p) => p.track === 'minimal');
  const family = all.find((p) => p.id === 'family') ?? all.find((p) => p.track !== 'minimal');
  return { all, family, home, loading: people.isLoading };
}

/** The program screen for one program, sent with its own X-Program header so two can load at once. */
export function useWeeks(program: string | undefined, from: string, to: string) {
  return useQuery({
    queryKey: [KEY, program, from, to], enabled: !!program, placeholderData: (old: ProgramData | undefined) => old,
    queryFn: () => getFitnessPage({ screen: 'program', from, to }, asProgram(program!)) as Promise<ProgramData>,
  });
}
export function useBoard(program: string | undefined) {
  return useQuery({ queryKey: [KEY, 'board', program], enabled: !!program, queryFn: () => getPlannerBoard(asProgram(program!)) as unknown as Promise<Board> });
}

export type Toast = { text: string; undo?: string } | null;
export type Run = (program: string, action: Action, data: Record<string, string>, said: string, after?: () => void) => void;

/** Runs coach actions one at a time, reloads the program, and offers to undo the last one. */
export function useProgramRun() {
  const qc = useQueryClient();
  const [toast, setToast] = useState<Toast>(null);
  const timer = useRef<number | undefined>(undefined);
  const say = useCallback((t: Toast) => { window.clearTimeout(timer.current); setToast(t); if (t) timer.current = window.setTimeout(() => setToast(null), 10000); }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const reload = useCallback(() => qc.invalidateQueries({ queryKey: [KEY] }), [qc]);
  const m = useMutation({
    mutationFn: (v: { program: string; action: Action; data: Record<string, string>; said: string }) => fitnessAction(v.action, v.data, asProgram(v.program)),
    onSuccess: async (r, v) => { say({ text: v.said, ...((r as { undo?: boolean }).undo ? { undo: v.program } : {}) }); await reload(); },
  });
  const back = useMutation({
    mutationFn: (program: string) => undoPlannerChange(asProgram(program)),
    onSuccess: async () => { say({ text: 'Undone' }); await reload(); }, onError: (e) => say({ text: errText(e) }),
  });
  const run: Run = (program, action, data, said, after) => m.mutate({ program, action, data, said }, { onSuccess: after });
  return { run, pending: m.isPending || back.isPending, error: m.isError ? errText(m.error) : null, clearError: m.reset, toast, say, undo: (p: string) => back.mutate(p), reload };
}

export const live = (days: Day[] | undefined) => (days ?? []).filter((d) => d.status !== 'skipped');
export const itemOf = (d: { date: string; tags: WorkoutTags; facts: WorkoutFacts }): BoardItem => ({ date: d.date, tags: d.tags, facts: d.facts });
/** Chosen or moved by the coach: a re-plan leaves it alone. */
export const isMine = (d: Day) => !!d.held || !!d.origin.mine || d.origin.by === 'coach';

// ---------- words ----------

export const SECTION_NAME: Record<Section, string> = { timeDomain: 'Time', volume: 'Total reps', movementCount: 'Scheme', load: 'Load', priority: 'Priority', modality: 'Modality' };
export const SECTION_NOTE: Partial<Record<Section, string>> = {
  volume: 'Low is under 50 reps, medium 50 to 200, high over 200. For running and rowing: 800 m and 3,200 m.',
  priority: 'Heavy days are not counted, as in the guide.', modality: 'Share of movements; each one counts every time it appears.',
};
export const BUCKETS: Record<Section, [string, string][]> = {
  timeDomain: [['heavy', 'Heavy day'], ['short', 'Under 5'], ['medium', '5–10 min'], ['long', '11–20 min'], ['endurance', 'Over 20']],
  volume: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']],
  movementCount: [['1', 'Single'], ['2', 'Couplet'], ['3', 'Triplet'], ['4+', '4 or more']],
  load: [['bodyweight', 'No load'], ['light', 'Light'], ['medium', 'Medium'], ['heavy', 'Heavy']],
  priority: [['task', 'Task'], ['time', 'Time']],
  modality: [['G', 'Gymnastics'], ['W', 'Weights'], ['M', 'Cardio']],
};
export const REPS = { low: 'low reps', medium: 'med reps', high: 'high reps' } as const;
export const LOAD = { bodyweight: 'no load', light: 'light', medium: 'medium', heavy: 'heavy' } as const;
export const schemeName = (n: number) => ({ '1': 'Single', '2': 'Couplet', '3': 'Triplet', '4+': `${n} movements` })[schemeOf(n)];
export const lengthOf = (t: WorkoutTags, f: WorkoutFacts) => (t.timeDomain === 'heavy' ? 'heavy day' : f.minutes ? `${f.minutes} min` : BUCKETS.timeDomain.find(([k]) => k === t.timeDomain)![1]);
const KIND = { G: 'Gymnastics', W: 'Weights', M: 'Cardio' } as const;

/** What the workout is at a glance: a letter per movement, length, total reps, load, priority. */
export function BoardChips({ tags: t, facts: f }: { tags: WorkoutTags; facts: WorkoutFacts }) {
  const heavy = t.timeDomain === 'heavy';
  return (
    <span className="pb-ch">
      {t.modalityPattern.slice(0, 6).map((m, i) => <i key={i} className={m} title={KIND[m]}>{m}</i>)}
      <i className="t">{lengthOf(t, f)}</i>
      <i className={`v-${t.volume}`} title="Total reps">{REPS[t.volume]}</i>
      {heavy ? null : <i className={`l-${t.loadUnknown ? 'bodyweight' : t.load}`} title="Load">{t.loadUnknown ? 'load ?' : LOAD[t.load]}</i>}
      {heavy ? null : <i className={t.priority} title={t.priority === 'task' ? 'Task priority: for time' : 'Time priority: AMRAP or every minute'}>{t.priority}</i>}
    </span>
  );
}

export const AREAS: [MuscleArea, string][] = [['legs', 'Legs'], ['hips', 'Hips and back'], ['push', 'Pressing'], ['pull', 'Pulling'], ['midline', 'Midline']];
/** Five small bars: amber = a lot of volume, red = heavy. */
export function Muscles({ f }: { f: WorkoutFacts }) {
  const say = AREAS.filter(([a]) => f.stress.heavy[a] || f.stress.volume[a]).map(([a, n]) => `${n}: ${f.stress.heavy[a] ? 'heavy' : 'high volume'}`).join(', ') || 'No muscle group with high volume or heavy work';
  return <span className="pb-mus" title={say} role="img" aria-label={say}>{AREAS.map(([a]) => <i key={a} className={f.stress.heavy[a] ? 'x' : f.stress.volume[a] ? 'v' : ''} />)}</span>;
}

// ---------- how it compares with the targets ----------

export function verdict(section: Section, items: BoardItem[], targets: Targets): { text: string; bad: boolean } {
  if (!items.length) return { text: 'Nothing planned', bad: false };
  const actual = sharesOf(section, items), t = targets[section] as Record<string, number>;
  const [k, name] = [...BUCKETS[section]].sort((a, b) => Math.abs((actual.get(b[0]) ?? 0) - t[b[0]]!) - Math.abs((actual.get(a[0]) ?? 0) - t[a[0]]!))[0]!;
  const off = (actual.get(k) ?? 0) - t[k]!;
  return Math.abs(off) < 8 ? { text: 'On target', bad: false } : { text: `${off > 0 ? 'Too much' : 'Too little'}: ${name.toLowerCase()}`, bad: true };
}

/** The six sections of the guide's worksheet as small bars: what is planned against the target line. */
export function FitStrip({ items, targets, onOpen }: { items: BoardItem[]; targets: Targets; onOpen: () => void }) {
  const fit = targetFit(targets, items);
  return (
    <div className="pb-strip">
      <div><b>Fit to targets</b><span className="pb-fit">{items.length ? `${fit.total}%` : '–'}</span><span className="note">{items.length} workout{items.length === 1 ? '' : 's'}</span></div>
      {SECTIONS.map((s) => {
        const a = sharesOf(s, items), t = targets[s] as Record<string, number>, v = verdict(s, items, targets);
        const max = Math.max(50, ...BUCKETS[s].map(([k]) => Math.max(a.get(k) ?? 0, t[k]!)));
        return (
          <button key={s} type="button" onClick={onOpen} aria-label={`${SECTION_NAME[s]}: ${v.text}. ${BUCKETS[s].map(([k, n]) => `${n} ${Math.round(a.get(k) ?? 0)}%, target ${t[k]}%`).join('; ')}`}>
            <b>{SECTION_NAME[s]}</b>
            <span className="pb-cols">{BUCKETS[s].map(([k, n]) => (
              <i key={k} title={`${n}: ${Math.round(a.get(k) ?? 0)}% planned, target ${t[k]}%`}><u style={{ height: `${((a.get(k) ?? 0) / max) * 100}%` }} /><s style={{ bottom: `${(t[k]! / max) * 100}%` }} /></i>
            ))}</span>
            <span className={`pb-say${v.bad ? ' bad' : ''}`}>{v.text}</span>
          </button>
        );
      })}
    </div>
  );
}

/** One target row: teal = what is planned, orange line = the target. */
export function TargetBar({ now, target }: { now: number; target: number }) {
  return <span className="pb-tk"><u style={{ width: `${Math.min(100, now / 0.8)}%` }} /><s style={{ left: `${Math.min(100, target / 0.8)}%` }} /></span>;
}

export const weekOf = (items: BoardItem[], monday: string) => weekCheck(items, mondayOf(monday));

// Used without <Seg<Type>>: Replit's preview rewrites JSX and can't read a type argument on a tag.
export function Seg<T extends string | number>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return <div className="pb-seg" role="group" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" aria-pressed={k === value} onClick={() => onPick(k)}>{l}</button>)}</div>;
}
