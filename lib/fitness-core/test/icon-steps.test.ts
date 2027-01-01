import { describe, expect, it } from 'vitest';
import { inAppName, phoneWords, placeOf } from '../../../artifacts/mobile/src/lib/icon-steps';

const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const android = 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko)';

describe('which steps add the app icon', () => {
  it('follows where Safari keeps Share', () => {
    expect(placeOf(`${iphone} Version/27.1 Mobile/15E148 Safari/604.1`, 'iphone')).toBe('safari-lines');
    expect(placeOf(`${iphone} Version/26.2 Mobile/15E148 Safari/604.1`, 'iphone')).toBe('safari-dots');
    expect(placeOf(`${iphone} Version/18.6 Mobile/15E148 Safari/604.1`, 'iphone')).toBe('safari-share');
    expect(placeOf(`${iphone} CriOS/143.0.1 Mobile/15E148 Safari/604.1`, 'iphone')).toBe('iphone-other');
  });
  it('knows pages opened inside another app', () => {
    expect(placeOf(`${iphone} Mobile/15E148 Instagram 400.0`, 'iphone')).toBe('in-app-iphone');
    expect(placeOf(`${iphone} Mobile/15E148`, 'iphone')).toBe('in-app-iphone');
    expect(placeOf('Mozilla/5.0 (Linux; Android 15; SM-S921U; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 400.0', 'android')).toBe('in-app-android');
    expect(inAppName(`${iphone} Mobile/15E148 Instagram 400.0`)).toBe('Instagram');
    expect(inAppName(`${iphone} Mobile/15E148`)).toBeNull();
  });
  it('knows Android browsers', () => {
    expect(placeOf(`${android} Chrome/143.0.0.0 Mobile Safari/537.36`, 'android')).toBe('android');
    expect(placeOf(`${android} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 'android')).toBe('samsung');
  });
  it("names the phone's buttons in the phone's language", () => {
    expect(phoneWords('ru-RU').share).toBe('Поделиться');
    expect(phoneWords('en-US').share).toBe('Share');
    expect(phoneWords('uk-UA').share).toBe('Share');
  });
});
