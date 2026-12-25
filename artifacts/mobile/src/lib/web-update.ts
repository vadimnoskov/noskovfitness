/**
 * Web version only: picks up a newly published version in a tab that stays open (decision 0039). When the tab comes back
 * to the front, and every 10 minutes while it's showing, it asks the server for the app page (never cached) and compares
 * the names of all its scripts. A script's name changes when something in it changes, and the app is split over several,
 * so looking at the main one alone misses updates. If one is new, the page reloads itself. It never reloads
 * on screens where someone may be typing or timing (log, workout clock, sign-up, sign-in); it waits until they leave.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';

const EVERY_MS = 10 * 60 * 1000;
const BUSY = /\/(log|session|join|login|intake|delete-account)(\/|$|\?)/;
const scriptsOf = (html: string) => html.match(/\/_expo\/static\/js\/web\/[^"'\s>]+\.js/g) ?? [];

export function useWebUpdates() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const script = document.querySelector<HTMLScriptElement>('script[src*="/entry-"]');
    if (!script) return; // development server: nothing to compare
    const page = script.src.split('/_expo/')[0] + '/';
    let newer = false;
    let last = 0;
    const reloadIfFree = () => { if (newer && !BUSY.test(window.location.pathname)) window.location.reload(); };
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      reloadIfFree();
      if (newer || Date.now() - last < 30000) return;
      last = Date.now();
      try {
        const res = await fetch(page, { cache: 'no-store' });
        const mine = new Set(Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]')).flatMap((s) => scriptsOf(s.src)));
        if (res.ok && scriptsOf(await res.text()).some((s) => !mine.has(s))) { newer = true; reloadIfFree(); }
      } catch { /* offline: try again later */ }
    };
    const timer = setInterval(check, EVERY_MS);
    // Leaving a busy screen (e.g. after saving a result) reloads then, if a new version is waiting.
    const route = setInterval(reloadIfFree, 5000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { clearInterval(timer); clearInterval(route); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, []);
}
