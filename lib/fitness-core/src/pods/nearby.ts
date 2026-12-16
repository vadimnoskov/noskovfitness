/**
 * Nearby pods (decision 0037): distances between ZIP code centers, a pod's place, and which pods count as near.
 * Pure: the ZIP table itself lives in the API server.
 */
export interface GeoPoint { lat: number; lon: number }

/** Miles between two points along the earth's surface (haversine). */
export function milesBetween(a: GeoPoint, b: GeoPoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rounded the way people say it: "under a mile", "about 4 miles", "about 15 miles" (fives past 10). */
export function milesText(miles: number): string {
  if (miles < 1) return 'under a mile';
  const n = miles < 10 ? Math.round(miles) : Math.round(miles / 5) * 5;
  return `about ${n} ${n === 1 ? 'mile' : 'miles'}`;
}

/** The middle of several points (members' ZIP centers); null when there are none. */
export function centerOf(points: GeoPoint[]): GeoPoint | null {
  if (!points.length) return null;
  return { lat: points.reduce((s, p) => s + p.lat, 0) / points.length, lon: points.reduce((s, p) => s + p.lon, 0) / points.length };
}

/** Pods near a person within `radius` miles, nearest first, at most `limit`. Pods without a place are left out. */
export function nearestPods<T extends { at: GeoPoint | null }>(from: GeoPoint, pods: T[], radius = 50, limit = 6): (T & { miles: number })[] {
  return pods.flatMap((p) => (p.at ? [{ ...p, miles: milesBetween(from, p.at) }] : []))
    .filter((p) => p.miles <= radius)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, limit);
}

/** A US ZIP code as typed ("33431", " 33431-1234 ") → its 5 digits, or null. */
export function cleanZip(text: string | null | undefined): string | null {
  const m = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(text ?? '');
  return m ? m[1]! : null;
}
