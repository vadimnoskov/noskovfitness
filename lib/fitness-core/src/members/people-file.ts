/**
 * Bringing in a list of people (decision 0082): reads a CSV file from GoHighLevel, gym software or a spreadsheet, guesses
 * which column is which, and sorts out the rows that can't be used. Runs in the browser, so the file itself never leaves
 * the coach's computer; only the people do.
 */
import { cleanPhone } from './offer';

export interface PeopleTable { headers: string[]; rows: string[][] }
export type PeopleColumn = 'email' | 'name' | 'first' | 'last' | 'phone' | 'no';
/** The place of each column in the file; -1 = not there. */
export type PeopleColumns = Record<PeopleColumn, number>;
export interface FilePerson { email: string; name: string; phone: string }
export interface SortedPeople { people: FilePerson[]; noEmail: number; badEmail: number; twice: number; /** Addresses the file itself marks as unsubscribed. */ no: string[] }

/** Excel on Windows still saves old encodings; a file that isn't UTF-8 is read as Cyrillic or Western by what it looks like. */
export function decodeFile(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch {
    const ru = new TextDecoder('windows-1251').decode(bytes);
    return /[а-яё]{3}/i.test(ru) ? ru : new TextDecoder('windows-1252').decode(bytes);
  }
}

export function parsePeopleFile(text: string): PeopleTable {
  const s = text.replace(/^\uFEFF/, ''), top = s.slice(0, s.search(/\r?\n|$/));
  const sep = [',', ';', '\t'].map((c) => [c, top.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const all: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; }, endRow = () => { endCell(); if (row.some(Boolean)) all.push(row); row = []; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  endRow();
  // No heading row: the first line already holds an address.
  if (all[0]?.some((c) => cleanEmail(c))) return { headers: all[0].map((_, i) => `Column ${i + 1}`), rows: all };
  return { headers: all[0] ?? [], rows: all.slice(1) };
}

const NAMES: [PeopleColumn, RegExp][] = [
  ['email', /^(e-?mail( address)?|primary e-?mail|contact e-?mail|эл\.? ?почта|почта|имейл)$/i],
  ['first', /^(first ?name|first|given name|имя)$/i], ['last', /^(last ?name|last|surname|family name|фамилия)$/i],
  ['name', /^(full ?name|name|contact name|client( name)?|member( name)?|customer( name)?|фио)$/i],
  ['phone', /^(phone( number)?|mobile( phone| number)?|cell( phone)?|primary phone|телефон)$/i],
  ['no', /^(unsubscribed?|opt(ed)?[- ]?out|dnd|email dnd|do not (contact|email|disturb)|email opt[- ]?out|bounced?)$/i],
];
export function guessColumns(t: PeopleTable): PeopleColumns {
  const c: PeopleColumns = { email: -1, name: -1, first: -1, last: -1, phone: -1, no: -1 };
  for (const [k, re] of NAMES) c[k] = t.headers.findIndex((h) => re.test(h.replace(/_/g, ' ').trim()));
  if (c.email < 0) c.email = t.headers.findIndex((h, i) => /e-?mail/i.test(h) && t.rows.some((r) => cleanEmail(r[i] ?? '')));
  if (c.email < 0) c.email = t.headers.findIndex((_, i) => t.rows.slice(0, 50).some((r) => cleanEmail(r[i] ?? '')));
  return c;
}

/** The address as it is stored, or null when it can't be one. */
export function cleanEmail(raw: string): string | null {
  const s = raw.trim().replace(/^mailto:/i, '').replace(/^<|>$/g, '').toLowerCase();
  return s.length <= 200 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(s) && !s.includes('..') ? s : null;
}
/** "ANNA smith" and "anna smith" become "Anna Smith"; a name written with care stays as it is. */
export function cleanName(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
  return s && (s === s.toLowerCase() || s === s.toUpperCase()) ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : s;
}
const YES = /^(true|yes|y|1|x|on|all|да|unsubscribed|opted out|bounced|inactive|enabled)$/i;

export function sortPeople(t: PeopleTable, c: PeopleColumns): SortedPeople {
  const out: SortedPeople = { people: [], noEmail: 0, badEmail: 0, twice: 0, no: [] }, seen = new Map<string, FilePerson>();
  const at = (r: string[], k: PeopleColumn) => (c[k] >= 0 ? r[c[k]] ?? '' : '');
  const no = new Set<string>();
  for (const r of t.rows) {
    const raw = at(r, 'email'), email = cleanEmail(raw);
    if (!email) { if (raw.trim()) out.badEmail++; else out.noEmail++; continue; }
    if (YES.test(at(r, 'no').trim())) { no.add(email); continue; }
    const p = { email, name: cleanName(at(r, 'name') || `${at(r, 'first')} ${at(r, 'last')}`), phone: cleanPhone(at(r, 'phone')) ?? '' };
    const had = seen.get(email);
    if (had) { out.twice++; had.name ||= p.name; had.phone ||= p.phone; } else seen.set(email, p);
  }
  out.no = [...no]; out.people = [...seen.values()].filter((p) => !no.has(p.email));
  return out;
}
