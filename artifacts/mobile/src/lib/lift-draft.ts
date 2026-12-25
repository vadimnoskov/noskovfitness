/**
 * The heavy day in progress, kept on the phone: a long rest is when people open other apps, and the browser may drop the
 * page. Going back to the timer within four hours of the last set picks it up; saving the result clears it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LiftSet } from '@workspace/api-zod';

/** A set as the clock keeps it: `at` is when it was tapped (ms). The rests are worked out from these. */
export type TimedSet = Omit<LiftSet, 'restSec'> & { at: number };
/** `warm`: warming up to the next heavy set. `clockStart`: when set 1 starts, for a lift on the clock. */
export type LiftDraft = { sets: TimedSet[]; load: string; reps: number; warm: boolean; clockStart: number | null };

const KEEP_MS = 4 * 3600 * 1000;
type Who = { athleteId: string; date: string; workoutId: string };
const keyOf = (t: Who) => `nf.lift.${t.athleteId}.${t.date}.${t.workoutId}`;

export async function loadDraft(t: Who): Promise<LiftDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(keyOf(t));
    if (!raw) return null;
    const d = JSON.parse(raw) as LiftDraft;
    const last = Math.max(d.clockStart ?? 0, ...d.sets.map((s) => s.at));
    if (Date.now() - last < KEEP_MS) return d;
    await AsyncStorage.removeItem(keyOf(t));
  } catch { /* unreadable: start fresh */ }
  return null;
}
export const saveDraft = (t: Who, d: LiftDraft) => { void AsyncStorage.setItem(keyOf(t), JSON.stringify(d)).catch(() => undefined); };
export const clearDraft = (t: Who) => { void AsyncStorage.removeItem(keyOf(t)).catch(() => undefined); };
