import { FAMILY_BY_ID, familyMatchers, matcherOf, spelledIn, type Family, type Implement, type Count, type Start, type Receive, type Style, type Position } from './catalog';

/** A canonical movement: one family plus the attributes that change what the movement is. */
export interface MovementRef {
  family: string;
  implement?: Implement;
  count?: Count;
  start?: Start;
  receive?: Receive;
  style?: Style;
  position?: Position;
  variant?: string;
}

/** How it was prescribed: never part of identity. */
export interface PrescriptionParams {
  unbroken?: boolean;
  weighted?: boolean;
  tempo?: boolean;
  /** A slow set (minimal track's heavy day): about 4 s down, 2 s pause, up fast; see SLOW_TEXT. */
  slow?: boolean;
  pause?: boolean;
  deficit?: boolean;
  synchronized?: boolean;
  unit?: 'calories' | 'meters';
}

export interface Resolution {
  input: string;
  ref?: MovementRef;
  key?: string;
  name?: string;
  params: PrescriptionParams;
  /** Set when the phrase seems to name several movements (a complex) or nothing in the catalog. */
  review?: 'complex' | 'unknown' | 'ignored' | 'workout';
}

const IMPLEMENT_RX: [Implement, RegExp][] = [
  ['dumbbell', /\b(dumbbells?|dumbells?|db)\b/],
  ['kettlebell', /\b(kettlebells?|kb)\b/],
  ['medball', /\b(medicine ball|med ?ball|medball)\b/],
  ['sandbag', /\bsandbag\b/],
  ['plate', /\b(bumper )?plates?\b/],
  ['parallettes', /\bparall?ett?es?\b/],
  ['rings', /\brings?\b/],
  ['ghd', /\bghd\b/],
  ['air-bike', /\b(assault|echo|air|airdyne)\b/],
  ['bike-erg', /\bbike ?erg\b/],
  ['bar', /\bbar (muscle|dip)/],
  ['box', /\b(bench|box) (dips?|push)/],
  ['barbell', /\bbarbell\b/],
];
const COUNT_RX: [Count, RegExp][] = [
  ['alternating', /\balternating\b/],
  ['single', /\b(single[- ]arm|one[- ]arm|1 arm|single (dumbbell|kettlebell|db|kb)|[lr] one arm)\b/],
  ['double', /\b(double (dumbbell|kettlebell|db|kb)|dual (dumbbell|kettlebell)|two arm)\b/],
];
const START_RX: [Start, RegExp][] = [['high-hang', /\bhigh[- ]hang\b/], ['hang', /\bhang\b(?! from)/], ['block', /\bblock\b/]];
const RECEIVE_RX: [Receive, RegExp][] = [['power', /\bpower\b/], ['squat', /\b(squat (clean|snatch)|full (clean|snatch))/], ['split', /\bsplit (clean|snatch)/]];
const STYLE_RX: [Style, RegExp][] = [
  ['strict', /\bstrict\b/], ['butterfly', /\bbutterfly\b/], ['kipping', /\bkipping\b/],
  ['jumping', /\bjumping\b/], ['banded', /\bband(ed)?\b/], ['legless', /\blegless\b/],
];
const POSITION_RX: [Position, RegExp][] = [
  ['front-rack', /\bfront[- ]rack\b/], ['back-rack', /\bback[- ]rack\b/], ['goblet', /\bgoblet\b/], ['suitcase', /\bsuitcase\b/],
  ['farmers', /\bfarmer'?s?\b/], ['bear-hug', /\bbear hug\b/], ['overhead', /\boverhead\b/],
];

const PARAM_RX: [keyof PrescriptionParams, RegExp][] = [
  ['unbroken', /\bunbroken\b/], ['weighted', /\bweighted\b/], ['tempo', /\btempo\b/], ['pause', /\bpause\b/],
  ['deficit', /\bdeficit\b/], ['synchronized', /\bsynchronized\b/],
];

export function normalize(raw: string): string {
  let s = raw.toLowerCase().split('|')[0] ?? '';
  s = s.replace(/[+:]/g, ' ').replace(/\(([^)]*)\)s\b/g, '($1)');
  s = s.replace(/^[\d.,/\-\s]+(x\s*)?/, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

function firstMatch<T>(table: [T, RegExp][], s: string): T | undefined {
  for (const [v, rx] of table) if (rx.test(s)) return v;
  return undefined;
}

function matchesFamily(s: string): Family[] {
  return familyMatchers().filter((m) => m.match.some((rx) => rx.test(s))).map((m) => m.family);
}

/** Retired or non-movement phrases (decided by the coach, Nov 23 2026): never become movements. */
const IGNORED: RegExp[] = [/^nft$/, /virtual shovel/, /obstacle course/, /^death by$/, /^ascending( reps)?$/, /^unbroken$/, /^with$/, /warm-?up$/, /^curtis ps$/];
/** Names of workouts that appear inside descriptions; they belong in the workout library, not the movement catalog. */
const WORKOUT_NAMES: RegExp[] = [/bear complex/];

const SINGLE_WORD_OVERRIDES: Record<string, MovementRef> = {
  'muscle-up': { family: 'muscle-up' },
};

export function resolve(raw: string): Resolution {
  const s = normalize(raw);
  const params: PrescriptionParams = {};
  for (const [k, rx] of PARAM_RX) if (rx.test(s)) (params[k] as boolean) = true;
  if (/\bcal(orie)?s?\b|calories/.test(s)) params.unit = 'calories';
  else if (/\bmeters?\b/.test(s)) params.unit = 'meters';

  if (IGNORED.some((rx) => rx.test(s))) return { input: raw, params, review: 'ignored' };
  if (WORKOUT_NAMES.some((rx) => rx.test(s))) return { input: raw, params, review: 'workout' };
  const own = spelledIn(s);
  const fams = own ? [own.family, ...matchesFamily(own.rest).filter((f) => f !== own.family)] : matchesFamily(s);
  const fam = fams[0];
  if (!fam) return { input: raw, params, review: 'unknown' };

  const ref: MovementRef = { ...(SINGLE_WORD_OVERRIDES[fam.id] ?? { family: fam.id }) };
  const imp = firstMatch(IMPLEMENT_RX, s);
  if (imp && fam.implements.includes(imp) && imp !== fam.implements[0]) ref.implement = imp;
  const cnt = firstMatch(COUNT_RX, s);
  if (cnt && fam.count?.includes(cnt) && cnt !== usualCount(ref)) ref.count = cnt;
  const st = firstMatch(START_RX, s);
  if (st && fam.start?.includes(st)) ref.start = st;
  const rc = firstMatch(RECEIVE_RX, s);
  if (rc && fam.receive?.includes(rc)) ref.receive = rc;
  const sty = firstMatch(STYLE_RX, s);
  if (sty && fam.style?.includes(sty) && sty !== fam.style[0]) ref.style = sty; // first listed style is the family default (e.g. kipping pull-up)
  const pos = firstMatch(POSITION_RX, s);
  if (pos && fam.position?.includes(pos)) ref.position = pos;
  if (fam.id === 'carry' && !ref.position) ref.position = 'farmers';
  const v = firstMatch(matcherOf(fam.id)?.variants ?? [], s);
  if (v && (fam.variants?.includes(v) ?? false)) ref.variant = v;
  if (fam.id === 'jump-rope' && !ref.variant) ref.variant = 'single-under';
  // Bodyweight-only family matched alongside a loaded movement (e.g. "kettlebell clean lunges") = complex.
  const others = fams.slice(1).filter((f) => !fam.contains?.includes(f.id));
  const review = others.length > 0 ? 'complex' : undefined;
  return { input: raw, ref, key: keyOf(ref), name: nameOf(ref), params, ...(review ? { review } : {}) };
}


/**
 * How many weights are meant when a movement doesn't say. A pair for dumbbells (coach, 2026-12-22: DB, Dumbbell and Double
 * Dumbbell Power Clean are one movement), one where the movement is done with one (snatch, Turkish get-up). Undefined:
 * not a matter of one or two (a barbell, a swing with one dumbbell in both hands), or left open (kettlebells).
 */
export function usualCount(r: MovementRef): Count | undefined {
  const f = FAMILY_BY_ID[r.family], imp = r.implement ?? f?.implements[0];
  if (!f || !imp) return undefined;
  if (f.defaultCount?.[imp]) return f.defaultCount[imp];
  if (imp !== 'dumbbell') return undefined;
  return f.facts?.dumbbells === 'one' ? 'single' : f.facts?.dumbbells === 'one-in-both-hands' ? undefined : 'double';
}

/** The movement without a count that says nothing new, so one movement has one name and one key. */
export function canonical(r: MovementRef): MovementRef {
  if (!r.count || r.count !== usualCount(r)) return r;
  const { count: _, ...rest } = r;
  return rest;
}

export function keyOf(ref: MovementRef): string {
  const r = canonical(ref);
  const parts = [r.family];
  for (const k of ['implement', 'count', 'start', 'receive', 'style', 'position', 'variant'] as const) if (r[k]) parts.push(`${k}=${r[k]}`);
  return parts.join('|');
}

/** The movement a key stands for (the reverse of keyOf): "lunge|implement=dumbbell|position=front-rack". */
export function refOfKey(key: string): MovementRef {
  const [family, ...rest] = key.split('|');
  const ref: Record<string, string> = { family: family! };
  for (const kv of rest) { const i = kv.indexOf('='); if (i > 0) ref[kv.slice(0, i)] = kv.slice(i + 1); }
  return ref as unknown as MovementRef;
}

const title = (s: string) => s.split('-').map((w) => (['to', 'over', 'and'].includes(w) ? w : w[0]!.toUpperCase() + w.slice(1))).join(' ');
const IMPLEMENT_LABEL: Partial<Record<Implement, string>> = {
  'air-bike': 'Air Bike', 'bike-erg': 'Bike Erg', medball: 'Med Ball', parallettes: 'Parallette', rings: 'Ring', bar: 'Bar', box: 'Bench',
};
const COUNT_LABEL: Record<Count, string> = { single: 'Single-arm', double: 'Double', alternating: 'Alternating' };

export function nameOf(ref: MovementRef): string {
  const r = canonical(ref);
  const f = FAMILY_BY_ID[r.family];
  if (!f) return r.family;
  if (f.id === 'jump-rope') return { 'single-under': 'Single-under', 'double-under': 'Double-under', 'triple-under': 'Triple-under', crossover: 'Crossover' }[r.variant ?? 'single-under'] ?? 'Jump Rope';
  if (f.id === 'skill-drill' && r.variant) return title(r.variant);
  const pre: string[] = [];
  if (r.style) pre.push(title(r.style));
  if (r.count) pre.push(COUNT_LABEL[r.count]);
  if (r.implement) pre.push(IMPLEMENT_LABEL[r.implement] ?? title(r.implement));
  if (r.position && !(f.id === 'carry')) pre.push(title(r.position));
  if (r.start && r.start !== 'floor') pre.push(title(r.start));
  if (r.receive) pre.push(title(r.receive));
  let base: string;
  if (f.id === 'clean-and-jerk') {
    const jerk = r.variant ? { 'push-jerk': 'Push Jerk', 'split-jerk': 'Split Jerk', 'power-jerk': 'Power Jerk' }[r.variant] : 'Jerk';
    base = `Clean & ${jerk}`;
  } else if (f.id === 'carry') {
    base = `${title(r.position ?? 'farmers')} Carry`.replace('Farmers Carry', "Farmer's Carry");
  } else if (r.variant) {
    base = f.variantNames?.[r.variant] ?? `${title(r.variant)} ${f.name}`;
  } else {
    base = (r.implement && ['dip', 'muscle-up', 'bike'].includes(f.id)) ? f.name : (f.baseName ?? f.name);
  }
  if (f.id === 'bike' && r.implement) base = '';
  if (f.id === 'kb-swing' && r.implement === 'dumbbell') base = 'Swing';
  return [...pre, base].filter(Boolean).join(' ').replace(/\s+/g, ' ');
}

/**
 * Split a phrase that names several movements in a row (a complex such as
 * "hang squat clean front squat squat clean") into catalog movements, in order.
 * Shortest resolvable span wins, extended only while the longer span names a different movement.
 */
export function resolveSequence(raw: string): Resolution[] {
  const single = resolve(raw);
  if (single.review !== 'complex') return [single];
  const out: Resolution[] = [];
  for (const seg of normalize(raw).split(/\s*(?:\/|\+|,|\bthen\b)\s*/).filter(Boolean)) {
    const t = seg.split(' ');
    let i = 0;
    while (i < t.length) {
      let j = i + 1, best: Resolution | undefined;
      for (; j <= t.length; j++) { const r = resolve(t.slice(i, j).join(' ')); if (r.ref && !r.review) { best = r; break; } }
      if (!best) { i++; continue; }
      while (j < t.length) {
        const r = resolve(t.slice(i, j + 1).join(' '));
        if (r.ref && !r.review && r.key !== best.key) { best = r; j++; } else break;
      }
      out.push({ ...best, input: t.slice(i, j).join(' ') });
      i = j;
    }
  }
  return out.length ? out : [single];
}
