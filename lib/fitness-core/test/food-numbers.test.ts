import { describe, expect, it } from 'vitest';
import { amount, shares } from '../../../artifacts/mobile/src/lib/food-numbers';

const r = (low: number, high = low) => ({ low, high });

describe('how the estimates in Food are written (decision 0069)', () => {
  it('one number when it is sure, a range when it is a guess', () => {
    expect(amount(r(480, 500), 'en-US')).toBe('490');
    expect(amount(r(39, 41), 'en-US')).toBe('40');
    expect(amount(r(430, 590), 'en-US')).toBe('430–590');
    expect(amount(r(30, 40), 'en-US')).toBe('30–40');
    expect(amount(r(63, 88), 'en-US')).toBe('60–90');
    expect(amount(r(0), 'en-US')).toBe('0');
    expect(amount(r(1410, 1830), 'en-US')).toBe('1,410–1,830');
  });
  it('percent is the share of the calories and always adds up to 100', () => {
    expect(shares({ protein: r(40), carbs: r(77), fat: r(8, 9) })).toEqual([29, 57, 14]);
    for (let p = 0; p < 12; p++) for (let f = 1; f < 12; f++) expect(shares({ protein: r(p), carbs: r(7), fat: r(f) })!.reduce((a, b) => a + b, 0)).toBe(100);
    expect(shares({ protein: r(0), carbs: r(0), fat: r(0) })).toBeNull();
    expect(shares({ protein: null, carbs: null, fat: null })).toBeNull();
  });
});
