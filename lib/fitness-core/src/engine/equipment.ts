/**
 * Can this workout be done at this location by this many people?
 * Hard problems (missing equipment, load not achievable) exclude the workout; soft ones (shared stations) are warnings.
 */
import { FAMILY_BY_ID, factsOf, fits, type Implement } from '../movements/catalog';
import type { EquipmentProfile, MovementPrescription, Workout } from '../model/types';
import { nameOf } from '../movements/resolver';

/**
 * problems: can't be done here (excludes the workout). crowded: a station so short that staggering kills the intensity
 * (fewer than half the group can work at once; strongly avoided). warnings: workable with staggering or a weight swap.
 */
export interface EquipmentCheck { ok: boolean; problems: string[]; warnings: string[]; crowded: string[] }

const KG = 2.20462;
const FREE: Implement[] = ['bodyweight', 'none'];

/** Everything a movement needs: what is in the hands, plus or replaced by what its facts say (a rack, a bench, p-bars). */
function requirements(m: MovementPrescription, implement: Implement): { equipment: Implement; orBench?: true }[] {
  const extra = (factsOf(m.movement.family)?.needs ?? []).filter((n) => fits(n.when, m));
  return [...(FREE.includes(implement) || extra.some((n) => n.instead) ? [] : [{ equipment: implement }]), ...extra];
}

export const LOCATION_LIMITS: { key: import('../model/types').LocationLimit; label: string }[] = [
  { key: 'no-barbell-overhead', label: 'No barbell overhead (fixed rack or low ceiling): no barbell snatch, jerk, press, push press, thruster, overhead squat' },
  { key: 'strict-only', label: 'Strict only on the bar (no kipping): pull-ups, toes-to-bar strict; no bar muscle-ups' },
  { key: 'no-running', label: 'No running route' },
  { key: 'small-space', label: 'Small room: no carries, walking lunges, crawls, handstand walks or sled pushes over 25 m in one go' },
];

/** Heaviest barbell load buildable from the profile's bars and plates (plates must be loaded in pairs). */
export function maxBarbellLb(p: EquipmentProfile): number {
  const bar = p.items.find((i) => i.implement === 'barbell');
  if (!bar) return 0;
  const barLb = Math.max(...(bar.loads?.map((l) => (l.unit === 'kg' ? l.value * KG : l.value)) ?? [45]));
  const plates = p.items.find((i) => i.implement === 'plate');
  if (!plates) return barLb;
  if (!plates.loads) return Infinity; // full gym: plates not itemized
  return barLb + plates.loads.reduce((a, l) => a + Math.floor(l.qty / 2) * 2 * (l.unit === 'kg' ? l.value * KG : l.value), 0);
}

/** Fixed-weight implements: the available weights in lb (undefined = not itemized, e.g. a full gym). */
function weightsLb(p: EquipmentProfile, imp: Implement): number[] | undefined {
  const it = p.items.find((i) => i.implement === imp);
  if (!it || !it.loads) return undefined;
  return it.loads.filter((l) => l.qty > 0).map((l) => (l.unit === 'kg' ? l.value * KG : l.value));
}
const fmt = (lb: number) => `${Math.round(lb)} lb`;

/** Stations each person needs their own of; with fewer, the group staggers or alternates. */
const STATIONS: Implement[] = ['bar', 'rower', 'air-bike', 'bike-erg', 'ski-erg', 'rope', 'ghd', 'rack', 'bench', 'rings', 'sled', 'p-bars', 'barbell', 'box', 'parallettes'];

function heaviest(p: EquipmentProfile, imp: Implement): number {
  const it = p.items.find((i) => i.implement === imp);
  if (!it) return 0;
  if (!it.loads) return Infinity;
  return Math.max(...it.loads.map((l) => (l.unit === 'kg' ? l.value * KG : l.value)));
}

export function checkEquipment(w: Workout, profile: EquipmentProfile, groupSize: number): EquipmentCheck {
  const problems: string[] = [], warnings: string[] = [], crowded: string[] = [];
  const have = (imp: Implement) => profile.items.find((i) => i.implement === imp && i.quantity > 0);
  for (const m of w.movements) {
    const f = FAMILY_BY_ID[m.movement.family];
    if (!f) continue;
    const imp = m.movement.implement ?? f.implements[0]!;
    const limits = profile.limits ?? [];
    const needs = requirements(m, imp).map((n) => {
      if (!n.orBench || have(n.equipment) || !have('bench')) return n.equipment;
      // Step-ups can go onto a bench where there is no box (box jumps can't).
      const h = m.heightIn?.male ?? m.heightIn?.female;
      if (h && h !== 18) warnings.push(`${nameOf(m.movement)}: onto the bench (about 18 in) instead of ${h} in`);
      return 'bench';
    });
    // Running needs a route: a location lists it as "Running route" (none) unless it has none.
    if (f.id === 'run' && (limits.includes('no-running') || !profile.items.some((i) => i.implement === 'none'))) problems.push(`${nameOf(m.movement)}: no running route at ${profile.name}`);
    if (imp === 'barbell' && limits.includes('no-barbell-overhead') && f.facts?.overhead && !(f.id === 'press' && m.movement.variant === 'seated'))
      problems.push(`${nameOf(m.movement)}: the barbell can't go overhead at ${profile.name}`);
    // A small room: travelling movements only in short pieces (machines and runs have their own rules).
    if (limits.includes('small-space') && m.distanceM && m.distanceM > 25 && FAMILY_BY_ID[f.id]?.modality !== 'M')
      problems.push(`${nameOf(m.movement)} ${m.distanceM} m: too far for the room at ${profile.name}`);
    if (limits.includes('strict-only')) {
      if (f.id === 'muscle-up' && imp === 'bar') problems.push(`${nameOf(m.movement)}: no kipping at ${profile.name}`);
      else if (f.facts?.kipped && m.movement.style !== 'strict') warnings.push(`${nameOf(m.movement)}: strict at ${profile.name} (no kipping)`);
    }
    for (const n of needs) {
      const item = have(n);
      if (!item) { problems.push(`${nameOf(m.movement)}: no ${n} at ${profile.name}`); continue; }
      if (STATIONS.includes(n) && item.quantity < groupSize) {
        if (item.quantity * 2 < groupSize) crowded.push(`${item.quantity} ${n} for ${groupSize} people: staggering would drop the intensity`);
        else warnings.push(`${item.quantity} ${n} for ${groupSize} people (stagger or alternate)`);
      }
    }
    const lb = m.load?.male ?? m.load?.female;
    if (lb && !m.load?.percentOf) {
      const need = m.load!.unit === 'kg' ? lb * KG : lb;
      const max = imp === 'barbell' ? maxBarbellLb(profile) : imp === 'dumbbell' || imp === 'kettlebell' || imp === 'medball' ? heaviest(profile, imp) : Infinity;
      // The dumbbell track's Rx is "50/35 or the heaviest pair here": a lighter heaviest pair is fine, with a note.
      if (m.load?.upTo && need > max + 0.5 && max > 0 && Number.isFinite(max)) warnings.push(`${nameOf(m.movement)}: heaviest here ${fmt(max)} (Rx ${fmt(need)})`);
      else if (need > max + 0.5) problems.push(`${nameOf(m.movement)} ${Math.round(need)} lb > heaviest available ${Math.round(max)} lb`);
      else if (m.load?.upTo) { /* any pair up to the Rx will do */ }
      else if (imp === 'dumbbell' || imp === 'kettlebell' || imp === 'medball') {
        // Only weights that exist here: within a step of the prescription the person's version snaps to it; further off, it's not this workout.
        const have = weightsLb(profile, imp);
        if (have?.length && !have.some((x) => Math.abs(x - need) < 0.5)) {
          const near = [...have].sort((a, b) => Math.abs(a - need) - Math.abs(b - need)).slice(0, 2).sort((a, b) => a - b);
          const tol = Math.max(imp === 'medball' ? 4 : 5.5, need * 0.12);
          if (Math.abs(near[0]! - need) > tol && Math.abs(near.at(-1)! - need) > tol) problems.push(`${nameOf(m.movement)} ${fmt(need)}: no ${imp} near that weight at ${profile.name}`);
          else warnings.push(`${nameOf(m.movement)} ${fmt(need)} → ${near.map(fmt).join(' or ')} (no ${fmt(need)} ${imp}s at ${profile.name})`);
        }
      }
    }
  }
  return { ok: problems.length === 0, problems: [...new Set(problems)], warnings: [...new Set(warnings)], crowded: [...new Set(crowded)] };
}
