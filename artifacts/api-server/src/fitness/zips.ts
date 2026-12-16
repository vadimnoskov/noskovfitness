/** US ZIP code centers (data/us-zips.tsv.gz, inlined by the build), read once on first use. */
import { gunzipSync } from 'node:zlib';
import zipsGzBase64 from '../../data/us-zips.tsv.gz';
import type { GeoPoint } from '@workspace/fitness-core';

export interface ZipPlace extends GeoPoint { city: string; state: string }
let table: Map<string, ZipPlace> | undefined;

function load(): Map<string, ZipPlace> {
  const m = new Map<string, ZipPlace>();
  for (const line of gunzipSync(Buffer.from(zipsGzBase64, 'base64')).toString('utf8').split('\n')) {
    const [zip, lat, lon, city, state] = line.split('\t');
    if (zip && lat && lon) m.set(zip, { lat: Number(lat), lon: Number(lon), city: city ?? '', state: state ?? '' });
  }
  return m;
}

/** Where a ZIP is; null for a ZIP we don't know. */
export const placeOf = (zip: string | null | undefined): ZipPlace | null => (zip ? (table ??= load()).get(zip) ?? null : null);
/** "Boca Raton, FL", or '' for an unknown ZIP. */
export const areaOf = (zip: string | null | undefined): string => { const p = placeOf(zip); return p ? `${p.city}, ${p.state}` : ''; };
