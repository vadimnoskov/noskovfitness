import { describe, expect, it } from 'vitest';
import { activeMs, browserName, ownWords, repeatTaps, screenName, tapsAllowed } from '../../../artifacts/mobile/src/lib/activity-rules';

describe('the activity recorder in the app', () => {
  it('names browsers, also the ones inside other apps', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
    expect(browserName(`${iphone} Version/26.1 Mobile/15E148 Safari/604.1`)).toBe('Safari 26');
    expect(browserName(`${iphone} CriOS/143.0.1 Mobile/15E148 Safari/604.1`)).toBe('Chrome 143');
    expect(browserName(`${iphone} Mobile/15E148 Instagram 400.0`)).toBe('Instagram');
    expect(browserName('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36')).toBe('Samsung Internet 28');
    expect(browserName(`${iphone} Mobile/15E148`)).toBe('Other');
  });
  it('names screens without ids', () => {
    expect(screenName(['(tabs)'])).toBe('/');
    expect(screenName(['(tabs)', 'pod'])).toBe('/pod');
    expect(screenName(['workout', '[id]'])).toBe('/workout/:id');
  });
  it("sends a button's words only when they are the app's own, in English", () => {
    const ru = { 'Not now': 'Не сейчас', Save: 'Сохранить' };
    expect(ownWords('Не сейчас', ru)).toBe('Not now');
    expect(ownWords(' Save ', ru)).toBe('Save');
    expect(ownWords('Anna Petrova', ru)).toBeNull();
    expect(ownWords('constructor', ru)).toBeNull();
  });
  it('keeps no taps on the food and first-run screens', () => {
    for (const s of ['/journal', '/journal-settings', '/balance', '/intake']) expect(tapsAllowed(s)).toBe(false);
    expect(tapsAllowed('/')).toBe(true);
  });
  it("doesn't count a screen left lying open, except the workout clock", () => {
    const hour = 3600000;
    expect(activeMs(0, 60000, hour, '/')).toBe(360000);
    expect(activeMs(0, 60000, hour, '/session')).toBe(hour);
  });
  it('sees three quick taps on one button', () => {
    let last = repeatTaps(null, 'Save', 0);
    last = repeatTaps(last, 'Save', 300); last = repeatTaps(last, 'Save', 600);
    expect(last.n).toBe(3);
    expect(repeatTaps(last, 'Save', 5000).n).toBe(1);
    expect(repeatTaps(last, 'Not now', 700).n).toBe(1);
  });
});
