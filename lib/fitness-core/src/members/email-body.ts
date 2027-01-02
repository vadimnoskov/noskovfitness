/**
 * The emails we write in the console (decision 0081): plain writing with a few marks, turned into an email's HTML and its
 * plain-text twin. The console's preview and the server use this same file, so what you see is what goes out.
 *
 *   a blank line starts a new paragraph        **bold**
 *   [words](https://…)   a link                [[Words]](https://…)   alone on a line: an orange button
 *   "- " and "1. "       lists                 {name}   the person's first name
 */
export type EmailLang = 'en' | 'ru';
export interface EmailLinks {
  /** The address a link opens with, given its place in the email and where it leads (the server counts clicks). Default: the address itself. */
  link?: (index: number, url: string) => string;
  unsubscribe: string;
}
export interface RenderedEmail { subject: string; html: string; text: string }

/** Required in every marketing email (CAN-SPAM): a real postal address. */
export const MAIL_ADDRESS = 'Noskov Fitness, 8903 Glades Rd, Ste A8 #2571, Boca Raton, FL 33434';
const FOOTER = {
  en: { why: 'You get this because you signed up with Noskov Fitness.', known: 'You get this because you trained with us or asked us about training.', stop: 'Unsubscribe' },
  ru: { why: 'Вы получили это письмо, потому что записались в Noskov Fitness.', known: 'Вы получили это письмо, потому что тренировались с нами или интересовались тренировками.', stop: 'Отписаться' },
};

const LINK = /\[\[([^\[\]\n]+)\]\]\((https:\/\/[^\s()]+)\)|\[([^\[\]\n]+)\]\((https:\/\/[^\s()]+)\)/g;
/** Every link's address, in order. Click links carry this place, never an address, so nobody can use ours to lead elsewhere. */
export const emailLinks = (body: string): string[] => [...body.matchAll(LINK)].map((m) => (m[2] ?? m[4])!);

export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? '';
/** Old lists have people without a name: "Hi {name}!" becomes "Hi!". */
const named = (s: string, name: string) => { const n = firstNameOf(name); return n ? s.replace(/\{name\}/g, () => n) : s.replace(/,?[ \t]*\{name\}/g, ''); };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** What would go wrong if this were sent: shown in the console, and the server refuses to schedule it. */
export function emailProblems(subject: string, body: string): string[] {
  const out: string[] = [];
  if (!subject.trim()) out.push('Write a subject.');
  if (!body.trim()) out.push('Write the email.');
  const rest = body.replace(LINK, '');
  if (/\]\s*\(/.test(rest)) out.push('A link is not complete. It needs [words](https://address), with nothing between the brackets.');
  const marks = `${subject} ${rest}`.match(/\{[^{}\n]*\}/g)?.filter((m) => m !== '{name}') ?? [];
  if (marks.length) out.push(`${marks[0]} isn't known. Only {name} is filled in.`);
  return out;
}

export function renderEmail(m: { subject: string; body: string; name: string; lang: EmailLang; /** Not in the app: someone we know from before. */ known?: boolean }, links: EmailLinks): RenderedEmail {
  let n = 0;
  const at = (url: string) => { const i = n++; return links.link ? links.link(i, url) : url; };
  const html: string[] = [], text: string[] = [];
  /** One stretch of writing, both ways. Links are taken out first so their addresses are never read as marks. */
  const inline = (s: string): [string, string] => {
    let h = '', t = '', from = 0;
    const words = (x: string) => { const y = named(x, m.name); h += esc(y).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); t += y.replace(/\*\*(.+?)\*\*/g, '$1'); };
    for (const x of s.matchAll(LINK)) {
      words(s.slice(from, x.index)); from = x.index + x[0].length;
      const label = named((x[1] ?? x[3])!, m.name), url = at((x[2] ?? x[4])!);
      h += x[1]
        ? `<a href="${esc(url)}" style="display:inline-block;background:#FF6A2B;color:#1A1A1A;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:26px">${esc(label)}</a>`
        : `<a href="${esc(url)}" style="color:#2F5D62">${esc(label)}</a>`;
      t += `${label}: ${url}`;
    }
    words(s.slice(from));
    return [h, t];
  };
  const P = 'margin:0 0 16px';
  for (const block of m.body.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)) {
    // A paragraph can lead straight into a list ("Two things:" and then "- one"), so lines are grouped by kind.
    const groups: { kind: 'p' | 'ul' | 'ol'; lines: string[] }[] = [];
    for (const line of block.split('\n').map((l) => l.trim())) {
      const kind = /^[-•]\s+/.test(line) ? 'ul' : /^\d{1,2}[.)]\s+/.test(line) ? 'ol' : 'p';
      const g = groups.at(-1);
      if (g?.kind === kind) g.lines.push(line); else groups.push({ kind, lines: [line] });
    }
    for (const g of groups) {
      if (g.kind === 'p') {
        const done = g.lines.map(inline);
        html.push(`<p style="${P}">${done.map((d) => d[0]).join('<br>')}</p>`); text.push(done.map((d) => d[1]).join('\n'));
      } else {
        const done = g.lines.map((l) => inline(l.replace(/^([-•]|\d{1,2}[.)])\s+/, '')));
        html.push(`<${g.kind} style="${P};padding-left:22px">${done.map((d) => `<li style="margin:0 0 6px">${d[0]}</li>`).join('')}</${g.kind}>`);
        text.push(done.map((d, i) => `${g.kind === 'ol' ? `${i + 1}.` : '-'} ${d[1]}`).join('\n'));
      }
    }
  }
  const f = FOOTER[m.lang], why = m.known ? f.known : f.why, subject = named(m.subject, m.name).replace(/\s+/g, ' ').trim();
  return {
    subject,
    html: `<!doctype html><html lang="${m.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head><body style="margin:0;background:#FFFFFF"><div style="max-width:560px;margin:0 auto;padding:24px 20px;font:17px/1.55 -apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1A1A1A">${html.join('')}<p style="margin:28px 0 0;padding-top:14px;border-top:1px solid #E7E1D8;font-size:13px;color:#5C5650">${esc(why)}<br>${esc(MAIL_ADDRESS)}<br><a href="${esc(links.unsubscribe)}" style="color:#5C5650">${f.stop}</a></p></div></body></html>`,
    text: `${text.join('\n\n')}\n\n--\n${why}\n${MAIL_ADDRESS}\n${f.stop}: ${links.unsubscribe}\n`,
  };
}
