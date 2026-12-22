/**
 * "Want an app icon on your Home Screen?" (decision 0049). The web app offers it once, after the first workout someone
 * logs on a phone, and again a week after "Not now". Never in the app opened from the icon, on a computer, or in the
 * store builds.
 */
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'nf.appIcon';
const WEEK = 7 * 24 * 3600 * 1000;
type State = { s: 'pending' } | { s: 'snoozed'; until: number } | { s: 'done' };

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
/** iPhone or iPad (iPadOS says "Macintosh" but has touch), else Android, else neither. */
export function phoneKind(): 'iphone' | 'android' | null {
  if (Platform.OS !== 'web') return null;
  const u = ua();
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)) return 'iphone';
  if (/Android/.test(u)) return 'android';
  return null;
}
/** Opened from the Home Screen icon (no browser bars). */
export function fromIcon(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return !!(navigator as unknown as { standalone?: boolean }).standalone || !!window.matchMedia?.('(display-mode: standalone)').matches;
}
/** Worth offering at all: the web app in a phone's browser. */
export const canAddIcon = () => phoneKind() !== null && !fromIcon();

const read = async (): Promise<State | null> => { try { return JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as State | null; } catch { return null; } };
const write = (v: State) => AsyncStorage.setItem(KEY, JSON.stringify(v)).catch(() => undefined);

/** A workout was just logged: the first one ever (on this phone) queues the offer. */
export async function noteWorkoutLogged() {
  if (!canAddIcon()) return;
  if (!(await read())) await write({ s: 'pending' });
}
/** "Show me how" or the how-to screen opened: don't offer again. */
export const iconOfferDone = () => write({ s: 'done' });

export function useIconOffer(): { show: boolean; notNow: () => void; showMe: () => void } {
  const [show, setShow] = useState(false);
  const check = useCallback(() => {
    if (!canAddIcon()) return;
    void read().then((v) => setShow(!!v && (v.s === 'pending' || (v.s === 'snoozed' && Date.now() >= v.until))));
  }, []);
  useEffect(check, [check]);
  // Back on Today after logging: look again.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const on = () => { if (document.visibilityState === 'visible') check(); };
    window.addEventListener('focus', check); document.addEventListener('visibilitychange', on);
    return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', on); };
  }, [check]);
  return {
    show,
    notNow: () => { setShow(false); void write({ s: 'snoozed', until: Date.now() + WEEK }); },
    showMe: () => { setShow(false); void iconOfferDone(); },
  };
}
