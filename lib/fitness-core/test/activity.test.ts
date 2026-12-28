import { describe, expect, it } from 'vitest';
import { activityPath, cleanActivity } from '../src';

const now = new Date('2027-01-05T12:00:00Z');
const ev = (o: object) => cleanActivity({ id: 'abcdefgh12', at: now.getTime() - 1000, name: 'view', screen: '/pod', ...o }, now);

describe('app activity', () => {
  it('keeps only the events and details on the list', () => {
    expect(ev({ name: 'form', detail: { form: 'signup', step: 'code', email: 'a@b.com', answer: 'x' } })?.detail).toEqual({ form: 'signup', step: 'code' });
    expect(ev({ name: 'typed_text' })).toBeNull();
    expect(ev({ name: 'constructor' })).toBeNull();
    expect(ev({ id: 'x' })).toBeNull();
  });
  it('drops emails and phone numbers, and keeps a workout id', () => {
    expect(ev({ name: 'tap', detail: { label: 'Write to anna@example.com' } })?.detail).toEqual({});
    expect(ev({ name: 'crash', detail: { message: 'bad 561-555-0123' } })?.detail).toEqual({});
    const workout = '3f2a9c1e-5b7d-4e8a-9c21-012345678901';
    expect(ev({ name: 'clock_start', detail: { workout } })?.detail).toEqual({ workout });
    expect(ev({ name: 'workout_open', detail: { workout: 'cf-2013-04-15', day: '2027-01-05' } })?.detail).toEqual({ workout: 'cf-2013-04-15', day: '2027-01-05' });
  });
  it('takes ids and questions out of addresses', () => {
    expect(activityPath('/app/workout/3f2a9c1e?name=Anna')).toBe('/app/workout/:id');
    expect(ev({ name: 'slow', ms: 5200.4, detail: { path: '/app/today?date=2027-01-05' } })).toMatchObject({ ms: 5200, detail: { path: '/app/today' } });
  });
  it('puts a wrong phone clock right', () => {
    expect(ev({ at: now.getTime() + 3600000 })?.at).toEqual(now);
    expect(ev({ at: now.getTime() - 30 * 86400000 })?.at).toEqual(now);
    expect(ev({ at: now.getTime() - 3600000 })?.at).toEqual(new Date(now.getTime() - 3600000));
  });
});
