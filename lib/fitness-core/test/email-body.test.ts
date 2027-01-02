import { describe, expect, it } from 'vitest';
import { emailLinks, emailProblems, renderEmail } from '../src/members/email-body';

const make = (body: string, more: Partial<Parameters<typeof renderEmail>[0]> = {}, link?: (i: number, u: string) => string) =>
  renderEmail({ subject: 'Hi {name}', body, name: 'Anna Maria Starr', lang: 'en', ...more }, { unsubscribe: 'https://x.test/u/1', link });

describe('emails written in the console', () => {
  it('fills in the first name, in the subject too', () => {
    const m = make('Hi {name}!');
    expect(m.subject).toBe('Hi Anna');
    expect(m.html).toContain('<p style="margin:0 0 16px">Hi Anna!</p>');
    expect(m.text).toContain('Hi Anna!');
  });
  it('turns marks into paragraphs, bold, lists, links and a button', () => {
    const m = make('One **two**\nthree\n\nSteps:\n1. Open [this](https://a.test/x?l=en&b=1)\n2. Done\n\n[[Start]](https://a.test/go)');
    expect(m.html).toContain('One <b>two</b><br>three');
    expect(m.html).toMatch(/<p[^>]*>Steps:<\/p><ol[^>]*><li[^>]*>Open <a href="https:\/\/a\.test\/x\?l=en&amp;b=1"/);
    expect(m.html).toMatch(/background:#FF6A2B[^>]*>Start<\/a>/);
    expect(m.text).toContain('1. Open this: https://a.test/x?l=en&b=1\n2. Done');
    expect(m.text).toContain('Start: https://a.test/go');
  });
  it('gives each link its place, the same as emailLinks', () => {
    const body = '[a](https://a.test/1) and [b](https://a.test/2)\n\n[[c]](https://a.test/3)';
    const seen: [number, string][] = [];
    make(body, {}, (i, u) => { seen.push([i, u]); return `https://c.test/${i}`; });
    expect(seen.map((s) => s[1])).toEqual(emailLinks(body));
    expect(seen.map((s) => s[0])).toEqual([0, 1, 2]);
  });
  it('never lets writing or a name become HTML, and links only to https', () => {
    const m = make('<script>x</script> {name} [bad](javascript:alert(1))', { name: '<img> Starr' });
    expect(m.html).not.toContain('<script>'); expect(m.html).not.toContain('<img>'); expect(m.html).not.toContain('href="javascript');
  });
  it('always ends with our address and a way out, in the email\'s language', () => {
    const ru = make('Привет, {name}!', { lang: 'ru' });
    for (const s of [ru.html, ru.text]) { expect(s).toContain('8903 Glades Rd'); expect(s).toContain('Отписаться'); expect(s).toContain('https://x.test/u/1'); }
  });
  it('says what is wrong before anything is sent', () => {
    expect(emailProblems('Hi {name}', 'See [this](https://a.test)')).toEqual([]);
    expect(emailProblems('', '')).toHaveLength(2);
    expect(emailProblems('Hi', '[this](a.test)')[0]).toMatch(/not complete/);
    expect(emailProblems('Hi', 'Hi {first_name}')[0]).toMatch(/\{first_name\}/);
  });
  it('greets someone without a name, and says how we know them', () => {
    const m = renderEmail({ subject: 'Hello {name}', body: 'Hi {name}!', name: '', lang: 'en', known: true }, { unsubscribe: 'https://x.co/u' });
    expect(m.text).toMatch(/^Hi!\n/); expect(m.text).toContain('trained with us');
    expect(renderEmail({ subject: 'x', body: 'Привет, {name}!', name: '', lang: 'ru' }, { unsubscribe: 'https://x.co/u' }).text).toMatch(/^Привет!\n/);
  });
});
