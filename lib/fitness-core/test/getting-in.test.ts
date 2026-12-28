import { describe, expect, it } from 'vitest';
import { gettingIn, stuckOrder } from '../src';

const now = new Date('2027-01-06T12:00:00Z');
const ago = (d: number) => new Date(now.getTime() - d * 86400000);
const p = (o: object = {}) => ({ joinedAt: ago(10), lastOpened: ago(0), failed: 0, signedInAgain: 1, workouts: 2, ...o });

describe('who gets into the app', () => {
  it('leaves people who are fine alone, also with the second sign-in the icon needs', () => {
    expect(gettingIn(p({ signedInAgain: 2, failed: 1 }), ago(8), now)).toBeNull();
    expect(gettingIn(p({ workouts: 0 }), ago(8), now)).toBeNull();
  });
  it('sees trouble signing in, before anything else', () => {
    expect(gettingIn(p({ failed: 4, lastOpened: ago(9) }), ago(9), now)).toEqual({ kind: 'trouble', text: '4 failed tries to sign in' });
    expect(gettingIn(p({ signedInAgain: 3 }), ago(8), now)?.kind).toBe('trouble');
  });
  it('sees people who signed up and never came back, and people who stopped', () => {
    expect(gettingIn(p({ workouts: 0, lastOpened: ago(3) }), ago(8), now)?.kind).toBe('gone');
    expect(gettingIn(p({ lastOpened: ago(4) }), ago(8), now)).toBeNull();
    expect(gettingIn(p({ lastOpened: ago(6) }), ago(8), now)).toEqual({ kind: 'quiet', text: 'Not opened for 6 days' });
  });
  it("doesn't blame anyone for days before recording began", () => {
    expect(gettingIn(p({ lastOpened: null, workouts: 0 }), ago(1), now)).toBeNull();
    expect(gettingIn(p({ lastOpened: null, workouts: 0 }), null, now)).toBeNull();
    expect(gettingIn(p({ lastOpened: null, workouts: 0 }), ago(4), now)?.kind).toBe('gone');
  });
  it('puts trouble on top and people who are fine last', () => {
    expect([null, { kind: 'quiet' as const, text: '' }, { kind: 'trouble' as const, text: '' }].map(stuckOrder)).toEqual([3, 2, 0]);
  });
});
