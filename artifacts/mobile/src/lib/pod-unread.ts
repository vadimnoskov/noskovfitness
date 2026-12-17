/**
 * The Pod and Coach tab badges. Pod: how much is new in the pod since you last opened it (by your setting in Profile). Checked when
 * the app comes to the front, when you switch tabs, and every minute while it's open; opening the Pod clears it.
 * Coach: answers from the coach not opened yet; opening Coach clears it.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import type { PodNotify } from '@workspace/api-zod';
import { api } from './api';

let state: { count: number; coach: number; notify: PodNotify | null; shareBests: boolean | null } = { count: 0, coach: 0, notify: null, shareBests: null };
const listeners = new Set<() => void>();
const set = (next: Partial<typeof state>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };

export async function refreshPodUnread() {
  try { set(await api.podUnread()); } catch { /* offline or signed out: keep the last count */ }
}
/** Opening the Pod marks everything seen on the server; the badge goes at once. */
export const clearPodUnread = () => set({ count: 0 });
/** Opening Coach marks the coach's answers read on the server; its badge goes at once. */
export const clearCoachUnread = () => set({ coach: 0 });
export async function setPodNotify(notify: PodNotify) { set({ notify }); set(await api.podSettings({ notify })); }
export async function setShareBests(shareBests: boolean) { set({ shareBests }); set(await api.podSettings({ shareBests })); }

export function usePodUnread() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}

/** Keeps the badge fresh while signed in. */
export function usePodUnreadPolling(enabled: boolean, path: string) {
  useEffect(() => {
    if (!enabled) return;
    void refreshPodUnread();
    const t = setInterval(() => { if (AppState.currentState === 'active') void refreshPodUnread(); }, 60000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void refreshPodUnread(); });
    return () => { clearInterval(t); sub.remove(); };
  }, [enabled]);
  // Switching tabs re-checks (not on the Pod itself, which clears it).
  useEffect(() => { if (enabled && !path.startsWith('/pod') && !path.startsWith('/coach')) void refreshPodUnread(); }, [enabled, path]);
}
