/**
 * What a food contains, from USDA FoodData Central (public domain): Replit Secret USDA_API_KEY, free at
 * https://fdc.nal.usda.gov/api-key-signup. Only the food's name is sent. Each search is kept, so it is asked once.
 * Without the key, or when nothing fits, Claude's own values are used and marked as a guess.
 */
import { sql } from '@workspace/fitness-db';
import { pickFood, type Per100 } from '@workspace/fitness-core';
import { logger } from '../lib/logger';

export const foodDataOn = () => !!process.env.USDA_API_KEY;
export interface Found { name: string; per100: Per100 }

/** USDA's nutrient numbers: 208 energy (957 and 958 on newer foods), 203 protein, 205 carbohydrate, 204 fat, 291 fiber. */
const value = (ns: any[], ...ids: string[]): number | null => {
  for (const id of ids) {
    const n = ns.find((x) => String(x.nutrientNumber ?? x.number ?? '') === id && !/kj/i.test(String(x.unitName ?? '')));
    const v = Number(n?.value ?? n?.amount);
    if (n && Number.isFinite(v)) return v;
  }
  return null;
};
export function readFoods(body: any): Found[] {
  return (Array.isArray(body?.foods) ? body.foods : []).flatMap((f: any): Found[] => {
    const ns = Array.isArray(f.foodNutrients) ? f.foodNutrients : [], kcal = value(ns, '208', '958', '957');
    if (kcal === null || typeof f.description !== 'string') return [];
    return [{ name: f.description, per100: { kcal, protein: value(ns, '203') ?? 0, carbs: value(ns, '205') ?? 0, fat: value(ns, '204') ?? 0, fiber: value(ns, '291') ?? 0 } }];
  });
}

export async function lookUp(query: string, guess: Per100): Promise<Found | null> {
  const q = query.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!q || !foodDataOn()) return null;
  const [kept] = await sql`SELECT found FROM food_reference WHERE query = ${q}`;
  if (kept) return pickFood(q, kept.found as Found[], guess);
  try {
    const base = process.env.USDA_API_URL || 'https://api.nal.usda.gov/fdc/v1';
    const url = `${base}/foods/search?${new URLSearchParams({ query: q, dataType: 'Foundation,SR Legacy', pageSize: '15', api_key: process.env.USDA_API_KEY! })}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) { logger.warn({ status: res.status }, 'USDA food search failed; using a guess'); return null; }
    const found = readFoods(await res.json());
    await sql`INSERT INTO food_reference (query, found) VALUES (${q}, ${sql.json(found as never)}) ON CONFLICT (query) DO NOTHING`;
    return pickFood(q, found, guess);
  } catch (err) { logger.warn({ err: (err as Error).name }, 'USDA food search failed; using a guess'); return null; }
}
