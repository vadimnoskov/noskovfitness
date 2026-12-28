/**
 * Talks to the Noskov Fitness API (/api/fitness/app/...). Types come from the API spec (lib/api-spec), so a change
 * on the server that would break the app shows up as a type error here.
 */
import { Platform } from 'react-native';
import { setSender, track } from './activity';
import { currentLang } from './i18n';
import type { AppFoodTestStart, AppFoodTestStep, AppWeekAnswer, AppCoachThread, AppCoachMessage, AppHistory, AppProgress, AppPod, AppPodPost, AppPodCheerState, AppPodComment, AppPodUnread, PodNotify, AppLogResultOutput, AppMe, AppSession, AppToday, AppWorkout, LogResultInput, AppIntake, IntakeInput, IntakeSaved, PauseStatus, PauseInput, EmailCodeInput, EmailCodeSent, EmailLoginInput, InviteInfo, MyInvite, AppMembership, AppNearbyPods, NearbyPodsInput, AppChallengeBoard, DetailLevel, DetailView, AppJournal, AppJournalEntry, AppJournalEntryInput, AppJournalEntryChange, AppJournalEntryChanged, AppJournalStart, AppJournalWrapInput, AppJournalWeightInput, AppJournalChoiceInput, AppJournalNoteAnswer } from '@workspace/api-zod';

/**
 * Where the API is. The web build is served from the same site as the API, so it uses the page's own address. On a
 * phone: EXPO_PUBLIC_API_URL if set, the live site in an installed app (TestFlight, App Store), or in Expo Go the
 * Replit dev domain the dev server was started with.
 */
const LIVE = 'https://app.noskovfitness.com';
export function apiBase(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  if (!__DEV__) return LIVE;
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  return domain ? `https://${domain}` : '';
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

let token: string | null = null;
let onSignedOut: (() => void) | null = null;
export const setToken = (t: string | null) => { token = t; };
export const setSignedOutHandler = (fn: (() => void) | null) => { onSignedOut = fn; };

/** Longer than this and people notice. The food assistant's reading takes long by nature. */
const SLOW_MS = 4000;

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json', ...(init.body ? { 'content-type': 'application/json' } : {}) };
  if (token) headers.authorization = `Bearer ${token}`;
  // Server messages (errors, coaching text) in the app's language (decision 0038).
  headers['accept-language'] = currentLang();
  const asked = Date.now();
  let res: Response;
  try {
    res = await fetch(`${apiBase()}/api/fitness${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
  } catch {
    track('offline', { path }, Date.now() - asked);
    throw new ApiError(currentLang() === 'ru' ? 'Нет связи с Noskov Fitness. Проверь интернет.' : "Can't reach Noskov Fitness. Check your connection.", 0);
  }
  const body = await res.json().catch(() => ({}));
  if (Date.now() - asked > SLOW_MS && path !== '/app/journal/think') track('slow', { path }, Date.now() - asked);
  if (!res.ok) {
    track('error', { path, status: res.status });
    if (res.status === 401 && token && path !== '/app/login') onSignedOut?.();
    throw new ApiError((body as { error?: string }).error ?? (currentLang() === 'ru' ? `Что-то пошло не так (${res.status}).` : `Something went wrong (${res.status}).`), res.status);
  }
  return body as T;
}

// How the app is used (decision 0074). Not through call(): a failure here is nobody's problem and isn't recorded itself.
setSender(async (body) => {
  try {
    const res = await fetch(`${apiBase()}/api/fitness/app/activity`, { method: 'POST', keepalive: true, body: JSON.stringify(body),
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
    return res.ok ? 'ok' : res.status >= 500 ? 'later' : 'drop';
  } catch { return 'later'; }
});

const post = <T>(path: string, body: object) => call<T>(path, { method: 'POST', body: JSON.stringify(body) });

const q = (params: Record<string, string | number | undefined>) => {
  const s = Object.entries(params).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return s ? `?${s}` : '';
};

export const api = {
  login: (name: string, password: string) => call<AppSession>('/app/login', { method: 'POST', body: JSON.stringify({ name, password }) }),
  logout: () => call<{ ok: boolean }>('/app/logout', { method: 'POST' }),
  me: () => call<AppMe>('/app/me'),
  emailCode: (input: EmailCodeInput) => call<EmailCodeSent>('/app/email-code', { method: 'POST', body: JSON.stringify(input) }),
  emailLogin: (input: EmailLoginInput) => call<AppSession>('/app/email-login', { method: 'POST', body: JSON.stringify(input) }),
  inviteInfo: (code: string) => call<InviteInfo>(`/app/invite-info?code=${encodeURIComponent(code)}`),
  myInvite: (toPod = true) => call<MyInvite>(`/app/invite?pod=${toPod ? 1 : 0}`),
  membership: () => call<AppMembership>('/app/membership'),
  checkout: () => call<{ url: string }>('/app/membership/checkout', { method: 'POST' }),
  billingPortal: () => call<{ url: string }>('/app/membership/portal', { method: 'POST' }),
  intake: () => call<AppIntake>('/app/intake'),
  pause: (date: string) => call<PauseStatus>(`/app/pause?date=${date}`),
  setPause: (input: PauseInput) => call<PauseStatus>('/app/pause', { method: 'POST', body: JSON.stringify(input) }),
  nearbyPods: () => call<AppNearbyPods>('/app/nearby-pods'),
  nearbyPodsAction: (input: NearbyPodsInput) => call<AppNearbyPods>('/app/nearby-pods', { method: 'POST', body: JSON.stringify(input) }),
  setPark: (on: boolean) => call<{ on: boolean }>('/app/park', { method: 'POST', body: JSON.stringify({ on }) }),
  details: () => call<DetailView>('/app/details'),
  setDetails: (levels: Partial<Record<'warmUp' | 'stimulus' | 'plan', DetailLevel | null>> | null) => call<DetailView>('/app/details', { method: 'POST', body: JSON.stringify({ levels }) }),
  setLanguage: (language: 'en' | 'ru') => call<{ language: 'en' | 'ru' }>('/app/language', { method: 'POST', body: JSON.stringify({ language }) }),
  setName: (firstName: string, lastName: string) => post<{ name: string }>('/app/name', { firstName, lastName }),
  deleteAccount: (confirm: string) => call<{ ok: true }>('/app/delete-account', { method: 'POST', body: JSON.stringify({ confirm }) }),
  saveIntake: (input: IntakeInput) => call<IntakeSaved>('/app/intake', { method: 'POST', body: JSON.stringify(input) }),
  setPhoto: (photo: string | null) => call<{ photo: string | null }>('/app/photo', { method: 'POST', body: JSON.stringify({ photo }) }),
  today: (date: string) => call<AppToday>(`/app/today${q({ date, today: localDate() })}`),
  challenge: (date: string) => call<AppChallengeBoard>(`/app/challenge${q({ date })}`),
  history: (opts: { q?: string; offset?: number } = {}) => call<AppHistory>(`/app/history${q(opts)}`),
  pod: (date: string) => call<AppPod>(`/app/pod${q({ date })}`),
  podPost: (body: string, photo?: string) => call<AppPodPost>('/app/pod/posts', { method: 'POST', body: JSON.stringify({ body, ...(photo ? { photo } : {}) }) }),
  podPin: (postId: string, pinned: boolean) => call<{ ok: boolean }>('/app/pod/pin', { method: 'POST', body: JSON.stringify({ postId, pinned }) }),
  podCheer: (postId: string) => call<AppPodCheerState>('/app/pod/cheer', { method: 'POST', body: JSON.stringify({ postId }) }),
  podComment: (postId: string, body: string) => call<AppPodComment>('/app/pod/comments', { method: 'POST', body: JSON.stringify({ postId, body }) }),
  podUnread: () => call<AppPodUnread>('/app/pod/unread'),
  podSettings: (s: { notify?: PodNotify; shareBests?: boolean }) => call<AppPodUnread>('/app/pod/notify', { method: 'POST', body: JSON.stringify(s) }),
  podDelete: (ids: { postId?: string; commentId?: string }) => call<{ ok: boolean }>('/app/pod/delete', { method: 'POST', body: JSON.stringify(ids) }),
  coach: () => call<AppCoachThread>('/app/coach'),
  askCoach: (body: string) => call<AppCoachMessage>('/app/coach', { method: 'POST', body: JSON.stringify({ body }) }),
  // Food journal (decision 0055). An entry is saved first; `journalThink` then has the Companion read it.
  journal: (date: string, opened = false) => call<AppJournal>(`/app/journal${q({ date, opened: opened ? 'true' : undefined })}`),
  journalStart: (input: AppJournalStart) => post<AppJournal>('/app/journal/start', input),
  journalAdd: (input: AppJournalEntryInput) => post<AppJournalEntry>('/app/journal/entries', input),
  journalThink: (id: string) => post<AppJournalEntry>('/app/journal/think', { id }),
  journalChange: (input: AppJournalEntryChange) => post<AppJournalEntryChanged>('/app/journal/entry', input),
  journalWrap: (input: AppJournalWrapInput) => post<AppJournal>('/app/journal/wrap', input),
  journalWeight: (input: AppJournalWeightInput) => post<AppJournal>('/app/journal/weight', input),
  journalChoice: (input: AppJournalChoiceInput) => post<AppJournal>('/app/journal/choice', input),
  journalNote: (input: AppJournalNoteAnswer) => post<AppJournal>('/app/journal/note', input),
  journalTest: (input: AppFoodTestStep) => post<AppJournal>('/app/journal/test', input),
  journalTestStart: (input: AppFoodTestStart) => post<AppJournal>('/app/journal/test-start', input),
  journalWeek: (input: AppWeekAnswer) => post<AppJournal>('/app/journal/week', input),
  journalPhoto: (id: string, n: number) => call<{ photo: string }>(`/app/journal/photo${q({ id, n: String(n) })}`),
  journalErase: (date: string, confirm: string) => post<AppJournal>('/app/journal/erase', { date, confirm }),
  progress: (date: string) => call<AppProgress>(`/app/progress${q({ date })}`),
  workout: (workoutId: string) => call<AppWorkout>(`/app/workout${q({ workoutId })}`),
  logResult: (input: LogResultInput) => call<AppLogResultOutput>('/app/results', { method: 'POST', body: JSON.stringify(input) }),
  /** One-tap check-in, 1 to 5 (0 clears it). */
  checkIn: (athleteId: string, date: string, feeling: number) => call<{ ok: boolean }>('/checkin', { method: 'POST', body: JSON.stringify({ athleteId, date, feeling }) }),
};

/** Today's date on this phone, YYYY-MM-DD. */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Nov 14, 2025": a past result's date, always with the year (results go back to 2011). */
export const dateWithYear = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00`).toLocaleDateString(currentLang() === 'ru' ? 'ru-RU' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
