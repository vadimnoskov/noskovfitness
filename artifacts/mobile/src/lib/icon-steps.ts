/**
 * Which steps someone needs to put the app's icon on their phone's screen (decision 0079): it depends on the browser.
 * Pure code, tested in lib/fitness-core/test/icon-steps.test.ts.
 */
import { browserName } from './activity-rules';

/** in-app: a page opened inside Instagram, Facebook and so on, where the icon can't be added. */
export type Place =
  | 'in-app-iphone' | 'in-app-android'
  /** Safari from 2026 on hides Share: behind three lines (27) or three dots (26). Before that Share is in the bar. */
  | 'safari-lines' | 'safari-dots' | 'safari-share'
  /** Chrome and other browsers on an iPhone: Share next to the address. */
  | 'iphone-other' | 'samsung' | 'android';

export function placeOf(ua: string, kind: 'iphone' | 'android'): Place {
  const name = browserName(ua);
  const inApp = ['Instagram', 'Facebook', 'WhatsApp'].includes(name) || /GSA\/|; wv\)|Messenger|TikTok|musical_ly/.test(ua);
  if (kind === 'android') return inApp ? 'in-app-android' : name.startsWith('Samsung') ? 'samsung' : 'android';
  // A page inside another iPhone app doesn't call itself Safari.
  if (inApp || !/Safari\//.test(ua)) return 'in-app-iphone';
  const safari = name.match(/^Safari (\d+)$/);
  if (!safari) return 'iphone-other';
  const v = Number(safari[1]);
  return v >= 27 ? 'safari-lines' : v === 26 ? 'safari-dots' : 'safari-share';
}

/** The app the page is open in, to name it: "Instagram", or null when we can't tell. */
export const inAppName = (ua: string): string | null => { const n = browserName(ua); return ['Instagram', 'Facebook', 'WhatsApp'].includes(n) ? n : null; };

/**
 * The words on the phone's own buttons. They follow the phone's language, not the app's: many people read the app in
 * Russian on a phone set to English.
 */
export function phoneWords(phoneLang: string) {
  return /^ru\b/i.test(phoneLang)
    ? { share: 'Поделиться', addIphone: 'На экран «Домой»', add: 'Добавить', more: 'Ещё', addAndroid: 'Добавить на главный экран', install: 'Установить', addPage: 'Добавить страницу в', home: 'Главный экран' }
    : { share: 'Share', addIphone: 'Add to Home Screen', add: 'Add', more: 'View More', addAndroid: 'Add to Home screen', install: 'Install', addPage: 'Add page to', home: 'Home screen' };
}
