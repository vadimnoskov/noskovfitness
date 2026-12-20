/**
 * Short beeps for the workout clock's start countdown: a short beep on 3, 2 and 1, a longer, higher one on "Go", and a
 * lower, softer one when a Tabata rest starts.
 * Web: generated with the Web Audio API (no sound files). Browsers only allow sound after a tap, so `unlockSound()` is
 * called from the Start button. Native builds vibrate instead until we add a sound library with the TestFlight build.
 */
import { Platform, Vibration } from 'react-native';

type Ctx = { currentTime: number; destination: unknown; state: string; resume: () => Promise<void>; createOscillator: () => any; createGain: () => any };
let ctx: Ctx | null = null;

export function unlockSound() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const AC = (window as any).AudioContext ?? (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = ctx ?? new AC();
  if (ctx!.state === 'suspended') void ctx!.resume().catch(() => undefined);
}

export function beep(kind: 'tick' | 'go' | 'rest') {
  if (Platform.OS !== 'web') { Vibration.vibrate(kind === 'go' ? 400 : kind === 'rest' ? [0, 150, 100, 150] : 60); return; }
  if (!ctx) return;
  const now = ctx.currentTime;
  const len = kind === 'tick' ? 0.15 : 0.6;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = kind === 'go' ? 'square' : 'sine';
  osc.frequency.value = kind === 'go' ? 1320 : kind === 'rest' ? 520 : 880;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(kind === 'go' ? 0.35 : kind === 'rest' ? 0.3 : 0.25, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + len);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(now); osc.stop(now + len + 0.05);
}
