/**
 * Keeps the screen on while a screen is open (decision 0016). Native: expo-keep-awake. Web: the browser's Wake Lock,
 * asked for again whenever the page comes back to the front and on every tap (browsers drop it when you switch apps,
 * and some only grant it after a tap). Returns false when the browser can't keep the screen on, so the screen can say so.
 */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

let next = 0;
export function useScreenOn(): boolean {
  const [ok, setOk] = useState(true);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      const wl = (navigator as any).wakeLock;
      if (!wl?.request) { setOk(false); return; }
      let lock: { released: boolean; release: () => Promise<void> } | null = null;
      let gone = false;
      const ask = async () => {
        if (gone || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
        try { lock = await wl.request('screen'); setOk(true); } catch { setOk(false); }
      };
      void ask();
      const onVisible = () => { void ask(); };
      document.addEventListener('visibilitychange', onVisible);
      document.addEventListener('pointerdown', onVisible);
      return () => {
        gone = true;
        document.removeEventListener('visibilitychange', onVisible);
        document.removeEventListener('pointerdown', onVisible);
        void lock?.release().catch(() => undefined);
      };
    }
    const tag = `nf-${++next}`;
    const on = activateKeepAwakeAsync(tag).then(() => true, () => false);
    return () => { void on.then((s) => (s ? deactivateKeepAwake(tag).catch(() => undefined) : undefined)); };
  }, []);
  return ok;
}
