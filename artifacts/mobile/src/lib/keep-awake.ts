/**
 * Keeps the screen on while a screen is open (decision 0016). Like expo-keep-awake's hook, but quiet when the screen
 * closes before the lock was granted (the web build otherwise logs "wake lock has not activated yet").
 */
import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

let next = 0;
export function useScreenOn() {
  useEffect(() => {
    const tag = `nf-${++next}`;
    const on = activateKeepAwakeAsync(tag).then(() => true, () => false);
    return () => { void on.then((ok) => (ok ? deactivateKeepAwake(tag).catch(() => undefined) : undefined)); };
  }, []);
}
