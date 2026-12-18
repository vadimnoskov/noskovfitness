/**
 * Web version only: picks up a newly published version in a tab that stays open (decision 0039). When the tab comes back
 * to the front, and every 10 minutes while it's showing, it asks the server for the app page (never cached) and compares
 * the main script's file name, which changes with every build. If it changed, the page reloads itself. It never reloads
 * on screens where someone may be typing or timing (log, workout clock, sign-up, sign-in); it waits until they leave.
 */
import { useEffect } from 'react';
import { Platform } from 'react-native';

const EVERY_MS = 10 * 60 * 1000;
const BUSY = /\/(log|session|join|login|intake|delete-account)(\/|$|\?)/;
const entryOf = (html: string) => html.match(/\/entry-[a-f0-9]+\.js/)?.[0] ?? null;

export function useWebUpdates() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const script = document.querySelector<HTMLScriptElement>('script[src*="/entry-"]');
    const mine = script ? entryOf(script.src) : null;
    if (!mine) return; // development server: nothing to compare
    const page = script!.src.split('/_expo/')[0] + '/';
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
        const latest = res.ok ? entryOf(await res.text()) : null;
        if (latest && latest !== mine) { newer = true; reloadIfFree(); }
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
