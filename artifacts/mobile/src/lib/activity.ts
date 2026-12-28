/**
 * Records how the app is used, so we can make it better (decision 0074): visits, screens, workouts, demos, cards and
 * problems. What may be recorded is a fixed list on the server (lib/fitness-core/src/members/activity.ts); nothing typed,
 * eaten or weighed is ever in it.
 *
 * It works in the background: events wait in memory and go out together. A failure is silent, nobody waits for it, and
 * nothing here can stop a screen from working.
 */
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ActivityInput } from '@workspace/api-zod';
import { fromIcon, phoneKind } from './app-icon';
import { activeMs, browserName, IDLE_MS, ownWords, repeatTaps, screenName, tapsAllowed } from './activity-rules';
import { currentLang } from './i18n';
import { ru } from './i18n/ru';

type Detail = Record<string, string | number | boolean | undefined>;
type Event = ActivityInput['events'][number];
type Sender = (body: ActivityInput) => Promise<'ok' | 'later' | 'drop'>;

const VISITOR = 'nf.visitor', VISIT = 'nf.visit';
/** Away this long, coming back is a new visit. */
const NEW_VISIT_MS = 30 * 60 * 1000;
const SEND_EVERY_MS = 15000, BATCH = 50, KEEP = 300;
const web = Platform.OS === 'web' && typeof window !== 'undefined';

let send: Sender | null = null;
/** The API client hands over how to send (it knows the address and the sign-in). */
export const setSender = (s: Sender) => { send = s; };

const newId = () => {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 22; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
};

let visitor = '', visit = '', invite: string | undefined;
let queue: Event[] = [];
let once = new Set<string>();
let sending = false;
let screen = '', shown = false, since = 0, lastTouch = Date.now(), front = true;
let lastSeen = 0;

const quietly = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => { try { fn(...a); } catch { /* recording never gets in the way */ } };

const saveVisit = () => { void AsyncStorage.setItem(VISIT, JSON.stringify({ id: visit, at: Date.now() })).catch(() => undefined); };
function startVisit(ms?: number) {
  visit = newId(); once = new Set(); lastSeen = Date.now();
  saveVisit();
  track('open', {}, ms);
}

/** Reads who this browser is, or picks a new random id. Everything recorded before that waits. */
const ready = (async () => {
  let saved: { id?: string; at?: number } | null = null;
  try {
    visitor = (await AsyncStorage.getItem(VISITOR)) ?? '';
    saved = JSON.parse((await AsyncStorage.getItem(VISIT)) ?? 'null') as { id?: string; at?: number } | null;
  } catch { /* storage is off (private browsing): a new id each time */ }
  if (!visitor) { visitor = newId(); void AsyncStorage.setItem(VISITOR, visitor).catch(() => undefined); }
  // A reload, or the way back from Stripe, is the same visit.
  if (saved?.id && Date.now() - (saved.at ?? 0) < NEW_VISIT_MS) { visit = saved.id; lastSeen = Date.now(); }
  else startVisit(web && typeof performance !== 'undefined' ? Math.round(performance.now()) : undefined);
})().catch(() => undefined);

/** Records one thing that happened. */
export const track = quietly((name: string, detail: Detail = {}, ms?: number) => {
  const clean = Object.fromEntries(Object.entries(detail).filter(([, v]) => v !== undefined));
  queue.push({ id: newId(), at: Date.now(), name, screen, ...(ms !== undefined ? { ms } : {}), detail: clean });
  if (queue.length > KEEP) queue = queue.slice(-KEEP);
  if (queue.length >= BATCH) void flushActivity();
});
/** The same, at most once a visit (a card that is on Today every time Today opens). */
export const trackOnce = quietly((name: string, detail: Detail) => {
  const key = `${name}:${JSON.stringify(detail)}`;
  if (once.has(key)) return;
  once.add(key); track(name, detail);
});
/** A card or popup, when it is on screen. */
export function useCardShown(card: string, on: boolean) { useEffect(() => { if (on) trackOnce('card_shown', { card }); }, [card, on]); }
export const cardAction = (card: string, action: string) => track('card_action', { card, action });
/** The invite link someone came with. */
export const cameWithInvite = (code: string) => { invite = code; };

const about = () => {
  const kind = phoneKind();
  return {
    platform: web ? 'web' as const : Platform.OS === 'ios' ? 'ios' as const : 'android' as const, fromIcon: fromIcon(),
    device: web ? (kind === 'iphone' ? 'iPhone' : kind === 'android' ? 'Android' : 'Computer') : Platform.OS === 'ios' ? 'iPhone' : 'Android',
    ...(web ? { browser: browserName(navigator.userAgent) } : {}), language: currentLang(), utcOffset: -new Date().getTimezoneOffset(),
    ...(invite ? { invite: invite.slice(0, 20) } : {}),
  };
};

/** Sends what is waiting. While the page is closing, the browser finishes the request by itself (keepalive). */
export async function flushActivity(leaving = false): Promise<void> {
  if ((sending && !leaving) || !send || !visit || !queue.length) return;
  sending = true;
  const batch = queue.slice(0, BATCH);
  queue = queue.slice(BATCH);
  try {
    const r = await send({ visitor, visit, ...about(), events: batch });
    if (r === 'later') queue = [...batch, ...queue].slice(-KEEP);
  } catch { /* dropped */ } finally { sending = false; }
}

/** Signed out: what comes next is not this person's visit. Call it once the last of theirs is sent. */
export const endVisit = quietly(() => { queue = []; startVisit(); });
/** The account was deleted: this browser starts again as nobody it knew. */
export const forgetVisitor = quietly(() => {
  queue = []; visitor = newId();
  void AsyncStorage.setItem(VISITOR, visitor).catch(() => undefined);
  startVisit();
});

function closeScreen(now = Date.now()) {
  if (!shown || !since) return;
  const ms = activeMs(since, web ? lastTouch : now, now, screen);
  since = 0;
  if (ms >= 500) track('leave', {}, ms);
}
const touched = () => {
  const now = Date.now();
  // Back to a screen that was left lying open: the time in between doesn't count.
  if (shown && since && now - lastTouch > IDLE_MS && screen !== '/session') { closeScreen(now); since = now; }
  lastTouch = now;
};
const goAway = quietly(() => {
  if (!front) return;
  front = false; closeScreen(); lastSeen = Date.now(); if (visit) saveVisit();
  void flushActivity(true);
});
const comeBack = quietly(() => {
  if (front) return;
  front = true; lastTouch = Date.now();
  if (visit && Date.now() - lastSeen > NEW_VISIT_MS) { startVisit(); if (shown) track('view'); }
  if (shown) since = Date.now();
});

let lastTap: ReturnType<typeof repeatTaps> | null = null;
/** A button by its words, when they are the app's own. Answers (radio, checkbox) are never recorded. */
export const tapped = quietly((words: string) => {
  if (!tapsAllowed(screen)) return;
  const label = ownWords(words, ru);
  if (!label) return;
  lastTap = repeatTaps(lastTap, label, Date.now());
  if (lastTap.n === 1) track('tap', { label });
  else if (lastTap.n === 3) track('repeat_tap', { label, times: 3 });
});

/** Once, at the top of the app: which screen is open and for how long, taps, crashes, and sending. */
export function useActivity(segments: readonly string[], on: boolean) {
  const name = screenName(segments);
  useEffect(() => {
    if (!on) return;
    const go = quietly(() => {
      closeScreen(); screen = name; shown = false; since = 0; lastTouch = Date.now();
    });
    go();
    // A screen the app only passes through (Today on the way to sign-in) isn't a view.
    const id = setTimeout(quietly(() => { shown = true; since = front ? Date.now() - 300 : 0; track('view'); }), 300);
    return () => clearTimeout(id);
  }, [name, on]);
  useEffect(() => {
    const timer = setInterval(() => { if (visit && front) saveVisit(); void flushActivity(); }, SEND_EVERY_MS);
    void ready.then(() => flushActivity());
    if (!web) {
      const sub = AppState.addEventListener('change', (s) => { if (s === 'active') comeBack(); else if (s === 'background') goAway(); });
      return () => { clearInterval(timer); sub.remove(); };
    }
    const vis = () => (document.visibilityState === 'visible' ? comeBack() : goAway());
    const click = quietly((e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[role="button"],[role="link"],button,a');
      if (el) tapped(el.getAttribute('aria-label') ?? el.textContent ?? '');
    });
    // Only the kind of error and its first words, without anything in quotes.
    const crash = quietly((err: unknown) => {
      const x = err as { name?: string; message?: string; status?: number } | null;
      if (typeof x?.status === 'number') return; // a refused request: already recorded as an error
      track('crash', { message: `${x?.name ?? 'Error'}: ${String(x?.message ?? '').replace(/(["'`“«]).*?["'`”»]/g, '…')}`.slice(0, 120) });
    });
    const onError = (e: ErrorEvent) => crash(e.error ?? { message: e.message });
    const onReject = (e: PromiseRejectionEvent) => crash(e.reason);
    document.addEventListener('visibilitychange', vis); window.addEventListener('pagehide', goAway); window.addEventListener('pageshow', vis);
    document.addEventListener('click', click, true);
    for (const t of ['pointerdown', 'keydown', 'scroll']) document.addEventListener(t, touched, { capture: true, passive: true });
    window.addEventListener('error', onError); window.addEventListener('unhandledrejection', onReject);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', goAway); window.removeEventListener('pageshow', vis);
      document.removeEventListener('click', click, true);
      for (const t of ['pointerdown', 'keydown', 'scroll']) document.removeEventListener(t, touched, { capture: true });
      window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onReject);
    };
  }, []);
}
