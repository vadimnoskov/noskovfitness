/**
 * Phone app only (TestFlight, App Store): picks up screens published over the air (decision 0064). It looks for an update
 * when the app opens and each time it comes back to the front, downloads it quietly, and switches to it the next time the
 * person comes back, never on a screen where they may be typing or timing. The web version has its own (web-update.ts).
 */
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';

const BUSY = new Set(['log', 'session', 'join', 'login', 'intake', 'delete-account']);
const live = Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;

export function useAppUpdates(screen: string | undefined) {
  const at = useRef(screen);
  at.current = screen;
  useEffect(() => {
    if (!live) return;
    let ready = false, looking = false;
    const look = async () => {
      if (looking || ready) return;
      looking = true;
      try { if ((await Updates.checkForUpdateAsync()).isAvailable) ready = (await Updates.fetchUpdateAsync()).isNew; }
      catch { /* offline: next time */ } finally { looking = false; }
    };
    void look();
    let away = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') away = true;
      if (s !== 'active' || !away) return;
      away = false;
      if (ready && !BUSY.has(at.current ?? '')) void Updates.reloadAsync().catch(() => undefined);
      else void look();
    });
    return () => sub.remove();
  }, []);
}

/** When the screens in use were published, to tell versions apart while testing. Null on the web and in development. */
export const updatePublishedAt = (): Date | null => (live ? Updates.createdAt : null);
