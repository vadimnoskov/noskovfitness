/**
 * Keeps a screen fresh by itself (decision 0039): it reloads when the screen comes into view, when the app or browser tab
 * comes back to the front, and every few minutes while it's open. The web version in particular used to need a manual
 * refresh. A small cache shows the last answer at once while the new one loads.
 */
import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';

const EVERY_MS = 4 * 60 * 1000;

export function useLive(load: () => void | Promise<void>, everyMs = EVERY_MS) {
  const ref = useRef(load);
  ref.current = load;
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    void ref.current();
    return () => { focused.current = false; };
  }, [load]));
  useEffect(() => {
    let last = Date.now();
    const again = () => { if (focused.current && Date.now() - last > 15000) { last = Date.now(); void ref.current(); } };
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') again(); });
    const onVisible = () => { if (typeof document !== 'undefined' && document.visibilityState === 'visible') again(); };
    if (Platform.OS === 'web' && typeof document !== 'undefined') { document.addEventListener('visibilitychange', onVisible); window.addEventListener('focus', again); }
    const timer = setInterval(() => {
      const hidden = Platform.OS === 'web' && typeof document !== 'undefined' && document.visibilityState !== 'visible';
      if (!hidden && AppState.currentState === 'active') { last = 0; again(); }
    }, everyMs);
    return () => {
      sub.remove(); clearInterval(timer);
      if (Platform.OS === 'web' && typeof document !== 'undefined') { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', again); }
    };
  }, [everyMs]);
}

/** The last answer for a key (e.g. Today for a date), kept in memory for this session. */
const cache = new Map<string, unknown>();
export const cached = <T,>(key: string): T | undefined => cache.get(key) as T | undefined;
export const remember = <T,>(key: string, value: T): T => { cache.set(key, value); return value; };
export const forget = (key: string) => { cache.delete(key); };
/** Every key that starts like this, e.g. all of Today's days after a workout moved from one to another. */
export const forgetLike = (start: string) => { for (const k of [...cache.keys()]) if (k.startsWith(start)) cache.delete(k); };
export const forgetAll = () => cache.clear();
