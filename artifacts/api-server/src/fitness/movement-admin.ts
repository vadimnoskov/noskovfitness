/**
 * The console's Movements screen (decision 0050): every movement the app knows, with the workouts and planned days that
 * use it and its clip; adding, changing and removing movements. Everyone coaching sees it; the head coach changes it.
 */
import {
  clipKeys, FAMILIES, FAMILY_BY_ID, BUILT_IN_FAMILIES, HAND_EQUIPMENT, EXTRA_EQUIPMENT, MOVEMENT_PATTERNS, FIXED_NAME, setCatalog, movementFrom, movementModality, spellingPattern, normalize, resolve, nameOf, keyOf, refOfKey, canonical, withCap,
  type Family, type MovementInput, type MovementRef, type Workout,
} from '@workspace/fitness-core';
import { sql, saveMovement, deleteMovement, oneNamePerMovement, refreshDerivedTags } from '@workspace/fitness-db';
import { logger } from '../lib/logger';
import { InputError } from './logging';
import { liveDemoFor, reloadDemos } from './demos';
import { parse as readText, saveReading } from './library-review';

/** The catalog as the console's browser code reads workouts with it. */
export const catalog = () => ({ families: FAMILIES });

const homeText = (f: Family) => f.facts?.home?.map((h) => {
  const to = h.to === 'same' || keyOf(h.to) === f.id ? 'stays as it is' : `${nameOf(h.to)}${h.times ? ` ×${h.times}` : ''}`;
  const w = h.when;
  const when = w ? [w.implement?.join(' or '), w.variant?.map((v) => v.replace(/-/g, ' ')).join(', '), w.distance ? 'for a distance' : '', w.has ? 'with a rope at home' : ''].filter(Boolean).join(', ') : '';
  return when ? `${when}: ${to}` : to;
}).join(' · ') ?? null;
const whenText = (w: NonNullable<NonNullable<Family['facts']>['warmUp']>[number]['when']) => (!w ? null : w.implement ? `With a ${w.implement.join(' or ')}` : w.style ? w.style.join(', ') : w.loaded ? 'With added weight' : w.variant ? w.variant.map((v) => v.replace(/-/g, ' ')).join(', ') : 'Double-unders');

/** One base movement as the form edits it. */
function editable(f: Family) {
  const x = f.facts, single = x?.home?.length === 1 && !x.home[0]!.when && x.home[0]!.to !== 'same' && keyOf(x.home[0]!.to) !== f.id && !x.home[0]!.metersPerMeter ? x.home[0]! : null;
  return {
    id: f.id, name: f.baseName ?? f.name, own: !!f.own, fixedName: FIXED_NAME.has(f.id), modality: f.modality, pattern: f.pattern, unit: f.unit, implements: f.implements,
    spellings: f.spellings ?? [], instructions: f.instructions ?? null,
    skill: x?.skill ?? 'low', impact: x?.impact ?? 'low', secPerRep: x?.secPerRep ?? null, secPerMeter: x?.secPerMeter ?? null, secPerCalorie: x?.secPerCalorie ?? null,
    easy: !!x?.easy, occasional: !!x?.occasional, overhead: !!x?.overhead, dumbbells: x?.dumbbells ?? null,
    extra: (x?.needs ?? []).filter((n) => !n.when && EXTRA_EQUIPMENT.includes(n.equipment)).map((n) => n.equipment),
    warmUp: (x?.warmUp ?? []).map((w) => ({ when: whenText(w.when), text: w.text })),
    easier: x?.easier ?? [], harder: x?.harder ?? [],
    // homeRules: more than the form can show (it depends on the equipment or version), described in words.
    homeKey: single ? keyOf(single.to as MovementRef) : null, homeTimes: single?.times ?? null, homeRules: x?.home && !single ? homeText(f) : null,
  };
}

export async function coachMovements(today: string) {
  const used = await sql`SELECT wm.movement_key AS key, count(DISTINCT wm.workout_id)::int AS n FROM workout_movements wm JOIN workouts w ON w.id = wm.workout_id
    WHERE w.review_status <> 'deleted' GROUP BY 1`;
  const planned = await sql`SELECT wm.movement_key AS key, min(d.date)::text AS next FROM program_days d JOIN workout_movements wm ON wm.workout_id IN (d.main_workout_id, d.practice_workout_id)
    WHERE d.date >= ${today} AND d.status IN ('proposed','approved') GROUP BY 1`;
  const next = new Map(planned.map((r) => [r.key as string, r.next as string]));
  const count = new Map(used.map((r) => [r.key as string, r.n as number]));
  const homes = FAMILIES.flatMap((f) => f.facts?.home ?? []).flatMap((h) => (h.to === 'same' ? [] : [keyOf(h.to)]));
  const keys = new Set([...FAMILIES.map((f) => f.id), ...count.keys(), ...next.keys(), ...homes]);
  const movements = [...keys].flatMap((key) => {
    const ref = refOfKey(key), f = FAMILY_BY_ID[ref.family];
    if (!f) return [];
    const clip = liveDemoFor(ref);
    return [{ key, name: nameOf(ref), familyId: f.id, modality: movementModality({ movement: ref }), unit: f.unit, workouts: count.get(key) ?? 0, next: next.get(key) ?? null, clip: clip?.slug ?? null, ownClip: !!clip && clipKeys(clip).includes(key) }];
  }).sort((a, b) => a.name.localeCompare(b.name));
  return {
    movements, families: FAMILIES.map(editable).sort((a, b) => a.name.localeCompare(b.name)),
    options: { equipment: HAND_EQUIPMENT, extra: EXTRA_EQUIPMENT, patterns: MOVEMENT_PATTERNS.map(([key, name]) => ({ key, name })) },
  };
}

type Row = { id: string; name: string | null; original_text: string; structure: Workout['structure']; movements: Workout['movements'] };
/** Same content, whatever order the database keeps the fields in. */
const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => same(x[k], y[k]));
};

/**
 * Library workouts whose text has one of the new spellings and reads differently with the new catalog. `safe`: only this
 * movement changes (it takes the place of another one, or fills a line that wasn't read), so it can be read again as is.
 */
async function rereads(after: Family, list: Family[], before?: Family) {
  const had = new Set([...(before?.spellings ?? []), ...(before?.own ? [before.name] : [])].map((s) => s.toLowerCase()));
  const added = [...(after.spellings ?? []), ...(after.own ? [after.name] : [])].filter((s) => !had.has(s.toLowerCase())).map(spellingPattern);
  if (!added.length) return [];
  const rows = ((await sql`SELECT id, name, original_text, structure, movements FROM workouts WHERE original_text IS NOT NULL AND review_status <> 'deleted'`) as unknown as Row[])
    .map((r) => ({ ...r, movements: r.movements.map((m) => ({ ...m, movement: canonical(m.movement) })) }));
  const hits = rows.map((r) => ({ r, line: r.original_text.split('\n').find((l) => added.some((rx) => rx.test(normalize(l)))) })).filter((h) => h.line);
  const current = [...FAMILIES];
  const was = hits.map((h) => resolve(h.line!).name ?? null);
  setCatalog(list); // nothing is awaited until it is put back
  try {
    return hits.flatMap(({ r, line }, i) => {
      if (resolve(line!).ref?.family !== after.id) return [];
      const p = readText(r.original_text), mine = (m: Workout['movements'][number]) => m.movement.family === after.id;
      const w = p.ok ? p.w : undefined;
      if (w && same(w.structure, withCap(r.structure, r.original_text)) && same(w.movements, r.movements)) return [];
      const safe = !!w && p.ok && !p.unknown.length && same(w.structure, withCap(r.structure, r.original_text))
        && ((w.movements.length === r.movements.length && w.movements.every((m, j) => mine(m) || same(m, r.movements[j]))) || same(w.movements.filter((m) => !mine(m)), r.movements));
      return [{ id: r.id, title: r.name ?? line!.trim(), line: line!.trim(), was: was[i]!, safe, reading: safe ? w! : null }];
    });
  } finally { setCatalog(current); }
}

let refreshing = false, again = false;
/** One refresh at a time: two at once would wait on each other's rows. A change during one starts another after it. */
function refreshTags() {
  if (refreshing) { again = true; return; }
  refreshing = true; again = false;
  refreshDerivedTags().then((n) => logger.info(n, 'Tags refreshed after a movement changed')).catch((e) => logger.error({ err: e }, 'Tag refresh failed'))
    .finally(() => { refreshing = false; if (again) refreshTags(); });
}

/** Save the form, or with `check` only say what it would change. */
export async function save(input: MovementInput & { id?: string | null; check?: boolean }, by: string) {
  const before = input.id ? FAMILY_BY_ID[input.id] : undefined;
  if (input.id && !before) throw new InputError('Movement not found.', 404);
  const used = before ? await sql`SELECT DISTINCT m.ref->>'implement' AS implement FROM workout_movements wm JOIN movements m ON m.key = wm.movement_key WHERE m.family = ${before.id}` : [];
  const readsAs = before ? null : resolve(input.name).name ?? null;
  let after: Family, list: Family[];
  const current = [...FAMILIES];
  try {
    after = movementFrom(input, before, used.map((r) => r.implement as string | null).filter((x): x is string => !!x), used.length > 0);
    const listOf = () => (before ? current.map((f) => (f.id === before.id ? after : f)) : [...current, after]);
    list = listOf();
    // The name people see has to be read back as this movement: when the patterns don't, it becomes a spelling.
    const shown = after.baseName ?? after.name;
    setCatalog(list);
    if (!after.own && shown !== (before?.baseName ?? before?.name) && resolve(shown).ref?.family !== after.id) { after = { ...after, spellings: [...(after.spellings ?? []), shown] }; list = listOf(); setCatalog(list); }
  } catch (e) { throw new InputError((e as Error).message); } finally { setCatalog(current); }

  const changed = await rereads(after, list, before);
  const result = { ok: true, id: after.id, readsAs, workouts: changed.slice(0, 12).map(({ id, title, line, was, safe }) => ({ id, title, line, was, safe })), safe: changed.filter((c) => c.safe).length, unsafe: changed.filter((c) => !c.safe).length };
  if (input.check || (before && same(before, after))) return result; // nothing to save

  await saveMovement(after, by);
  for (const c of changed) if (c.safe) await saveReading(c.id, c.reading!);
  if (before && before.facts?.dumbbells !== after.facts?.dumbbells) await oneNamePerMovement();
  await reloadDemos();
  // Type, timing or equipment changed: the stored tags of workouts and results follow, in the background.
  if (before && !same([before.modality, before.facts, before.implements], [after.modality, after.facts, after.implements])) refreshTags();
  return result;
}

export async function remove(id: string, by: string) {
  if (BUILT_IN_FAMILIES.some((f) => f.id === id)) throw new InputError("The app's built-in movements can't be deleted.");
  if (!(await deleteMovement(id, by))) throw new InputError("A workout, a result or another movement's home version uses this movement, so it can't be deleted.");
  await reloadDemos();
  return { ok: true, id, readsAs: null, workouts: [], safe: 0, unsafe: 0 };
}
