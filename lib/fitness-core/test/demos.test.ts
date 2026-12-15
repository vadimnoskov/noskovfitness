import { describe, it, expect } from 'vitest';
import { DEMO_CLIPS, demoFor, demoIndex, demoFile, refOfKey, keyOf, resolve } from '../src';

const clip = (text: string) => { const r = resolve(text); return r.ref ? demoFor(r.ref)?.slug : undefined; };

describe("Olga's demo clips", () => {
  it('has one clip per movement and unique slugs', () => {
    const keys = DEMO_CLIPS.filter((c) => c.key).map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(DEMO_CLIPS.map((c) => c.slug)).size).toBe(DEMO_CLIPS.length);
  });
  it('matches exactly', () => {
    expect(clip('DB RDL')).toBe('db-rdl');
    expect(clip('dumbbell push press')).toBe('db-push-press');
    expect(clip('Burpees')).toBe('burpee');
  });
  it('uses a near clip only when the movement is the same', () => {
    expect(clip('kettlebell deadlift')).toBe('db-deadlift');
    expect(clip('dumbbell thrusters')).toBe('thruster');
    expect(clip('single-arm dumbbell push press')).toBe('db-push-press');
    expect(clip('dumbbell goblet lunge')).toBe('goblet-lunge');
    expect(clip('dumbbell front rack lunge')).not.toBe('goblet-lunge');
    expect(clip('deadlift')).toBe('db-deadlift');
    expect(clip('ring dips')).toBeUndefined();
    expect(clip('bench dips')).toBe('dips');
    expect(clip('row 500 m')).toBeUndefined();
  });
  it('uses the coach\'s list when given one (decision 0028)', () => {
    const r = resolve('dumbbell thrusters').ref!;
    const mine = demoIndex([...DEMO_CLIPS.filter((c) => c.slug !== 'thruster'), { slug: 'db-thruster', title: 'DB Thruster', key: 'thruster|implement=dumbbell', file: 'demos/db-thruster-2' }]);
    expect(demoFor(r, mine)?.slug).toBe('db-thruster');
    expect(demoFile(demoFor(r, mine)!)).toBe('demos/db-thruster-2');
    expect(demoFile(DEMO_CLIPS[0]!)).toBe('demos/air-squat');
  });
  it('reads a movement key back', () => {
    for (const c of DEMO_CLIPS.filter((x) => x.key)) expect(keyOf(refOfKey(c.key!))).toBe(c.key);
  });
});
