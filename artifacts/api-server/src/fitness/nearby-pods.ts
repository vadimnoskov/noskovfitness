/**
 * Nearby pods (decision 0037). A member gives a US ZIP code, sees listed pods within 50 miles (name, how many people,
 * about how far) and asks to join one; the coach says yes (places them, one pod per person) or no. A pod's place is
 * the ZIP the coach set for it, else the middle of its members' ZIPs (shown to coaches as "Near <town>"). Nobody's ZIP is shown to other members.
 */
import { centerOf, cleanZip, milesText, nearestPods, type GeoPoint } from '@workspace/fitness-core';
import { sql } from '@workspace/fitness-db';
import type { AppNearbyPods } from '@workspace/api-zod';
import { InputError } from './logging';
import { areaOf, placeOf } from './zips';
import type { User } from './accounts';

export const NEARBY_MILES = 50;

/** area: the coach's ZIP town (shown to members); nearArea: that, or "Near <town>" from a member's ZIP (coaches only). */
export interface PodPlace { id: string; name: string; kind: string; listed: boolean; zip: string | null; at: GeoPoint | null; area: string; nearArea: string; people: number }

/** Every pod with its place and size. */
export async function podPlaces(): Promise<PodPlace[]> {
  const pods = await sql`SELECT p.id, p.name, p.kind, p.listed, p.zip,
      ARRAY(SELECT a.zip FROM pod_members m JOIN athletes a ON a.id = m.athlete_id WHERE m.pod_id = p.id AND a.zip IS NOT NULL) AS zips,
      (SELECT count(*)::int FROM pod_members m WHERE m.pod_id = p.id) AS people
    FROM pods p`;
  return pods.map((p) => {
    const own = placeOf(p.zip as string | null);
    const at = own ?? centerOf(((p.zips ?? []) as string[]).flatMap((z) => { const x = placeOf(z); return x ? [x] : []; }));
    const first = ((p.zips ?? []) as string[]).find((z) => placeOf(z));
    return {
      id: p.id as string, name: p.name as string, kind: p.kind as string, listed: !!p.listed, zip: (p.zip as string | null) ?? null, at: at ? { lat: at.lat, lon: at.lon } : null,
      area: own ? areaOf(p.zip as string) : '', nearArea: own ? areaOf(p.zip as string) : first ? `Near ${areaOf(first)}` : '', people: p.people as number,
    };
  });
}

/** Pods a person at `zip` could ask to join: listed members' pods near them, not their own. */
export async function nearbyFor(zip: string | null, exceptPod: string | null) {
  const from = placeOf(zip);
  if (!from) return [];
  const pods = (await podPlaces()).filter((p) => p.kind === 'members' && p.listed && p.id !== exceptPod);
  return nearestPods(from, pods, NEARBY_MILES);
}

export async function view(user: User, current: string | null): Promise<AppNearbyPods> {
  const [me] = await sql`SELECT zip FROM athletes WHERE id = ${user.id}`;
  const zip = (me?.zip as string | null) ?? null;
  const [req] = await sql`SELECT r.pod_id, p.name, r.created_at FROM pod_requests r JOIN pods p ON p.id = r.pod_id WHERE r.athlete_id = ${user.id}`;
  const near = await nearbyFor(zip, current);
  return {
    zip, area: areaOf(zip), radiusMiles: NEARBY_MILES, inPod: !!current,
    pods: near.map((p) => ({ id: p.id, name: p.name, people: p.people, distance: milesText(p.miles), area: p.area })),
    request: req ? { podId: req.pod_id as string, podName: req.name as string, createdAt: new Date(req.created_at).toISOString() } : null,
  };
}

export interface NearbyAction { action: 'zip' | 'ask' | 'cancel'; zip?: string | null; podId?: string }

/** Sets or clears someone's home ZIP (the member in the app, or a coach in Members). Blank clears it. */
export async function setZip(athleteId: string, text: string | null | undefined): Promise<{ zip: string | null; area: string }> {
  const blank = !text || !text.trim();
  const zip = blank ? null : cleanZip(text);
  if (!blank && !zip) throw new InputError('Type a 5-digit US ZIP code, like 33431.');
  if (zip && !placeOf(zip)) throw new InputError(`We don't know ZIP ${zip}. Check it and try again.`);
  await sql`UPDATE athletes SET zip = ${zip} WHERE id = ${athleteId}`;
  return { zip, area: areaOf(zip) };
}

export async function act(user: User, a: NearbyAction, current: string | null): Promise<AppNearbyPods> {
  switch (a.action) {
    case 'zip':
      await setZip(user.id, a.zip);
      break;
    case 'ask': {
      const [me] = await sql`SELECT zip FROM athletes WHERE id = ${user.id}`;
      // Only a pod on their own nearby list: nobody can ask for a pod they can't see.
      const near = await nearbyFor((me?.zip as string | null) ?? null, current);
      if (!a.podId || !near.some((p) => p.id === a.podId)) throw new InputError("That pod isn't near you any more. Pull down to refresh.");
      await sql`INSERT INTO pod_requests (athlete_id, pod_id) VALUES (${user.id}, ${a.podId}) ON CONFLICT (athlete_id) DO UPDATE SET pod_id = EXCLUDED.pod_id, created_at = now()`;
      break;
    }
    case 'cancel': await sql`DELETE FROM pod_requests WHERE athlete_id = ${user.id}`; break;
    default: throw new InputError('Unknown action.');
  }
  return view(user, current);
}

/** Open asks for the console, with how far each person is from the pod they asked for. */
export async function requestsFor(visible: Set<string> | null) {
  const rows = await sql`SELECT r.athlete_id, a.name, a.zip, r.pod_id, p.name AS pod_name, r.created_at FROM pod_requests r
    JOIN athletes a ON a.id = r.athlete_id JOIN pods p ON p.id = r.pod_id ORDER BY r.created_at`;
  const places = new Map((await podPlaces()).map((p) => [p.id, p]));
  return rows.filter((r) => !visible || visible.has(r.athlete_id as string)).map((r) => {
    const from = placeOf(r.zip as string | null), at = places.get(r.pod_id as string)?.at;
    const miles = from && at ? nearestPods(from, [{ at }], Infinity)[0]?.miles : undefined;
    return {
      athleteId: r.athlete_id as string, name: r.name as string, area: areaOf(r.zip as string | null), podId: r.pod_id as string, podName: r.pod_name as string,
      distance: miles === undefined ? '' : milesText(miles), createdAt: new Date(r.created_at).toISOString(),
    };
  });
}

/** Up to 2 member pods nearest to someone (listed or not), for placing people in the console. */
export function nearestTo(zip: string | null, places: PodPlace[]) {
  const from = placeOf(zip);
  if (!from) return [];
  return nearestPods(from, places.filter((p) => p.kind === 'members'), NEARBY_MILES, 2).map((p) => ({ podId: p.id, name: p.name, distance: milesText(p.miles) }));
}
