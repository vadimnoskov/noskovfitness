/**
 * The app's icon on the phone's screen (decisions 0079 and 0083). In a browser, Today has one banner with "Show me how"
 * until the person has opened the app from the icon. Never in the app opened from the icon or in the store builds.
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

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
      return (await e.userChoice).outcome === 'accepted';
    },
  };
}
