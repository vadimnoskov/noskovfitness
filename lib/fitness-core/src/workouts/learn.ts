/**
 * Learning from every result (Phase 7): each person's weights follow what they actually used.
 *
 * For each loaded movement in their recent conditioning results (not heavy days or max lifts, where the weight is the
 * point), the weight they used is compared with the standard Rx for their sex. The median of those ratios, per movement
 * and per implement (barbell, dumbbell, kettlebell, medicine ball), becomes their learned load factor once there are
 * enough results. Each new result moves it. The coach's own setting always wins (the load profile), and a coach's
 * weights for a day win over both.
 *
 * Sources: L1 Scaling ("modify loads … first"; newer athletes often lift under 50% of the prescribed load); the coach,
 * 2026-11-28 (Individual Rx; learning from every result).
 */
import type { LoadKind, Workout } from '../model/types';
import { loadKind, standardRx } from './personalize';
import { nameOf } from '../movements/resolver';

export const LEARN_RULES = { windowDays: 183, minResults: 3, min: 0.4, max: 1.2, step: 0.05 };

export interface LearnResult { date: string; performed: Workout; standard?: Workout; timeDomain?: string }
export interface LearnedFactor { factor: number; n: number; from: string; to: string; name: string }
export interface LearnedLoads { byFamily: Record<string, LearnedFactor>; byKind: Partial<Record<LoadKind, LearnedFactor>> }

const KG = 2.20462;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
const round = (x: number) => Math.round(Math.round(x / LEARN_RULES.step) * LEARN_RULES.step * 100) / 100;

/**
 * Learned load factors from results in the last ~6 months to `asOf`. `standard` is the library workout as written (the
 * result's own copy holds the weights used); without it the result's copy is taken as the standard.
 */
export function learnLoads(results: LearnResult[], sex: 'male' | 'female', asOf: string, rules = LEARN_RULES): LearnedLoads {
  const from = new Date(Date.parse(`${asOf}T00:00:00Z`) - rules.windowDays * 86400000).toISOString().slice(0, 10);
  const fam = new Map<string, { ratios: number[]; dates: string[]; name: string }>();
  const kind = new Map<LoadKind, { ratios: number[]; dates: string[] }>();
  for (const r of results) {
    if (r.date < from || r.date > asOf || r.timeDomain === 'heavy') continue;
    const s = r.performed.structure.kind;
    if (s === 'sets' || s === 'max') continue;
    const std = r.standard ?? r.performed;
    const seenFam = new Set<string>(), seenKind = new Set<LoadKind>();
    r.performed.movements.forEach((m, i) => {
      const k = loadKind(m);
      if (k === 'other') return;
      const sm = std.movements[i];
      if (!sm || sm.movement.family !== m.movement.family) return;
      const rx = standardRx(sm, sex);
      const used = sex === 'female' ? m.load?.female : m.load?.male;
      if (!rx || used === undefined || !(used > 0)) return;
      const usedLb = (m.load?.unit ?? rx.unit) === 'kg' ? used * KG : used;
      const rxLb = rx.unit === 'kg' ? rx.value * KG : rx.value;
      const ratio = usedLb / rxLb;
      if (!(ratio >= 0.2 && ratio <= 1.5)) return; // a typo, or a different implement
      // One ratio per movement and per implement for each result (a movement written twice counts once).
      const f = m.movement.family;
      if (!seenFam.has(f)) {
        seenFam.add(f);
        const e = fam.get(f) ?? { ratios: [], dates: [], name: nameOf(m.movement) };
        e.ratios.push(ratio); e.dates.push(r.date); fam.set(f, e);
      }
      if (!seenKind.has(k)) {
        seenKind.add(k);
        const e = kind.get(k) ?? { ratios: [], dates: [] };
        e.ratios.push(ratio); e.dates.push(r.date); kind.set(k, e);
      }
    });
  }
  const factorOf = (e: { ratios: number[]; dates: string[] }, name: string): LearnedFactor | undefined => {
    if (e.ratios.length < rules.minResults) return undefined;
    const d = [...e.dates].sort();
    return { factor: Math.min(rules.max, Math.max(rules.min, round(median(e.ratios)))), n: e.ratios.length, from: d[0]!, to: d.at(-1)!, name };
  };
  const byFamily: LearnedLoads['byFamily'] = {};
  for (const [f, e] of fam) { const x = factorOf(e, e.name); if (x) byFamily[f] = x; }
  const byKind: LearnedLoads['byKind'] = {};
  const KIND_NAMES: Record<string, string> = { barbell: 'Barbell', dumbbell: 'Dumbbell', kettlebell: 'Kettlebell', medball: 'Medicine ball' };
  for (const [k, e] of kind) { const x = factorOf(e, KIND_NAMES[k] ?? k); if (x) byKind[k] = x; }
  return { byFamily, byKind };
}

/** The factor for one movement: the coach's setting, else what the person used on this movement, else on this implement. */
export function loadFactorFor(family: string, kind: LoadKind, coach: Partial<Record<LoadKind, number>> | null | undefined, learned?: LearnedLoads | null): { factor: number; source: 'coach' | 'learned' | 'standard'; basis?: LearnedFactor } {
  const c = coach?.[kind];
  if (c !== undefined) return { factor: c, source: 'coach' };
  const l = learned?.byFamily[family] ?? learned?.byKind[kind];
  if (l) return { factor: l.factor, source: 'learned', basis: l };
  return { factor: 1, source: 'standard' };
}
