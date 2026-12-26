import { describe, expect, it } from 'vitest';
import { spendingAhead } from '../src';

const now = new Date('2027-01-11T00:00:00Z'), ago = (d: number) => new Date(now.getTime() - d * 86400000);
const at = (spent: number, limit: number, lastWeek: number, firstAt: Date | null = ago(20), when = now) => spendingAhead({ spent, limit, lastWeek, firstAt, now: when });

describe('where the AI money is heading (decision 0063)', () => {
  it('goes on at the pace of the last seven days', () => {
    const x = at(20, 75, 14);
    expect(x.perDay).toBe(2); expect(x.monthEnd).toBe(62); expect(x).toMatchObject({ level: 'ok', reachedAt: null, suggested: null });
  });
  it('says when the limit comes, and a limit that would do', () => {
    const x = at(20, 75, 21);
    expect(x.monthEnd).toBe(83); expect(x.level).toBe('ok'); expect(x.reachedAt?.toISOString().slice(0, 10)).toBe('2027-01-29'); expect(x.suggested).toBe(125);
    expect(at(40, 75, 49)).toMatchObject({ level: 'soon' });
  });
  it('is near at 80%, without asking for more when it lasts', () => {
    expect(at(60, 75, 7, ago(20), new Date('2027-01-30T00:00:00Z'))).toMatchObject({ level: 'near', suggested: null, reachedAt: null });
    expect(at(62, 75, 14).suggested).toBe(150);
  });
  it('always suggests more than the limit that is reached', () => {
    expect(at(75, 75, 0)).toMatchObject({ level: 'reached', suggested: 100, reachedAt: null });
    expect(at(0, 0, 0)).toMatchObject({ level: 'reached', suggested: 25 });
  });
  it('counts a first busy hour as one day, and few days as they are', () => {
    expect(at(1, 75, 1, ago(1 / 24)).perDay).toBe(1);
    expect(at(6, 75, 6, ago(3)).perDay).toBe(2);
    expect(at(0, 75, 0, null)).toMatchObject({ perDay: 0, monthEnd: 0, level: 'ok' });
  });
});
