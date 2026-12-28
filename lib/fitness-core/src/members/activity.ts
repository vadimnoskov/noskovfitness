/**
 * App activity (decision 0074): what the app may record about how it is used, and nothing else. The server runs every
 * event through this list, so a field that isn't here is never stored, whatever an app sends. Never recorded: what people
 * type, what they eat, their weight, health answers, photos, or where they are.
 */
export type ActivityDetail = Record<string, string | number | boolean>;
export interface ActivityEvent { id: string; at: Date; name: string; screen: string; ms: number | null; detail: ActivityDetail }

/** Each event and the details it may carry. */
export const ACTIVITY: Record<string, readonly string[]> = {
  // The app came to the front: opened, or back after half an hour. ms = how long the page took to load (web).
  open: [],
  // A screen came into view; and how long it was in use when it went away.
  view: [], leave: [],
  // A button, by the app's own English words for it. Never on the food or first-run screens, never an answer someone picked.
  tap: ['label'], repeat_tap: ['label', 'times'],
  card_shown: ['card'], card_action: ['card', 'action'],
  workout_seen: ['workout', 'day'],
  workout_open: ['workout', 'day', 'indoor', 'kind'], clock_start: ['workout'], clock_round: ['workout', 'round'],
  clock_finish: ['workout', 'early', 'rounds'], clock_left: ['workout', 'rounds'],
  log_open: ['workout', 'from', 'edit'], log_saved: ['workout', 'offline', 'edit'], log_left: ['workout'],
  demo_open: ['movement', 'from'], demo_close: ['movement'],
  // A form's steps by name, so we see the last one reached.
  form: ['form', 'step'],
  // Problems. path = the request's address without what was asked.
  error: ['path', 'status'], offline: ['path'], slow: ['path'], crash: ['message'],
};

const ID = /^[A-Za-z0-9_-]{8,40}$/;
const DAY = 86400000;
/** Someone's email, phone number or long number has no place in here; the text is dropped, not trimmed. */
const personal = (s: string) => /@|\d[\d\s().-]{5,}\d/.test(s);
/** Ids and dates: letters, digits and dashes, nothing that could be a sentence. */
const PLAIN = /^[\w:-]{1,80}$/;

/** "/app/workout/3f2a…?x=1" → "/app/workout/:id". */
export function activityPath(path: string): string {
  return path.split(/[?#]/)[0]!.split('/').map((p) => (!p || /^[a-z][a-z-]{0,30}$/.test(p) ? p : ':id')).join('/').slice(0, 80);
}

/** One event as it may be stored, or null. A phone's clock can be wrong: a time in the future or over a week old becomes now. */
export function cleanActivity(raw: { id?: unknown; at?: unknown; name?: unknown; screen?: unknown; ms?: unknown; detail?: unknown }, now = new Date()): ActivityEvent | null {
  const keys = typeof raw.name === 'string' && Object.hasOwn(ACTIVITY, raw.name) ? ACTIVITY[raw.name]! : null;
  if (!keys || typeof raw.id !== 'string' || !ID.test(raw.id)) return null;
  const t = typeof raw.at === 'number' ? raw.at : NaN;
  const at = t <= now.getTime() + 60000 && t > now.getTime() - 7 * DAY ? new Date(Math.min(t, now.getTime())) : now;
  const ms = typeof raw.ms === 'number' && raw.ms >= 0 ? Math.min(Math.round(raw.ms), DAY) : null;
  const given = raw.detail && typeof raw.detail === 'object' ? (raw.detail as Record<string, unknown>) : {};
  const detail: ActivityDetail = {};
  for (const k of keys) {
    const v = given[k];
    if (typeof v === 'boolean') detail[k] = v;
    else if (typeof v === 'number' && Number.isFinite(v)) detail[k] = Math.round(v);
    else if (typeof v === 'string' && v) { const s = k === 'path' ? activityPath(v) : v.slice(0, 120); if (k === 'workout' || k === 'day' ? PLAIN.test(s) : !personal(s)) detail[k] = s; }
  }
  return { id: raw.id, at, name: raw.name as string, screen: activityPath(typeof raw.screen === 'string' ? raw.screen : ''), ms, detail };
}
