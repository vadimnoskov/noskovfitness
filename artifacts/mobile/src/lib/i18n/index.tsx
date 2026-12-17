/**
 * The app's language (decision 0038): English or Russian. English text is the key; ru.ts holds the Russian. A missing
 * Russian line shows the English, so nothing breaks while a screen is half translated. Movement names, benchmark
 * names, workout lines ("21-15-9 reps, for time, of:") and lb stay English, as in any gym.
 *
 * The choice is saved on the server (it follows the person to any phone) and on this phone (for the sign-in screen
 * and the first moments of a start). Before anyone picks, the phone's own language decides.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ru, ruPlural } from './ru';
import { setFontsFor } from '../theme';

export type Lang = 'en' | 'ru';
type Vars = Record<string, string | number>;
const KEY = 'nf.lang';
let current: Lang = 'en';
/** The language for code outside React (the API client sends it so server messages match). */
export const currentLang = () => current;

function deviceLang(): Lang {
  try {
    const loc = (typeof navigator !== 'undefined' && (navigator as { language?: string }).language) || Intl.DateTimeFormat().resolvedOptions().locale || '';
    return /^(ru|uk|be|kk)\b/i.test(loc) ? 'ru' : 'en';
  } catch { return 'en'; }
}

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : text);

/** Translate one line. "{name}" in the text is filled from vars. */
export function translate(lang: Lang, en: string, vars?: Vars): string {
  return fill(lang === 'ru' ? ru[en] ?? en : en, vars);
}

/** Russian plural form for n: 1 книга, 2 книги, 5 книг (one, few, many). */
export function ruForm(n: number): 0 | 1 | 2 {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return 2;
  if (b === 1) return 0;
  if (b >= 2 && b <= 4) return 1;
  return 2;
}

/** "3 people": the count and the word, in the language. `one`/`many` are the English words (they key the Russian forms). */
export function plural(lang: Lang, n: number, one: string, many: string): string {
  if (lang === 'ru') { const f = ruPlural[one]; if (f) return `${n} ${f[ruForm(n)]}`; }
  return `${n} ${n === 1 ? one : many}`;
}

type I18n = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (en: string, vars?: Vars) => string;
  /** n and the word: tp(3, 'person', 'people') → "3 people" / "3 человека". */
  tp: (n: number, one: string, many: string) => string;
  /** The locale for dates: 'en-US' or 'ru-RU'. */
  locale: string;
};
const Ctx = createContext<I18n>({ lang: 'en', setLang: () => {}, t: (s, v) => fill(s, v), tp: (n, o, m) => `${n} ${n === 1 ? o : m}`, locale: 'en-US' });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setState] = useState<Lang>(() => { current = deviceLang(); setFontsFor(current); return current; });
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => { if (v === 'en' || v === 'ru') { current = v; setFontsFor(v); setState(v); } }); }, []);
  const setLang = useCallback((l: Lang) => { current = l; setFontsFor(l); setState(l); void AsyncStorage.setItem(KEY, l); }, []);
  const value = useMemo<I18n>(() => ({
    lang, setLang, locale: lang === 'ru' ? 'ru-RU' : 'en-US',
    t: (en, vars) => translate(lang, en, vars),
    tp: (n, one, many) => plural(lang, n, one, many),
  }), [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
