/** What the activity recorder decides (decision 0074). Pure code, tested in lib/fitness-core/test/activity-app.test.ts. */

/** "Safari 26", "Instagram": the browser someone uses, from the line every browser sends about itself. */
export function browserName(ua: string): string {
  // Pages opened inside another app: these keep sign-ins and Home Screen icons apart from the real browser.
  if (/Instagram/.test(ua)) return 'Instagram';
  if (/FBAN|FBAV/.test(ua)) return 'Facebook';
  if (/WhatsApp/.test(ua)) return 'WhatsApp';
  for (const [name, re] of [['Edge', /Edg(?:iOS|A)?\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Yandex', /YaBrowser\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)[\d.]* .*Safari/]] as [string, RegExp][]) {
    const m = ua.match(re);
    if (m) return `${name} ${m[1]}`;
  }
  return 'Other';
}

/** The screen's name from the router's parts: ['(tabs)'] → "/", ['workout', '[id]'] → "/workout/:id". */
export const screenName = (segments: readonly string[]) => `/${segments.filter((s) => !/^\(.*\)$/.test(s) && s !== 'index').map((s) => (/^\[/.test(s) ? ':id' : s)).join('/')}`;

/** Food and the first-run questions: what is tapped there would say what someone eats or how they are, so no taps are kept. */
const PRIVATE = /^\/(journal|journal-settings|balance|intake)(\/|$)/;
export const tapsAllowed = (screen: string) => !PRIVATE.test(screen);

/**
 * The English line in the code behind a button's words, or null when the words aren't the app's own (a name, a movement,
 * something a coach wrote): those are never sent.
 */
export function ownWords(shown: string, ru: Record<string, string>): string | null {
  const text = shown.trim();
  if (!text) return null;
  if (Object.hasOwn(ru, text)) return text;
  return Object.keys(ru).find((en) => ru[en] === text) ?? null;
}

/** Time without a touch after which a screen left open no longer counts as in use. The workout clock always counts. */
export const IDLE_MS = 5 * 60 * 1000;
export const activeMs = (since: number, lastTouch: number, now: number, screen: string) =>
  Math.max(0, (screen === '/session' ? now : Math.min(now, lastTouch + IDLE_MS)) - since);

/** Three quick taps on the same button: it looked like nothing happened. */
export function repeatTaps(last: { label: string; at: number; n: number } | null, label: string, now: number) {
  return last && last.label === label && now - last.at < 1000 ? { label, at: now, n: last.n + 1 } : { label, at: now, n: 1 };
}
