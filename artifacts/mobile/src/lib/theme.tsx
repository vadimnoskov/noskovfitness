/**
 * Brand colors (cream, orange, teal) and night colors. Night colors are on by default: a black background in the
 * evening (7 PM to 6 AM, phone time) with softer colors (decision 0016). Profile can switch to always day or always night.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type NightMode = 'auto' | 'day' | 'night';

const day = {
  bg: '#F7F4EF', card: '#FFFFFF', ink: '#1A1A1A', mute: '#5C5650', line: '#E7E1D8', sand: '#EEEAE3',
  accent: '#FF6A2B', accentInk: '#1A1A1A', accentSoft: '#FFE3D6', accentSoftInk: '#8A2E07',
  teal: '#2F5D62', tealBtn: '#2F5D62', tealSoft: '#E3ECEC', tealInk: '#1F4246', danger: '#B3261E',
};
const night: typeof day = {
  bg: '#0B0B0B', card: '#171615', ink: '#E6E0D6', mute: '#9C948A', line: '#2E2B28', sand: '#22201E',
  accent: '#D9733F', accentInk: '#1A1A1A', accentSoft: '#3A1E10', accentSoftInk: '#FFC3A6',
  teal: '#86B7BA', tealBtn: '#2E5559', tealSoft: '#1E3437', tealInk: '#BFD8D6', danger: '#F2B8B5',
};
export type Colors = typeof day;

const latinFonts = { display: 'PlayfairDisplay_700Bold', body: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
// DM Sans has no Cyrillic letters, so Russian uses Manrope (a close match that has them); Playfair has both (decision 0038).
const cyrillicFonts: typeof latinFonts = { display: 'PlayfairDisplay_700Bold', body: 'Manrope_400Regular', medium: 'Manrope_500Medium', bold: 'Manrope_700Bold' };
/** The app's fonts. Read at render time, so switching the language switches them on the next render. */
export const fonts = { ...latinFonts };
export function setFontsFor(lang: 'en' | 'ru') { Object.assign(fonts, lang === 'ru' ? cyrillicFonts : latinFonts); }

const isEvening = (d = new Date()) => d.getHours() >= 19 || d.getHours() < 6;

type Theme = { c: Colors; dark: boolean; mode: NightMode; setMode: (m: NightMode) => void };
const ThemeContext = createContext<Theme>({ c: day, dark: false, mode: 'auto', setMode: () => {} });
const KEY = 'nf.nightMode';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<NightMode>('auto');
  const [evening, setEvening] = useState(isEvening());
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v === 'day' || v === 'night' || v === 'auto') setModeState(v); }); }, []);
  // Re-check the clock every minute so the colors change on their own at 7 PM and 6 AM.
  useEffect(() => { const t = setInterval(() => setEvening(isEvening()), 60_000); return () => clearInterval(t); }, []);
  const value = useMemo<Theme>(() => {
    const dark = mode === 'night' || (mode === 'auto' && evening);
    return { c: dark ? night : day, dark, mode, setMode: (m) => { setModeState(m); AsyncStorage.setItem(KEY, m); } };
  }, [mode, evening]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
