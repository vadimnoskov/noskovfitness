/**
 * Which workout clock someone wants (decision 0058): "videos" (default for everyone) shows Olga's demo clips on the
 * clock (See how before the start, Now / Next cards while it runs); "simple" is the same clock without any videos.
 * A choice on this phone (Profile › Display), like night colors.
 */
import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ClockStyle = 'videos' | 'simple';
const KEY = 'nf.clockStyle';
const listeners = new Set<(s: ClockStyle) => void>();
let cached: ClockStyle | null = null;

export function useClockStyle(): [ClockStyle, (s: ClockStyle) => void] {
  const [style, setStyle] = useState<ClockStyle>(cached ?? 'videos');
  useEffect(() => {
    listeners.add(setStyle);
    if (cached === null) AsyncStorage.getItem(KEY).then((v) => { cached = v === 'simple' ? 'simple' : 'videos'; listeners.forEach((l) => l(cached!)); });
    return () => { listeners.delete(setStyle); };
  }, []);
  const choose = (s: ClockStyle) => { cached = s; listeners.forEach((l) => l(s)); void AsyncStorage.setItem(KEY, s); };
  return [style, choose];
}
