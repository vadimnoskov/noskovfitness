/**
 * The app's icon on the phone's screen (decision 0079, before that 0049). In a phone's browser, Today has a banner with
 * "Show me how" until someone says they've done it. Never in the app opened from the icon, on a computer, or in the store
 * builds.
 */
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Its own key: the offer before this one counted as answered when someone only looked at the steps. */
const KEY = 'nf.iconBanner';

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

/** They say the icon is there, or the phone told us it was added: no more banner in this browser. */
export const iconDone = () => AsyncStorage.setItem(KEY, 'done').catch(() => undefined);

/** The banner on Today: shown from the first visit until done. */
export function useIconBanner(): { show: boolean; done: () => void } {
  const [show, setShow] = useState(false);
  const check = useCallback(() => {
    if (canAddIcon()) void AsyncStorage.getItem(KEY).then((v) => setShow(v !== 'done')).catch(() => setShow(true));
  }, []);
  // Each time Today comes back into view: the icon may have been added on the steps screen.
  useFocusEffect(check);
  return { show, done: () => { setShow(false); void iconDone(); } };
}

/** Chrome and Samsung Internet on Android can add the icon themselves, after one tap. public/index.html keeps their offer. */
type Install = { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
const held = () => (Platform.OS === 'web' && typeof window !== 'undefined' ? (window as unknown as { nfInstall?: Install | null }).nfInstall ?? null : null);
export function useInstall(): { can: boolean; install: () => Promise<boolean> } {
  const [can, setCan] = useState(() => !!held());
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const on = () => setCan(!!held());
    window.addEventListener('nf-install', on);
    return () => window.removeEventListener('nf-install', on);
  }, []);
  return {
    can,
    install: async () => {
      const e = held();
      if (!e) return false;
      // The browser lets each offer be used once.
      (window as unknown as { nfInstall?: Install | null }).nfInstall = null;
      setCan(false);
      await e.prompt();
      const ok = (await e.userChoice).outcome === 'accepted';
      if (ok) await iconDone();
      return ok;
    },
  };
}
