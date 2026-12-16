import { describe, it, expect } from 'vitest';
import { centerOf, cleanZip, milesBetween, milesText, nearestPods } from '../src';

const boca = { lat: 26.38, lon: -80.097 }, delray = { lat: 26.459, lon: -80.073 }, miami = { lat: 25.774, lon: -80.194 }, nyc = { lat: 40.748, lon: -73.997 };

describe('nearby pods', () => {
  it('measures miles between ZIP centers', () => {
    expect(milesBetween(boca, delray)).toBeGreaterThan(5);
    expect(milesBetween(boca, delray)).toBeLessThan(6);
    expect(milesBetween(boca, nyc)).toBeGreaterThan(1000);
    expect(milesBetween(boca, nyc)).toBeLessThan(1100);
    expect(milesBetween(boca, boca)).toBe(0);
  });
  it('says distances the way people do', () => {
    expect(milesText(0.4)).toBe('under a mile');
    expect(milesText(1.2)).toBe('about 1 mile');
    expect(milesText(5.6)).toBe('about 6 miles');
    expect(milesText(13)).toBe('about 15 miles');
  });
  it('finds pods within the radius, nearest first, skipping pods with no place', () => {
    const pods = [{ id: 'm', at: miami }, { id: 'd', at: delray }, { id: 'n', at: nyc }, { id: 'x', at: null }];
    expect(nearestPods(boca, pods).map((p) => p.id)).toEqual(['d', 'm']);
    expect(nearestPods(boca, pods, 10).map((p) => p.id)).toEqual(['d']);
    expect(nearestPods(boca, pods, 50, 1)).toHaveLength(1);
  });
  it('takes the middle of members and reads typed ZIPs', () => {
    expect(centerOf([])).toBeNull();
    expect(centerOf([boca, delray])!.lat).toBeCloseTo(26.4195, 3);
    expect(cleanZip(' 33431-1234 ')).toBe('33431');
    expect(cleanZip('3343')).toBeNull();
    expect(cleanZip('abcde')).toBeNull();
  });
});
