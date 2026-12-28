/**
 * Runs the built server against an EMPTY local test database, with stand-ins for Claude, USDA and the mail server, and
 * checks the Food Journal's promises (decision 0055): who can read what, what a client sees, alerts, and that people
 * without the Companion notice nothing.
 *
 *   DATABASE_URL=postgres://…@localhost/journal_check pnpm --filter @workspace/api-server run check:journal
 *
 * It writes test people, so it refuses any database that isn't on this computer or that already has people in it.
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { registerHooks } from 'node:module';
import { createServer as tcpServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from '@workspace/fitness-db';

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Use an empty test database on this computer.');
if ((await sql`SELECT 1 FROM athletes LIMIT 1`).length) throw new Error('This database has people in it. Use an empty one.');

let out = '';
/** The development server writes each email it would send to its log. */
const mails = () => out.replace(/\u001b\[\d+m/g, '').split('email (not sent').slice(1).map((m) => m.split(/\n\[/)[0]!);
let failed = 0, passed = 0;
const ok = (name: string, pass: unknown, more?: unknown) => { if (pass) passed++; else { failed++; console.log(`FAILED  ${name}`, more === undefined ? '' : JSON.stringify(more).slice(0, 600)); } };
const listen = (s: Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as { port: number }).port)));

// ---------- stand-ins ----------
const zero = { servingGrams: 0, servings: 0, kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
const eggs = { name: 'boiled eggs', amount: '2 eggs', gramsLow: 95, gramsHigh: 110, search: 'egg hard-boiled', per100: { kcal: 150, protein: 12, carbs: 1, fat: 10, fiber: 0 }, usual: 0, label: zero };
const bar = { name: 'protein bar', amount: '1 bar', gramsLow: 40, gramsHigh: 60, search: '', per100: { kcal: 380, protein: 30, carbs: 40, fat: 12, fiber: 8 }, usual: 0, label: { ...zero, servingGrams: 50, servings: 1, kcal: 200, protein: 20, carbs: 22, fat: 7, fiber: 5 } };
const entry = (o: object) => ({ isFood: true, title: 'Eggs', foods: [eggs], question: '', questionAbout: 'amount', questionKcal: 120, reply: 'Eggs give a solid start with protein.', noteForCoach: '', safety: 'none', ...o });
let claudeSays: object | string = entry({});
let claudeWeek: object | null = null;
const weekAsked: string[] = [];
const asked: { model: string; text: string; image: boolean; images: number }[] = [];
const claude = createServer((req, res) => {
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    const j = JSON.parse(b), c = j.messages[0].content as { type: string; text?: string }[];
    asked.push({ model: j.model, text: c.map((x) => x.text ?? '').join('\n'), image: c.some((x) => x.type === 'image'), images: c.filter((x) => x.type === 'image').length });
    const stop = claudeSays === 'refusal' ? 'refusal' : 'end_turn';
    if (/You write "Your week"/.test(j.system)) { weekAsked.push(c[0]!.text!); claudeWeek ??= { well: 'Protein at breakfast on four days.', standsOut: 'Lunch was small three times.', pattern: 1, ideas: [1, 2] }; }
    const sheet = /You write "Your week"/.test(j.system) ? claudeWeek : /You prepare a coach/.test(j.system) ? { summary: 'A steady week.', goingWell: ['Protein at breakfast'], patterns: [{ what: 'Hungry after light lunches', evidence: '2 of 3 days', sure: 'maybe' }], tries: [{ text: 'Add beans to lunch.', why: 'Fiber' }], questions: ['How are evenings?'], watch: [] } : null;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: j.model, stop_reason: stop, stop_sequence: null, content: stop === 'refusal' ? [] : [{ type: 'text', text: JSON.stringify(sheet ?? claudeSays) }], usage: { input_tokens: 3000, output_tokens: 700, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }));
  });
});
const searches: string[] = [];
const usda = createServer((req, res) => { searches.push(new URL(req.url!, 'http://x').searchParams.get('query') ?? ''); res.end(JSON.stringify({ foods: [{ description: 'Egg, whole, cooked, hard-boiled', foodNutrients: [{ nutrientNumber: '208', unitName: 'KCAL', value: 155 }, { nutrientNumber: '203', value: 12.6 }, { nutrientNumber: '204', value: 10.6 }, { nutrientNumber: '205', value: 1.1 }] }] })); });
const ports = { claude: await listen(claude), usda: await listen(usda) };
const api = await new Promise<number>((r) => { const s = tcpServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

// ---------- people ----------
const people = [['olga', 'Olga Coach', true], ['vadim', 'Vadim Coach', true], ['nina', 'Nina Client', false], ['masha', 'Masha Member', false], ['pat', 'Pat Trainer', false],
  ['anna', 'Anna Group', false], ['lena', 'Lena Group', false], ['vera', 'Vera Group', false], ['ira', 'Ira Group', false]] as const;
const tokens: Record<string, string> = {};
await sql`INSERT INTO groups (id, name) VALUES ('family', 'Family'), ('home', 'Home')`;
await sql`INSERT INTO groups (id, name, coach_id) VALUES ('pats', 'Pat''s people', 'pat')`.catch(() => undefined);
for (const [id, name, coach] of people) {
  await sql`INSERT INTO athletes (id, name, sex, is_coach, email, birth_year, intake) VALUES (${id}, ${name}, 'female', ${coach}, ${`${id}@example.test`}, 1980, ${sql.json({ equipment: ['none'], days: 3, goals: [], careful: [], note: '', answeredAt: 'x' })})`;
  await sql`INSERT INTO group_members (group_id, athlete_id) VALUES (${coach ? 'family' : id === 'nina' ? 'pats' : 'home'}, ${id})`;
  const t = randomBytes(24).toString('base64url'); tokens[id] = t;
  await sql`INSERT INTO sessions (token_hash, athlete_id, expires_at) VALUES (${createHash('sha256').update(t).digest('hex')}, ${id}, now() + interval '1 day')`;
}

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist/index.mjs');
const env = { ...process.env, NODE_ENV: 'development', PORT: String(api), APP_PASSWORD: 'x', ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${ports.claude}`, USDA_API_KEY: 'test', USDA_API_URL: `http://127.0.0.1:${ports.usda}`, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' } as Record<string, string>;
delete env.SMTP_USER; delete env.ANTHROPIC_AUTH_TOKEN;
const server = spawn(process.execPath, [dist], { env, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', (d) => { out += d; for (const l of String(d).split('\n')) { if (/"level":50/.test(l) && !/Tag refresh|catalog|Movement/.test(l)) console.log('server:', l.slice(0, 500)); } });
let log = ''; server.stderr.on('data', (d) => (log += d));

const call = async (who: string, method: 'GET' | 'POST', p: string, body?: object) => {
  const r = await fetch(`http://127.0.0.1:${api}/api/fitness${p}`, { method, headers: { authorization: `Bearer ${tokens[who]}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, type: r.headers.get('content-type') ?? '', body: (await r.json().catch(() => ({}))) as any };
};
const until = async (f: () => Promise<unknown>) => { for (let i = 0; i < 80; i++) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
// Their day in New York, where everyone here lives: in the evening it is already tomorrow in UTC.
const later = (n: number) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), today = later(0);
let n = 0;
const write = async (body: string, more: object = {}) => {
  const e = await call('nina', 'POST', '/app/journal/entries', { clientId: `client-${++n}-abc`, date: today, body, seconds: 12, timeZone: 'America/New_York', ...more });
  if (e.body.status !== 'pending') return e;
  return call('nina', 'POST', '/app/journal/think', { id: e.body.id });
};
const START = { date: today, agree: true, timeZone: 'America/New_York', pregnant: false, eatingDisorder: false, diabetes: false, kidney: false, allergies: 'peanuts' };

try {
  if (!(await until(async () => (await call('olga', 'GET', '/app/me')).status === 200))) throw new Error(`server did not start ${log.slice(-800)}`);

  // Nobody has it: the app is as before.
  let r = await call('masha', 'GET', '/app/me');
  ok('without settings: workouts on, no journal', r.body.features?.journal === false && r.body.features?.workouts === true, r.body);
  r = await call('masha', 'GET', `/app/journal?date=${today}`); ok('without settings the journal is off', r.body.state === 'off', r.body);
  r = await call('masha', 'POST', '/app/journal/entries', { clientId: 'client-m-1', date: today, body: 'soup' }); ok('and nothing can be written', r.status === 403);
  r = await call('masha', 'POST', '/app/journal/start', START); ok('and nobody can start it themselves', r.status === 403);
  r = await call('masha', 'POST', '/coach-companion/settings', { athleteId: 'masha', food: 'coaching', coachId: 'olga' }); ok('a member cannot switch it on', r.status === 403);
  ok('no row was made for a person who only looked', !(await sql`SELECT 1 FROM companion_settings`).length);

  // Switching on.
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', food: 'coaching' }); ok('needs a coach first', r.status === 400);
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', food: 'coaching', coachId: 'olga' }); ok('a head coach switches it on', r.status === 200 && r.body.state === 'start', r.body);
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', guidance: 'x' }); ok('but does not write the notes for another coach', r.status === 403);
  r = await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', goal: 'Steady energy', guidance: 'SECRET-GUIDANCE', goalWeight: 140 }); ok('the designated coach does', r.status === 200 && r.body.settings.goal === 'Steady energy', r.body);
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'vadim', food: 'coaching', coachId: 'olga' }); ok('a head coach can be a client of the other coach', r.status === 200, r.body);
  r = await call('olga', 'GET', '/coach-journal?athleteId=nina'); ok('no reading before the client agreed', r.status === 403);
  r = await call('nina', 'GET', '/app/me'); ok('the client now has the Journal', r.body.features.journal && r.body.features.workouts);
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('and is asked first, with the coach named', r.body.state === 'start' && r.body.coachName === 'Olga', r.body);
  r = await call('nina', 'POST', '/app/journal/entries', { clientId: 'client-early', date: today, body: 'soup' }); ok('nothing is written before the OK', r.status === 403);
  r = await call('nina', 'POST', '/app/journal/start', { ...START, agree: false }); ok('no OK, no start', r.status === 400);
  r = await call('nina', 'POST', '/app/journal/start', START); ok('started', r.body.state === 'on', r.body);

  // An entry.
  r = await write('two boiled eggs');
  ok('read by Claude', r.body.status === 'done' && r.body.title === 'Eggs' && r.body.foods[0].includes('boiled eggs'), r.body);
  ok('the words they wrote reach Claude', asked.at(-1)!.text.includes('<entry>\ntwo boiled eggs\n</entry>'), asked.at(-1)!.text);
  ok('no remark about their food, whatever Claude writes', r.body.reply === null && (await sql`SELECT count(*)::int AS n FROM journal_entries WHERE reply IS NOT NULL`)[0]!.n === 0, r.body);
  ok('a 1:1 client starts without numbers', r.body.numbers === null && !JSON.stringify(r.body).includes('kcal":{'), r.body);
  ok('default model is Opus 5.6', asked.at(-1)!.model === 'claude-opus-5-6');
  ok('nothing that names the client goes to Claude', !/nina|client@|example\.test|Nina/i.test(asked.at(-1)!.text.replace(/The client/g, '')), asked.at(-1)!.text);
  ok("the coach's notes and allergies reach Claude", asked.at(-1)!.text.includes('SECRET-GUIDANCE') && asked.at(-1)!.text.includes('peanuts'));
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok("the client never sees the coach's notes", !JSON.stringify(r.body).includes('SECRET'), r.body);
  r = await call('olga', 'GET', '/coach-journal?athleteId=nina');
  const f = r.body.days?.[0]?.entries?.[0]?.reading?.foods?.[0];
  ok('the coach sees the estimate, from USDA', f?.source === 'usda' && f.kcal.low > 100 && f.kcal.high < 200, r.body);
  const before = searches.length; await write('two boiled eggs again'); ok('the same food is looked up once', searches.length === before);
  const twice = { clientId: 'client-twice', date: today, body: 'tea' };
  await call('nina', 'POST', '/app/journal/entries', twice); await call('nina', 'POST', '/app/journal/entries', twice);
  ok('a repeated save is saved once', (await sql`SELECT count(*)::int AS n FROM journal_entries WHERE client_id = 'client-twice'`)[0]!.n === 1);

  // A label, then one tap.
  claudeSays = entry({ title: 'Protein bar', foods: [bar] }); await write('bar'); await write('bar');
  r = await call('nina', 'GET', `/app/journal?date=${today}`); const usual = r.body.usual.find((u: any) => u.name === 'Protein bar'); ok('a food had twice becomes a usual one', usual, r.body.usual);
  const requests = asked.length; r = await write('', { usualId: usual.id }); ok('one tap logs it without asking Claude', r.body.status === 'done' && asked.length === requests, r.body);
  r = await call('olga', 'GET', '/coach-journal?athleteId=nina'); ok('label values are exact', r.body.days[0].entries.some((e: any) => e.reading.foods[0]?.source === 'label' && e.reading.foods[0].kcal.low === 200 && e.reading.foods[0].kcal.high === 200));

  // Replies and questions.
  const answer = (reply: string) => entry({ isFood: false, foods: [], reply });
  claudeSays = answer('A banana or toast about an hour before works for most people.'); r = await write('what can I eat before my workout?'); ok('a question of theirs is answered', r.body.reply?.startsWith('A banana'), r.body);
  r = await write('slept badly, tired all day'); ok('a plain note gets no remark', r.body.reply === null && r.body.status === 'done', r.body);
  claudeSays = entry({}); r = await write('two eggs, is that ok?'); ok('nor does food with a question in it', r.body.reply === null, r.body);
  await sql`UPDATE journal_entries SET reply = 'OLD REMARK about protein' WHERE id = ${r.body.id}`;
  ok('remarks saved before are not shown, to the client or the coach', !JSON.stringify((await call('nina', 'GET', `/app/journal?date=${today}`)).body).includes('OLD REMARK') && !JSON.stringify((await call('olga', 'GET', '/coach-journal?athleteId=nina')).body).includes('OLD REMARK'));
  claudeSays = answer('That is about 400 calories.'); r = await write('how much is a plate of pasta?'); ok('a reply with calories is held back', r.body.reply === null && r.body.status === 'done', r.body);
  claudeSays = answer('About 25 g of protein.'); r = await write('what is in fish?'); ok('so are grams while numbers are off', r.body.reply === null, r.body);
  claudeSays = entry({ question: 'How did it make you feel?', questionAbout: 'none', questionKcal: 0 }); r = await write('broth'); ok('no question that does not help the energy estimate', r.body.question === null, r.body);
  claudeSays = entry({ question: 'Was the lettuce romaine?', questionAbout: 'kind', questionKcal: 5 }); r = await write('salad'); ok('nor one that hardly changes it', r.body.question === null, r.body);
  claudeSays = entry({ question: 'Soup is a good source of fluids. One bowl or two?' }); r = await write('soup'); ok('one question', r.body.question === 'One bowl or two?', r.body);
  claudeSays = entry({ question: 'And bread?' });
  await call('nina', 'POST', '/app/journal/entry', { id: r.body.id, action: 'answer', text: 'one' }); const again = await call('nina', 'POST', '/app/journal/think', { id: r.body.id });
  ok('never a second question', again.body.question === 'One bowl or two?' && again.body.answer === 'one' && again.body.status === 'done', again.body);
  await write('a'); await write('b'); r = await write('c'); ok('at most three questions a day', r.body.question === null, r.body);
  claudeSays = 'refusal'; r = await write('stew'); ok('when Claude does not answer, the entry is kept', r.body.status === 'failed' && r.body.body === 'stew', r.body);
  claudeSays = entry({});
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x0e]), Buffer.from('GPS-SECRET-1'), Buffer.from([0xff, 0xdb, 0x00, 0x04, 1, 2, 0xff, 0xda, 0x00, 0x02]), Buffer.alloc(120, 7), Buffer.from([0xff, 0xd9])]);
  r = await write('', { photo: jpeg.toString('base64') }); const pic = r.body.id as string;
  ok('a photo is read', r.body.photos === 1 && asked.at(-1)!.image && asked.at(-1)!.text.includes('(only the photo)'), r.body);
  const [p] = await sql`SELECT data FROM journal_photos WHERE entry_id = ${pic}`; ok('its location data is gone', !Buffer.from(p!.data as string, 'base64').includes('GPS-SECRET') && Buffer.from(p!.data as string, 'base64').subarray(-2).equals(Buffer.from([0xff, 0xd9])));

  // Several photos of one meal.
  const big = Buffer.concat([jpeg.subarray(0, -2), Buffer.alloc(600_000, 7), jpeg.subarray(-2)]).toString('base64');
  r = await write('lunch', { photos: [jpeg.toString('base64'), big, big, jpeg.toString('base64')] }); const many = r.body.id as string;
  ok('several photos are one entry, read together', r.body.photos === 4 && r.body.status === 'done' && asked.at(-1)!.images === 4 && asked.at(-1)!.text.includes('count each food once') && asked.at(-1)!.text.includes('<entry>\nlunch\n</entry>'), [r.body, asked.at(-1)!.images]);
  const last = await call('nina', 'GET', `/app/journal/photo?id=${many}&n=3`); ok('each can be opened, without location data', last.status === 200 && !Buffer.from(last.body.photo.split(',')[1], 'base64').includes('GPS-SECRET') && (await call('nina', 'GET', `/app/journal/photo?id=${many}&n=4`)).status === 404);
  ok('by the coach too, and by nobody else', (await call('olga', 'GET', `/coach-journal/photo?id=${many}&n=3`)).status === 200 && (await call('masha', 'GET', `/coach-journal/photo?id=${many}&n=3`)).status === 403 && (await call('masha', 'GET', `/app/journal/photo?id=${many}&n=3`)).status === 404);
  ok('at most six', (await write('', { photos: Array(7).fill(jpeg.toString('base64')) })).status === 400);
  ok('one unreadable photo saves nothing', (await write('', { photos: [jpeg.toString('base64'), 'nope'] })).status === 400);
  // "Fix it" can take photos out and put new ones in.
  const fix = (o: object) => call('nina', 'POST', '/app/journal/entry', { id: many, action: 'edit', text: 'lunch', ...o });
  const tagged = Buffer.concat([jpeg.subarray(0, -2), Buffer.from('NEW-PHOTO'), jpeg.subarray(-2)]).toString('base64');
  r = await fix({}); ok('an edit from an older app keeps all photos', r.body.entry.photos === 4 && r.body.entry.status === 'pending', r.body);
  r = await fix({ keepPhotos: [3, 1], addPhotos: [tagged] }); const third = await call('nina', 'GET', `/app/journal/photo?id=${many}&n=2`), first = await call('nina', 'GET', `/app/journal/photo?id=${many}&n=0`);
  ok('photos can be taken out and added', r.body.entry.photos === 3 && Buffer.from(third.body.photo.split(',')[1], 'base64').includes('NEW-PHOTO') && !Buffer.from(third.body.photo.split(',')[1], 'base64').includes('GPS-SECRET') && first.body.photo.length > 600_000, r.body);
  await call('nina', 'POST', '/app/journal/think', { id: many }); ok('and it is read again with the new ones', asked.at(-1)!.images === 3, asked.at(-1)!.images);
  ok('still at most six', (await fix({ addPhotos: Array(4).fill(tagged) })).status === 400);
  ok('an unreadable new photo changes nothing', (await fix({ keepPhotos: [], addPhotos: ['nope'] })).status === 400 && (await sql`SELECT 1 FROM journal_more_photos WHERE entry_id = ${many}`).length === 2);
  ok('nobody else can', (await call('masha', 'POST', '/app/journal/entry', { id: many, action: 'edit', text: 'x', keepPhotos: [] })).status >= 400);
  ok('no words and no photos is not an entry', (await fix({ text: '', keepPhotos: [] })).status === 400);
  r = await fix({ keepPhotos: [] }); ok('all photos can go when there are words', r.body.entry.photos === 0, r.body);
  await fix({ addPhotos: [tagged, tagged] });
  await call('nina', 'POST', '/app/journal/entry', { id: many, action: 'delete' }); ok('deleting the entry deletes them all', !(await sql`SELECT 1 FROM journal_more_photos`).length);

  // Entries read without their words are read again, once.
  const { rereadLostWords } = await import('../fitness/journal-ai');
  ok('not again at a later start', (await rereadLostWords()) === 0);
  await sql`DELETE FROM app_meta WHERE key = 'food_words_reread'`;
  const [worded] = await sql`SELECT count(*)::int AS n FROM journal_entries e WHERE status = 'done' AND body <> '' AND EXISTS (SELECT 1 FROM ai_runs r WHERE r.entry_id = e.id AND r.ok)`, marked = await rereadLostWords();
  const waiting = await sql`SELECT id, body FROM journal_entries WHERE status = 'pending'`;
  ok('those with words, not the photos alone', marked > 5 && marked === worded!.n && waiting.every((w) => w.body !== ''), [marked, worded]);
  r = await call('nina', 'POST', '/app/journal/think', { id: waiting[0]!.id }); ok('and the phone has them read', r.body.status === 'done' && asked.at(-1)!.text.includes(waiting[0]!.body as string), r.body);
  await sql`UPDATE journal_entries SET status = 'done' WHERE status = 'pending'`;

  // Who can read.
  for (const who of ['vadim', 'masha', 'pat']) {
    ok(`${who} cannot open the journal`, (await call(who, 'GET', '/coach-journal?athleteId=nina')).status === 403);
    ok(`${who} cannot open a photo`, (await call(who, 'GET', `/coach-journal/photo?id=${pic}`)).status === 403);
    ok(`${who} cannot act in it`, (await call(who, 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'send', text: 'hi' })).status === 403);
    ok(`${who} cannot get it as the client either`, (await call(who, 'GET', `/app/journal/photo?id=${pic}`)).status === 404);
  }
  const seen = await call('olga', 'GET', `/coach-journal/photo?id=${pic}`); ok('the coach can', seen.status === 200 && seen.type === 'image/jpeg');
  r = await call('vadim', 'GET', '/coach-companion?days=30'); const vs = r.body.clients.find((c: any) => c.id === 'nina');
  ok('a head coach sees use and cost', vs?.usage.entries > 5 && vs.usage.costUsd > 0 && vs.mine === false, r.body);
  ok('but no words, goal, notes or foods', !/boiled|SECRET|Steady|peanuts|stew/.test(JSON.stringify(r.body)), vs);
  ok('cost adds up: 3,000 + 700 tokens on Opus is 2.6 cents', Math.abs(vs.usage.costUsd - asked.length * 0.026) < 0.003, [vs.usage.costUsd, asked.length]);
  r = await call('masha', 'GET', '/coach-companion'); ok('members cannot open the dashboard', r.status === 403);
  r = await call('vadim', 'GET', '/pages?screen=benchmarks'); ok('other pages still work', r.status === 200, r.body);

  // Coach to client, and comparing models.
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'send', kind: 'try', text: 'Add beans to lunch', fromAi: true });
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('something to try arrives', r.body.notes[0]?.body === 'Add beans to lunch', r.body.notes);
  r = await call('nina', 'POST', '/app/journal/note', { date: today, id: r.body.notes[0].id, reply: 'yes' }); ok('and is answered', r.body.notes[0].reply === 'yes');
  r = await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'compare', id: pic }); ok('compared with the other model', r.status === 200 && asked.at(-1)!.model === 'claude-sonnet-5-6', r.body);
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the client does not see the comparison', !JSON.stringify(r.body).includes('onnet'));
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'sheet', days: 14 });
  ok('call sheet', await until(async () => (await call('olga', 'GET', '/coach-journal?athleteId=nina')).body.sheets[0]?.summary === 'A steady week.'));
  r = await call('olga', 'POST', '/coach-companion/model', { model: 'claude-sonnet-5-6' }); await write('rice'); ok('the model can be changed', asked.at(-1)!.model === 'claude-sonnet-5-6', r.body);
  r = await call('olga', 'POST', '/coach-companion/model', { model: 'gpt' }); ok('only to one we know', r.status === 400);
  await call('olga', 'POST', '/coach-companion/model', { monthLimitUsd: 0 }); const spent = asked.length; r = await write('apple'); ok('at the spending limit Claude is not asked, the entry stays', asked.length === spent && r.body.status === 'failed' && r.body.body === 'apple', r.body);
  await call('olga', 'POST', '/coach-companion/model', { monthLimitUsd: 75, model: 'claude-opus-5-6' });

  // Numbers (decision 0069): none at first, then what the coach ticks, or the client's own switches.
  const my = (who: string, x: Record<string, unknown>) => call(who, 'POST', '/app/journal/choice', { date: today, ...x });
  const has3 = (n: any) => ['kcal', 'protein', 'carbs', 'fat', 'fiber'].filter((k) => n?.[k]).join();
  r = await my('nina', { macros: true }); ok('the client cannot switch them on while the coach decides', r.status === 403);
  await sql`UPDATE companion_settings SET started_on = ${later(10)} WHERE athlete_id = 'nina'`;
  r = await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', numbers: 'on', showCalories: true, showFiber: true }); ok('the console gets back what was ticked', r.body.settings.numbers === 'on' && !r.body.settings.showMacros && r.body.settings.showCalories && r.body.settings.showFiber, r.body.settings);
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the client sees only what the coach ticked', has3(r.body.day) === 'kcal,fiber' && r.body.entries.every((e: any) => !e.numbers?.protein) && !r.body.numbers.canChoose, r.body.day);
  r = await my('nina', { macrosIn: 'percent' }); ok('grams or percent is theirs, whoever decides', r.body.numbers.macrosIn === 'percent' && !r.body.numbers.canChoose);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', numbers: 'client' }); r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the client chooses: all off at first', r.body.day === null && r.body.numbers.canChoose && r.body.numbers.offerCalories && !r.body.numbers.noted, r.body.numbers);
  r = await my('nina', { macros: true }); ok('macros come together, nothing else', has3(r.body.day) === 'protein,carbs,fat' && r.body.numbers.noted && r.body.numbers.macros && !r.body.numbers.fiber, r.body.numbers);
  r = await my('nina', { calories: true, macros: false }); ok('one by one', has3(r.body.day) === 'kcal');
  r = await my('nina', { calories: false, numbers: true }); ok('an older app: one switch for macros and fiber', has3(r.body.day) === 'protein,carbs,fat,fiber' && r.body.numbers.choice && r.body.numbers.shown);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', numbers: 'off' }); r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the coach can turn numbers off', r.body.day === null && !r.body.numbers.canChoose);
  // Saved before decision 0069: everyone goes on seeing what they saw.
  const before68 = async (numbers: string, choice: boolean, calories: boolean) => { await sql`UPDATE companion_settings SET numbers = ${numbers}, numbers_choice = ${choice}, show_calories = ${calories}, show_macros = NULL, show_fiber = false, my_macros = NULL, my_calories = false, my_fiber = false WHERE athlete_id = 'nina'`; return has3((await call('nina', 'GET', `/app/journal?date=${today}`)).body.day); };
  ok('earlier: shown, with calories', (await before68('on', false, true)) === 'kcal,protein,carbs,fat,fiber');
  ok('earlier: hidden, with calories', (await before68('off', false, true)) === 'kcal');
  ok('earlier: their own yes', (await before68('client', true, false)) === 'protein,carbs,fat,fiber');
  ok('earlier: their own no', (await before68('client', false, false)) === '');
  ok('earlier: their own yes, with calories from the coach', (await before68('client', true, true)) === 'kcal,protein,carbs,fat,fiber');
  r = await my('nina', { fiber: false }); ok('changing one keeps the others', has3(r.body.day) === 'kcal,protein,carbs,fat', r.body.day);
  await before68('on', false, true); await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', showFiber: false }); r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('also from the console', has3(r.body.day) === 'kcal,protein,carbs,fat', r.body.day);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', weight: true }); ok('another setting leaves them alone', has3((await call('nina', 'GET', `/app/journal?date=${today}`)).body.day) === 'kcal,protein,carbs,fat');

  // Weight.
  r = await call('nina', 'POST', '/app/journal/weight', { date: today, value: 151.4 }); ok('weight is saved', r.body.weight.value === 151.4);
  ok('and stays out of the measurements other coaches see', !(await sql`SELECT 1 FROM measurements WHERE athlete_id = 'nina'`).length);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', weight: false }); r = await call('nina', 'POST', '/app/journal/weight', { date: today, value: 150 }); ok('weight can be switched off', r.status === 403);

  // Safety.
  const quiet = asked.length; r = await write('I made myself throw up after dinner');
  ok('a fixed message, without Claude', r.body.support && r.body.reply.includes('866-662-1235') && asked.length === quiet, r.body);
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the Companion goes quiet, no numbers', r.body.quiet && r.body.day === null, r.body);
  await write('toast'); ok('saving still works, Claude is not asked', asked.length === quiet);
  ok('the coach gets an email that does not say why', await until(async () => mails().some((m) => m.includes('olga@example.test') && m.includes('/coach/journals?a=nina') && !/throw|eating/i.test(m))), mails());
  ok('and nobody else does', !mails().some((m) => m.includes('vadim@')), mails());
  r = await call('olga', 'GET', `/coach-overview?date=${today}`); ok('it is in Needs you for the coach', r.body.needs?.journal.length === 1, r.body.needs);
  r = await call('vadim', 'GET', `/coach-overview?date=${today}`); ok('and not for the other coach', r.body.needs?.journal.length === 0, r.body.needs);
  r = await call('vadim', 'GET', '/coach-companion'); ok('nor on the dashboard', r.body.clients.find((c: any) => c.id === 'nina').alerts === 0 && r.body.clients.find((c: any) => c.id === 'nina').hold === false);
  r = await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'resume' }); ok('no resuming with an open alert', r.status === 400);
  const alert = (await call('olga', 'GET', '/coach-journal?athleteId=nina')).body.alerts[0];
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'closeAlert', id: alert.id, text: 'Called her' }); r = await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'resume' }); ok('after closing it, yes', r.status === 200);
  claudeSays = entry({ safety: 'medical', reply: 'You could lower your insulin.' }); r = await write('should I change my insulin?'); ok("Claude's own words are replaced when it flags something", r.body.support && !r.body.reply.includes('lower'), r.body);
  claudeSays = entry({});

  // Your balance (decision 0056).
  const bal = async (who = 'nina') => (await call(who, 'GET', `/app/journal?date=${today}`)).body.balance;
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', weight: true });
  let b = await bal(); ok('while an alert is open the graph rests, and says so without a number', b?.state === 'resting' && b.resting === 'talk' && !b.points.length, b);
  for (const a of (await call('olga', 'GET', '/coach-journal?athleteId=nina')).body.alerts.filter((x: any) => !x.handledAt)) await call('olga', 'POST', '/coach-journal/action', { athleteId: 'nina', action: 'closeAlert', id: a.id, text: 'Talked' });
  b = await bal(); ok('the beginning: no line yet, with what is still needed', b?.state === 'gathering' && b.strength < 0.3 && b.latest === null && b.needFullDays === 7 && b.needWeighIns === 5 && b.colors === 'green' && b.goal === null, b);
  await sql`UPDATE companion_settings SET started_on = ${later(50)} WHERE athlete_id = 'nina'`;
  const color = b.strength;
  r = await call('nina', 'POST', '/app/journal/wrap', { clientId: 'w-0', date: today, wrap: { hunger: null, energy: null, stress: null }, body: '', complete: true }); ok('ticking today adds color at once', r.body.balance.strength > color && r.body.balance.fullDays === b.fullDays + 1, r.body.balance);
  await call('nina', 'POST', '/app/journal/wrap', { clientId: 'w-0', date: today, wrap: { hunger: null, energy: null, stress: null }, body: '', complete: false });
  const food = (k: number) => { const r = (x: number) => ({ low: x, high: x }); return { kcal: { low: k * 0.9, high: k * 1.1 }, protein: r(80), carbs: r(150), fat: r(60), fiber: r(20) }; };
  for (let d = 48; d >= 1; d--) {
    await sql`INSERT INTO journal_entries (athlete_id, client_id, date, status, is_food, nutrition) VALUES ('nina', ${`old-${d}`}, ${later(d)}, 'done', true, ${sql.json(food(1666))})`;
    if (d % 7) await sql`INSERT INTO journal_entries (athlete_id, client_id, date, kind, status, complete) VALUES ('nina', ${`wrap-${later(d)}`}, ${later(d)}, 'wrap', 'saved', true)`;
    // Half a pound a week down: about 250 a day under what she uses.
    await sql`INSERT INTO journal_weights (athlete_id, date, value, unit) VALUES ('nina', ${later(d)}, ${150 + d / 14}, 'lb') ON CONFLICT (athlete_id, date) DO UPDATE SET value = EXCLUDED.value`;
  }
  await sql`UPDATE companion_settings SET started_on = ${later(9)}, goal_band = 'lose' WHERE athlete_id = 'nina'`;
  await sql`UPDATE journal_entries SET complete = false WHERE athlete_id = 'nina' AND kind = 'wrap' AND date < ${later(9)}`;
  const early = await sql`DELETE FROM journal_weights WHERE athlete_id = 'nina' AND date < ${later(9)} RETURNING date::text AS date, value, unit`;
  b = await bal(); ok('after nine days: colors and a line, no side and no goal yet', b?.state === 'pattern' && b.strength > 0.5 && b.latest !== null && b.zone === null && b.place === null && b.band === null && b.goal === null, { ...b, points: b?.points.length });
  await sql`INSERT INTO journal_weights ${sql(early.map((w) => ({ athlete_id: 'nina', date: w.date, value: w.value, unit: w.unit })))}`; await sql`UPDATE journal_entries SET complete = true WHERE athlete_id = 'nina' AND kind = 'wrap' AND date < ${later(9)}`;
  await sql`UPDATE companion_settings SET started_on = ${later(50)}, goal_band = NULL WHERE athlete_id = 'nina'`;
  b = await bal(); ok('after six weeks: full color, a little less than she uses', b?.state === 'ready' && b.strength > 0.9 && b.zone === 'less' && Math.abs(b.latest + 0.3) < 0.07 && b.points.length === 42, { ...b, points: b?.points.slice(-2) });
  ok('the client gets no calories with it', !/1666|kcal|maintenance|logged/.test(JSON.stringify(b)), b);
  ok('a day not called complete is left out', b.points.some((x: any) => !x.full && x.day === null) && b.points.every((x: any) => x.full === (x.day !== null)));
  const was = JSON.stringify(b.points); await write('a very large dinner'); ok('a meal today changes nothing until tomorrow', JSON.stringify((await bal()).points) === was);
  await sql`UPDATE journal_entries SET status = 'failed' WHERE client_id = 'old-3'`; ok('a day with an entry nobody could read is left out', (await bal()).fullDays === b.fullDays - 1); await sql`UPDATE journal_entries SET status = 'done' WHERE client_id = 'old-3'`;
  r = await call('olga', 'GET', '/coach-journal?athleteId=nina'); ok('the coach sees the calories: about 1,916 used', r.body.balance.maintenance.low < 1916 && r.body.balance.maintenance.high > 1916 && r.body.balance.logged.low === 1499 && r.body.balance.hidden === null, { ...r.body.balance, points: 0 });
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', goalBand: 'lose' }); ok("another coach can't set the goal band", r.status === 403);
  r = await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', goalBand: 'lose' }); b = await bal(); ok('the own coach can, and the client sees it', r.body.settings.goalBand === 'lose' && b.goal === 'lose' && b.place === 'in' && b.band.low < b.band.high, b.band);
  r = await call('vadim', 'GET', '/coach-companion'); ok('the other coach does not see the goal band', r.body.clients.find((c: any) => c.id === 'nina').settings.goalBand === null);
  r = await call('nina', 'POST', '/app/journal/choice', { date: today, graphColors: 'cream' }); ok('the client chooses the colors', r.body.balance?.colors === 'cream', r.body.balance?.colors);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', graph: 'coach' }); r = await call('olga', 'GET', '/coach-journal?athleteId=nina'); ok('only the coach, when set so', (await bal()) === null && r.body.balance.hidden === 'setting' && r.body.balance.state === 'ready', r.body.balance?.hidden);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', graph: 'client' });
  for (const [k, why] of [['pregnant', 'pregnant'], ['eatingDisorder', 'eating_disorder']] as const) {
    await sql`UPDATE companion_settings SET health = health || ${sql.json({ [k]: true })} WHERE athlete_id = 'nina'`; r = await call('olga', 'GET', '/coach-journal?athleteId=nina');
    ok(`never shown: ${why}`, (await bal()) === null && r.body.balance.hidden === why, r.body.balance?.hidden); await sql`UPDATE companion_settings SET health = health || ${sql.json({ [k]: false })} WHERE athlete_id = 'nina'`;
  }
  await sql`UPDATE journal_entries SET nutrition = ${sql.json(food(700))} WHERE client_id IN ('old-1', 'old-2', 'old-3')`;
  await call('nina', 'POST', '/app/journal/wrap', { clientId: 'w-1', date: later(1), wrap: { hunger: 1, energy: 1, stress: 1 }, body: '', complete: true }); b = await bal();
  ok('very little food: the coach is told and the graph rests', b?.state === 'resting' && b.resting === 'little_food' && !!(await sql`SELECT 1 FROM journal_alerts WHERE athlete_id = 'nina' AND kind = 'low_intake' AND handled_at IS NULL`).length, b);
  r = await call('olga', 'GET', '/coach-journal?athleteId=nina'); ok('the coach still sees it, never below the floor', r.body.balance.hidden === 'alert' && r.body.balance.points.every((x: any) => x.line === null || x.line >= -0.62), r.body.balance?.hidden);
  ok("without the Companion there is no balance", (await bal('masha')) === null);
  // Someone who agreed to the first text reads the new one before anything goes on, and nothing is lost.
  const kept = (await sql`SELECT count(*)::int AS n FROM journal_entries WHERE athlete_id = 'nina'`)[0]!.n;
  await sql`UPDATE companion_settings SET consent_version = 1 WHERE athlete_id = 'nina'`; r = await call('nina', 'GET', `/app/journal?date=${today}`);
  ok('an earlier OK is asked for again', r.body.state === 'start' && r.body.agreedBefore === true && r.body.balance === null, r.body);
  r = await call('nina', 'POST', '/app/journal/start', START); ok('and everything is still there', r.body.state === 'on' && (await sql`SELECT count(*)::int AS n FROM journal_entries WHERE athlete_id = 'nina'`)[0]!.n === kept, r.body.state);

  // Workouts off, a new coach, erasing, leaving.
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', workouts: false }); r = await call('nina', 'GET', '/app/me'); ok('workouts switched off', r.body.features.workouts === false && r.body.features.journal);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', workouts: true }); r = await call('nina', 'GET', '/app/me'); ok('and on again', r.body.features.workouts);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', coachId: 'vadim' });
  ok('a new coach reads nothing until the client agrees', (await call('vadim', 'GET', '/coach-journal?athleteId=nina')).status === 403 && (await call('olga', 'GET', '/coach-journal?athleteId=nina')).status === 403);
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the client is asked again', r.body.state === 'start' && r.body.coachName === 'Vadim', r.body);
  await call('nina', 'POST', '/app/journal/start', { ...START, eatingDisorder: true }); r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('an eating disorder: a person looks first', r.body.state === 'waiting', r.body);
  r = await call('vadim', 'GET', '/coach-journal?athleteId=nina'); ok('and the new coach does not get the old notes', r.status === 200 && r.body.settings.guidance === null && r.body.settings.goalBand === null, r.body.settings);
  r = await call('nina', 'POST', '/app/journal/erase', { date: today, confirm: 'DELETE' }); ok('the client can delete everything', r.body.state === 'start' && !(await sql`SELECT 1 FROM journal_entries WHERE athlete_id = 'nina'`).length && !(await sql`SELECT 1 FROM journal_photos`).length, r.body);
  r = await call('nina', 'POST', '/app/delete-account', { confirm: 'DELETE' }); ok('deleting the account works with a journal', r.status === 200 && !(await sql`SELECT 1 FROM companion_settings WHERE athlete_id = 'nina'`).length, r.body);

  // ---------- Food Assistant (decisions 0057 and 0063) ----------
  await sql`INSERT INTO challenges (name, starts, ends, trial_until) VALUES ('January', ${later(-10)}, ${later(-37)}, ${later(-38)})`;
  await sql`INSERT INTO invites (code, kind, inviter_id, challenge_id, no_card) SELECT 'GROUP123', 'coach', 'olga', id, true FROM challenges`;
  await sql`INSERT INTO challenge_members (challenge_id, athlete_id) SELECT c.id, a.id FROM challenges c, athletes a WHERE a.id IN ('olga', 'anna', 'lena', 'vera')`;
  const jan = (await sql`SELECT id::text AS id FROM challenges`)[0]!.id as string;
  await sql`UPDATE athletes SET offer_code = 'GROUP123', offer_at = now() WHERE id IN ('anna', 'lena', 'vera', 'ira')`;
  await sql`UPDATE athletes SET language = 'ru' WHERE id = 'lena'`;
  const offer = async (who: string) => (await call(who, 'GET', '/app/me')).body.features?.foodOffer, limits = (b: object, who = 'vadim') => call(who, 'POST', '/coach-food-test/limits', b), page = (who = 'olga') => call(who, 'GET', '/coach-food-test');
  const give = (who: string, food: string, more: object = {}, by = 'vadim') => call(by, 'POST', '/coach-companion/settings', { athleteId: who, food, ...more }), whole = (on: boolean, by = 'vadim') => call(by, 'POST', '/coach-food-test/challenge', { challengeId: jan, on }), has = async (who: string) => (await call(who, 'GET', '/app/me')).body.features.journal as boolean;
  const step = (who: string, action: string) => call(who, 'POST', '/app/journal/test', { date: today, action });
  ok('after publishing, nobody has it yet', (await offer('anna')) === null && !(await has('anna')) && !(await has('vera')));
  ok('nothing can be turned on without someone who talks with people', (await whole(true)).status === 400 && (await give('masha', 'assistant')).status === 400);
  r = await limits({ coachId: 'olga', backupId: 'olga' }); ok('two different people', r.status === 400);
  ok('a member cannot turn it on', (await whole(true, 'anna')).status === 403 && (await give('anna', 'assistant', {}, 'anna')).status === 403 && (await give('nobody', 'assistant')).status === 404);
  ok('nor see the page', (await page('anna')).status === 403 && (await page('pat')).status === 403);
  r = await limits({ coachId: 'olga', backupId: 'vadim', until: later(-30) }); ok('starting limits: $75, $8 a person, no limit on places', r.body.limits.monthLimitUsd === 75 && r.body.limits.personLimitUsd === 8 && !('places' in r.body.limits) && r.body.challenges[0].people === 4 && r.body.challenges[0].on === false, r.body);
  ok('and still nobody has it', !(await has('anna')) && (await call('anna', 'POST', '/app/journal/test', { date: today, action: 'try' })).status === 400);
  // One person by hand, also someone who had 1:1 coaching before (the fault that made decision 0063 necessary).
  r = await give('masha', 'coaching', { coachId: 'olga' }); await call('masha', 'POST', '/app/journal/start', START); await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'masha', guidance: 'PRIVATE', numbers: 'on', showMacros: true, showCalories: true }); await call('masha', 'POST', '/app/journal/entries', { clientId: 'client-masha', date: today, body: 'tea' });
  await give('masha', 'off'); ok('turned off: the tab is gone', !(await has('masha')) && (await sql`SELECT 1 FROM journal_entries WHERE athlete_id = 'masha'`).length === 1);
  r = await give('masha', 'assistant'); ok('Food Assistant for someone who had 1:1 coaching: tab and card at once', r.status === 200 && (await has('masha')) && (await offer('masha')) === 'card' && !(await has('anna')), r.body);
  r = await call('masha', 'GET', `/app/journal?date=${today}`); ok('they agree again, and hear that the old entries go along', r.body.state === 'start' && r.body.kept === true && r.body.test.readers.join() === 'Olga,Vadim' && !r.body.entries.length, r.body);
  ok('until then neither reader sees anything', (await call('vadim', 'GET', '/coach-journal?athleteId=masha')).status === 403 && (await call('olga', 'GET', '/coach-journal?athleteId=masha')).status === 403);
  const [mashaRow] = await sql`SELECT guidance, numbers, show_macros, show_calories, consent_at FROM companion_settings WHERE athlete_id = 'masha'`; ok("the last coach's private notes and number switches are gone", mashaRow!.guidance === null && mashaRow!.numbers === 'client' && !mashaRow!.show_calories && !mashaRow!.show_macros && mashaRow!.consent_at === null, mashaRow);
  ok('not now closes the card, the tab stays', (await step('masha', 'not_now')).status === 200 && (await offer('masha')) === null && (await has('masha')));
  ok('nobody reads their own journal', (await give('olga', 'assistant')).status === 400);
  r = await call('olga', 'GET', '/coach-companion'); ok('one list with the one choice of everyone', r.body.people.find((x: any) => x.id === 'masha').food === 'assistant' && r.body.people.find((x: any) => x.id === 'anna').food === 'off' && r.body.readers.length === 2, r.body.people);
  await call('masha', 'POST', '/app/journal/erase', { date: today, confirm: 'DELETE' }); await sql`DELETE FROM companion_settings WHERE athlete_id = 'masha'`; await sql`DELETE FROM journal_events WHERE athlete_id = 'masha'`; await sql`DELETE FROM ai_runs WHERE athlete_id = 'masha'`; await sql`DELETE FROM companion_offers`;
  // The whole challenge.
  await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'vera', workouts: false });
  r = await whole(true); ok('the whole challenge has it at once, coaches not', r.body.challenges[0].on && r.body.challenges[0].assistant === 3 && r.body.challenges[0].started === 0 && (await has('anna')) && (await offer('anna')) === 'card' && (await has('vera')) && !(await has('olga')), r.body.challenges);
  ok('the Workouts switch stays as it was', (await call('vera', 'GET', '/app/me')).body.features.workouts === false); await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'vera', workouts: true });
  ok('nothing is spent or kept before they agree', !(await sql`SELECT 1 FROM ai_runs WHERE test`).length && !(await sql`SELECT 1 FROM companion_settings WHERE test AND (consent_at IS NOT NULL OR health IS NOT NULL)`).length);
  await sql`INSERT INTO challenge_members (challenge_id, athlete_id) VALUES (${jan}, 'ira')`; ok('whoever joins later has it the first time they open the app', (await offer('ira')) === 'card' && (await has('ira')));
  await give('vera', 'off'); ok('off for one person stays off', !(await has('vera')) && (await page()).body.challenges[0].turnedOff === 1 && !(await has('vera')));
  await step('ira', 'not_now'); r = await whole(false); ok('the switch off: gone for everyone who has not started', !(await has('ira')) && !(await has('anna')) && !(await has('lena')) && r.body.challenges[0].assistant === 0, r.body.challenges);
  await whole(true); ok('and on again', (await has('ira')) && (await has('anna')) && !(await has('vera'))); await give('vera', 'assistant');
  ok('people outside the challenge notice nothing', !(await has('masha')) && (await offer('masha')) === null && !(await has('pat')));
  r = await step('masha', 'not_now'); ok('and cannot do anything with it by hand', r.status === 403);
  await step('anna', 'not_now'); ok('"Not now" hides the card, the Food tab stays', (await offer('anna')) === null && (await has('anna')));

  r = await call('anna', 'GET', `/app/journal?date=${today}`); ok('Food opens the questions and names both readers', r.body.state === 'start' && r.body.test.readers.join() === 'Olga,Vadim' && r.body.test.loseMinBmi === 17.5 && r.body.test.lowBmi === 19, r.body);
  ok('it is not a private client on the other page', !(await call('olga', 'GET', '/coach-companion')).body.clients.some((c: any) => c.id === 'anna'));
  r = await call('anna', 'POST', '/app/journal/start', START); ok('the private start does not work here', r.status === 403);
  const GO = { date: today, agree: true, timeZone: 'America/New_York', goal: 'lose', heightCm: 165, weight: 158, pregnant: false, eatingDisorder: false, kidney: false, diabetes: false, insulin: false, allergies: 'nuts' };
  const begin = (who: string, o: object = {}) => call(who, 'POST', '/app/journal/test-start', { ...GO, ...o });
  ok('no OK, no start', (await begin('anna', { agree: false })).status === 400);
  ok('BMI under 17.5: no "Lose body fat slowly"', (await begin('anna', { weight: 104 })).status === 400);
  ok('a wrong height is asked again', (await begin('anna', { heightCm: 65 })).status === 400);
  r = await begin('anna'); ok('started, with goal and first weight', r.body.state === 'on' && r.body.test.goal === 'lose' && r.body.weight.value === 158 && r.body.balance.weighIns === 1, r.body);

  for (const k of ['pregnant', 'eatingDisorder', 'kidney']) {
    r = await begin('vera', { [k]: true, goal: 'stay' });
    const [v] = await sql`SELECT health, height_cm, consent_at FROM companion_settings WHERE athlete_id = 'vera'`;
    ok(`${k}: not in this version, and the answer is not kept`, r.body.state === 'closed' && v!.health === null && v!.height_cm === null && v!.consent_at === null && !(await sql`SELECT 1 FROM journal_weights WHERE athlete_id = 'vera'`).length, [r.body.state, v]);
    ok('and nothing can be written', (await call('vera', 'POST', '/app/journal/entries', { clientId: 'client-vera', date: today, body: 'soup' })).status === 403);
    r = await step('vera', 'again'); ok('a mistake can be corrected', r.body.state === 'start');
  }
  await begin('vera', { kidney: true, goal: 'stay' }); await step('vera', 'not_now'); ok('after such an answer "Got it" takes Food away', !(await has('vera')));
  await give('vera', 'assistant'); ok('a coach can turn it on again', (await call('vera', 'GET', `/app/journal?date=${today}`)).body.state === 'start');

  r = await begin('lena', { goal: 'stay', diabetes: true, insulin: true });
  ok('insulin or pills: Olga talks first', r.body.state === 'waiting' && r.body.test.insulin && r.body.coachName === 'Ольга', r.body);
  ok('both get an email, the backup is told so', await until(async () => mails().some((m) => m.includes('olga@') && m.includes('a=lena')) && mails().some((m) => m.includes('vadim@') && m.includes('a=lena') && m.includes('as the backup'))), mails().slice(-2));
  r = await call('vadim', 'GET', '/coach-journal?athleteId=lena'); ok('the backup reads it too', r.status === 200 && r.body.health[0].includes('insulin') && r.body.test.backup, r.body.health);
  r = await call('vadim', 'GET', `/coach-overview?date=${today}`); ok('and has it in Needs you', r.body.needs.journal.some((x: any) => x.athlete.id === 'lena'));
  r = await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'talked' }); r = await call('lena', 'GET', `/app/journal?date=${today}`); ok('"We talked" opens it', r.body.state === 'on' && !(await sql`SELECT 1 FROM journal_alerts WHERE athlete_id = 'lena' AND handled_at IS NULL`).length, r.body.state);
  r = await begin('ira', { goal: 'stay', diabetes: true }); ok('diabetes without insulin or pills starts at once', r.body.state === 'on', r.body.state);

  // Adults only (decision 0065).
  const born = (who: string, date: string | null, year: number | null) => sql`UPDATE athletes SET birth_date = ${date}, birth_year = ${year} WHERE id = ${who}`, thisYear = new Date().getFullYear(), person = async (who: string) => (await call('vadim', 'GET', '/coach-companion')).body.people.find((x: any) => x.id === who), look = (who: string) => call(who, 'GET', `/app/journal?date=${today}`);
  const years = (y: number, plusDays = 0) => { const d = new Date(`${today}T12:00:00Z`); d.setUTCFullYear(d.getUTCFullYear() - y); d.setUTCDate(d.getUTCDate() + plusDays); return d.toISOString().slice(0, 10); };
  ok('adults we know are never asked', (await look('vera')).body.test.askAge === false);
  await born('vera', null, null); r = await look('vera'); ok('no birth date: the age comes first', r.body.state === 'start' && r.body.test.askAge && !r.body.test.onlyAge);
  ok('and nothing starts without it', (await begin('vera')).status === 400);
  await born('vera', null, thisYear - 18); ok('only a birth year, 18 this year: asked too', (await look('vera')).body.test.askAge === true); await born('vera', null, null);
  r = await step('vera', 'under18'); let [vr] = await sql`SELECT adult, health, height_cm, consent_at FROM companion_settings WHERE athlete_id = 'vera'`;
  ok('no: closed, and only the no is kept', r.body.state === 'closed' && r.body.test.under18 && vr!.adult === false && vr!.health === null && vr!.height_cm === null && vr!.consent_at === null && (await offer('vera')) === null, [r.body, vr]);
  ok('nothing can be started or written', (await begin('vera')).body.state === 'closed' && (await call('vera', 'POST', '/app/journal/entries', { clientId: 'client-teen', date: today, body: 'soup' })).status === 403);
  ok('Members says so', (await person('vera')).under18 === 'said' && (await person('vera')).food === 'off' && (await page()).body.challenges[0].under18 === 1 && !(await page()).body.testers.some((x: any) => x.id === 'vera'));
  r = await step('vera', 'again'); ok('a slip can be corrected', r.body.state === 'start' && r.body.test.askAge); await step('vera', 'under18'); await step('vera', 'not_now'); ok('"Got it" takes the tab away, the workouts stay', !(await has('vera')) && (await call('vera', 'GET', '/app/me')).body.features.workouts === true);
  await whole(false); await whole(true); ok('the challenge switch does not bring it back', !(await has('vera')));
  r = await give('vera', 'assistant'); ok('a coach turns it on again: asked once more', r.status === 200 && (await look('vera')).body.test.askAge === true && (await person('vera')).under18 === null, r.body);
  r = await step('vera', 'adult'); ok('yes: the questions follow', r.body.state === 'start' && !r.body.test.askAge); ok('and it is not asked twice', (await step('vera', 'under18')).status === 403);
  await born('vera', years(18, 1), thisYear - 18); ok('a birth date under 18 counts more than their yes: no tab', !(await has('vera')) && (await person('vera')).under18 === 'known' && (await begin('vera')).status === 403 && (await give('vera', 'assistant')).status === 400);
  await born('vera', years(18), thisYear - 18); ok('on the 18th birthday it opens', (await has('vera')) && (await look('vera')).body.state === 'start');
  await born('anna', null, null); r = await look('anna'); ok('someone who already started is asked only that, without the card', r.body.state === 'start' && r.body.test.onlyAge && !r.body.kept && (await offer('anna')) === null, r.body);
  r = await step('anna', 'under18'); ok('under 18: closed, nothing deleted', r.body.state === 'closed' && r.body.agreedBefore && (await sql`SELECT 1 FROM journal_weights WHERE athlete_id = 'anna'`).length === 1); await step('anna', 'again');
  r = await step('anna', 'adult'); ok('18 or older: goes on where they were', r.body.state === 'on' && r.body.weight.value === 158 && r.body.test.goal === 'lose', r.body); await born('anna', null, 1980);
  await sql`DELETE FROM companion_settings WHERE athlete_id = 'masha'`; await born('masha', years(15), thisYear - 15); await sql`INSERT INTO challenge_members (challenge_id, athlete_id) VALUES (${jan}, 'masha')`;
  ok('a teenager in the challenge never gets it', !(await has('masha')) && (await offer('masha')) === null && (await call('masha', 'GET', '/app/me')).body.features.workouts === true && (await give('masha', 'assistant')).status === 400);
  r = await give('masha', 'coaching', { coachId: 'olga' }); ok('1:1 coaching stays possible, with a talk first', r.status === 200 && (await call('masha', 'POST', '/app/journal/start', START)).body.state === 'waiting', r.body);
  await call('masha', 'POST', '/app/journal/erase', { date: today, confirm: 'DELETE' }); await sql`DELETE FROM companion_settings WHERE athlete_id = 'masha'`; await sql`DELETE FROM journal_events WHERE athlete_id = 'masha'`; await sql`DELETE FROM challenge_members WHERE athlete_id = 'masha'`; await born('masha', null, 1980); await born('vera', null, 1980);

  // Reading, limits, and who sees what.
  const gwrite = async (who: string, body: string) => { const e = await call(who, 'POST', '/app/journal/entries', { clientId: `client-${++n}-abc`, date: today, body, seconds: 5, timeZone: 'America/New_York' }); return e.body.status === 'pending' ? call(who, 'POST', '/app/journal/think', { id: e.body.id }) : e; };
  const privateBefore = (await call('vadim', 'GET', '/coach-companion')).body.ai.spending.spentUsd;
  r = await gwrite('anna', 'two eggs'); ok('an entry is read', r.body.status === 'done', r.body);
  ok('both see it, others do not', (await call('olga', 'GET', '/coach-journal?athleteId=anna')).body.days[0].entries.length === 1 && (await call('vadim', 'GET', '/coach-journal?athleteId=anna')).status === 200 && (await call('pat', 'GET', '/coach-journal?athleteId=anna')).status === 403 && (await call('lena', 'GET', '/coach-journal?athleteId=anna')).status === 403);
  r = await page(); ok("the test's money is counted apart", r.body.spending.spentUsd > 0 && r.body.spending.perDayUsd > 0 && r.body.testers.find((x: any) => x.id === 'anna').costUsd > 0 && (await call('vadim', 'GET', '/coach-companion')).body.ai.spending.spentUsd === privateBefore, r.body.limits);
  ok('no email or phone on the page', !/example\.test/.test(JSON.stringify(r.body)));
  await limits({ personLimitUsd: 0.01 }); let count = asked.length; r = await gwrite('anna', 'toast'); ok('at the limit per person: saved, Claude not asked', r.body.status === 'failed' && asked.length === count);
  ok('someone else goes on', (await gwrite('ira', 'rice')).body.status === 'done');
  await limits({ personLimitUsd: 8, monthLimitUsd: 0.05 }); count = asked.length; await gwrite('ira', 'rice'); ok('at the limit for the test nobody asks Claude', asked.length === count);
  await limits({ monthLimitUsd: 75 });

  // Goals and weight.
  r = await call('anna', 'POST', '/app/journal/choice', { date: today, goal: 'gain' }); ok('they change the goal themselves', r.body.test.goal === 'gain');
  r = await call('vadim', 'POST', '/coach-food-test/person', { athleteId: 'anna', goal: 'lose' }); ok('and both coaches can', r.body.testers.find((x: any) => x.id === 'anna').goal === 'lose', r.body);
  r = await my('anna', { calories: true, fiber: true }); ok('Food Assistant: their own switches from the first day', r.body.numbers.calories && r.body.numbers.fiber && !r.body.numbers.macros && r.body.numbers.offerCalories, r.body.numbers);
  await call('anna', 'POST', '/app/journal/weight', { date: later(1), value: 113 }); r = await call('anna', 'GET', `/app/journal?date=${today}`); ok('one low number does not change the goal', r.body.test.goal === 'lose', r.body.test);
  await call('anna', 'POST', '/app/journal/weight', { date: today, value: 112 }); r = await call('anna', 'GET', `/app/journal?date=${today}`);
  const lowNotes = (j: any) => j.notes.filter((x: any) => x.body.includes('no need to eat less')).length;
  ok('low for the height: the goal stays, with a word on how it works now', r.body.test.goal === 'lose' && r.body.test.canLose && r.body.test.lowWeight && lowNotes(r.body) === 1, [r.body.test, r.body.notes]);
  ok('and no calories, not even switched on before; the rest stays', !r.body.numbers.calories && !r.body.numbers.offerCalories && r.body.numbers.fiber && !r.body.day?.kcal && (await my('anna', { calories: true })).status === 403, r.body.numbers);
  ok('Olga sees it on the page', (await page()).body.testers.find((x: any) => x.id === 'anna').lowWeight === true);
  r = await call('olga', 'GET', '/coach-journal?athleteId=anna'); ok('and on the graph the goal is eating about even', JSON.stringify(r.body).includes('"band":{"low":-0.14,"high":0.14}'), r.body.balance);
  await call('anna', 'POST', '/app/journal/weight', { date: today, value: 111 }); r = await call('anna', 'GET', `/app/journal?date=${today}`); ok('said once', lowNotes(r.body) === 1);
  await call('anna', 'POST', '/app/journal/weight', { date: later(1), value: 100 }); await call('anna', 'POST', '/app/journal/weight', { date: today, value: 100 }); r = await call('anna', 'GET', `/app/journal?date=${today}`);
  ok('far too low: the goal moves to staying, and says why', r.body.test.goal === 'stay' && !r.body.test.canLose && r.body.notes.some((x: any) => x.body.includes('your goal is "Stay')), [r.body.test, r.body.notes]);
  ok('and cannot be put back', (await call('anna', 'POST', '/app/journal/choice', { date: today, goal: 'lose' })).status === 400);

  // Pause, own end date, the end.
  r = await step('anna', 'pause'); ok('they can pause', r.body.state === 'paused' && (await call('anna', 'POST', '/app/journal/entries', { clientId: 'client-paused', date: today, body: 'x' })).status === 403);
  r = await step('anna', 'resume'); ok('and come back', r.body.state === 'on');
  await limits({ until: later(1) }); r = await call('ira', 'GET', `/app/journal?date=${today}`); ok('after the last day it ends, the records stay', r.body.state === 'ended' && (await call('olga', 'GET', '/coach-journal?athleteId=ira')).body.days.length > 0, r.body.state);
  r = await call('olga', 'POST', '/coach-food-test/person', { athleteId: 'ira', until: later(-60) }); ok('Olga extends one person', r.body.testers.find((x: any) => x.id === 'ira').ownUntil && (await call('ira', 'GET', `/app/journal?date=${today}`)).body.state === 'on' && (await call('anna', 'GET', `/app/journal?date=${today}`)).body.state === 'ended', r.body);
  await limits({ until: later(-30) });

  // Your week.
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${ports.claude}`, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' });
  // The build puts data files in as text; here a hook does the same, so this script can call the server's own code.
  registerHooks({ load: (u, c, next) => (u.endsWith('.gz') ? { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(readFileSync(fileURLToPath(u)).toString('base64'))}` } : next(u, c)) });
  const { makeWeeks } = await import('../fitness/food-week'), { allSettings } = await import('../fitness/companion'), { localClock, mondayOf } = await import('@workspace/fitness-core');
  const monday = mondayOf(localClock(new Date(), 'America/New_York').date), at10 = new Date(`${monday}T15:00:00Z`), before7 = (k: number) => new Date(Date.parse(`${monday}T12:00:00Z`) - k * 86400000).toISOString().slice(0, 10);
  const week = async () => makeWeeks((await allSettings()).filter((x) => ['lena', 'ira'].includes(x.athleteId)), at10);
  for (const who of ['lena', 'ira']) for (const k of [2, 3]) await sql`INSERT INTO journal_entries (athlete_id, client_id, date, at, status, is_food, body, title) VALUES (${who}, ${`week-${k}`}, ${before7(k)}, ${`${before7(k)}T19:00:00Z`}, 'done', true, 'soup', 'Soup')`;
  ok('two written days are too few', (await week()) === 0 && !weekAsked.length);
  for (const who of ['lena', 'ira']) await sql`INSERT INTO journal_entries (athlete_id, client_id, date, at, status, is_food, body, title) VALUES (${who}, 'week-5', ${before7(5)}, ${`${before7(5)}T19:00:00Z`}, 'done', true, 'soup', 'Soup')`;
  let patterns = (await page()).body.patterns; ok('the first patterns are there, all off until a coach approves', patterns.length === 6 && patterns.every((x: any) => !x.active && x.ideas.length >= 2), patterns);
  const pattern = (b: object, who = 'olga') => call(who, 'POST', '/coach-food-test/pattern', b), idea = (b: object) => call('olga', 'POST', '/coach-food-test/idea', b);
  ok('a member cannot change them', (await pattern({ id: patterns[1].id, active: true }, 'lena')).status === 403);
  ok('a new pattern needs all its texts', (await pattern({ name: 'x', sees: 'y', whyEn: 'z' })).status === 400);
  r = await pattern({ name: 'Mine', sees: 'Something', whyEn: 'Because', whyRu: 'Потому что' }); const mineP = r.body.patterns.at(-1); ok('a pattern without ideas cannot be switched on', mineP.name === 'Mine' && (await pattern({ id: mineP.id, active: true })).status === 400);
  r = await idea({ patternId: mineP.id, en: 'One', ru: 'Раз' }); r = await pattern({ id: mineP.id, up: true }); ok('moved up in the order', r.body.patterns.map((x: any) => x.name).indexOf('Mine') === 5, r.body.patterns.map((x: any) => x.name));
  r = await pattern({ id: mineP.id, remove: true }); ok('and removed', r.body.patterns.length === 6);
  const P = patterns[1];
  await pattern({ id: P.id, active: true }); await idea({ id: P.ideas[0].id, en: 'Protein at breakfast, three times.', ru: 'Белок на завтрак три раза.' });
  r = await call('olga', 'POST', '/coach-food-test/idea', { patternId: P.id, en: 'Only English' }); ok('an idea needs both languages', r.status === 400);
  await sql`UPDATE companion_settings SET health = jsonb_set(health, '{allergies}', '"mushrooms"') WHERE athlete_id = 'lena'`;
  ok('made once for each', (await week()) === 2 && (await week()) === 0 && weekAsked.length === 2, weekAsked.length);
  ok('Claude gets the approved pattern only, the facts, what they never eat, and no name', weekAsked[0]!.includes('idea 1: Protein at breakfast') && !weekAsked[0]!.includes('Pattern 2') && weekAsked[0]!.includes('Their balance compared with their goal: not known yet') && weekAsked.some((x) => x.includes('mushrooms')) && !/Lena|Ira |example/.test(weekAsked.join()), weekAsked[0]);
  r = await call('lena', 'GET', `/app/journal?date=${today}`); const lw = r.body.week; ok('Your week: why it matters and two ideas, in their language', lw?.well && lw.why === P.whyRu && lw.ideas.length === 2 && lw.ideas[0] === 'Белок на завтрак три раза.' && lw.ideas[1] === P.ideas[1].ru, lw);
  r = await call('lena', 'POST', '/app/journal/week', { date: today, id: lw.id, idea: 'second' }); ok('the one they chose becomes something they try', r.body.week.ideaReply === 'second' && r.body.notes.some((x: any) => x.kind === 'try' && x.reply === 'yes' && x.body === lw.ideas[1]) && !r.body.notes.some((x: any) => x.body === lw.ideas[0]), r.body.notes);
  ok('and is counted for that idea', (await page()).body.patterns[1].ideas.slice(0, 2).map((x: any) => x.accepted).join() === '0,1');
  r = await call('lena', 'POST', '/app/journal/week', { date: today, id: lw.id, avoid: 'творог' }); ok('what they never eat is remembered', r.body.test.avoid === 'mushrooms; творог', r.body.test);
  r = await call('ira', 'POST', '/app/journal/week', { date: today, id: lw.id, blocker: 'x' }); ok("nobody answers someone else's week", r.status === 404);
  r = await call('lena', 'POST', '/app/journal/week', { date: today, id: lw.id, blocker: 'Забываю взвеситься' }); ok('what got in the way is saved', r.body.week.blocker === 'Забываю взвеситься');
  r = await page('vadim'); ok('and both read it on the page', r.body.answers[0]?.text === 'Забываю взвеситься' && r.body.answers[0].name === 'Lena Group', r.body.answers);
  const iw = (await call('ira', 'GET', `/app/journal?date=${today}`)).body.week; r = await call('ira', 'POST', '/app/journal/week', { date: today, id: iw.id, blocker: 'I made myself throw up' });
  ok('words that need a person: fixed help text, paused, both told', r.body.quiet && r.body.week.support?.includes('866-662-1235') && r.body.week.ideas.length === 0 && r.body.week.why === null && r.body.balance.state === 'resting' && (await until(async () => mails().some((m) => m.includes('vadim@') && m.includes('a=ira')))), r.body.week);
  await sql`DELETE FROM journal_weeks WHERE athlete_id = 'lena'`; claudeWeek = { well: 'You ate 1,200 calories.', standsOut: '', pattern: 7, ideas: [70] };
  for (let k = 0; k < 5; k++) await week(); ok('a week that breaks the rules is never shown, and tried three times at most', weekAsked.length === 5 && (await call('lena', 'GET', `/app/journal?date=${today}`)).body.week === null, weekAsked.length);
  // Now, asked for by a coach: with ideas they saw this month left out, and only that pattern's own ideas.
  claudeWeek = { well: 'You wrote on three days.', standsOut: 'Little protein on three days.', pattern: 1, ideas: [99, 1] };
  await call('lena', 'POST', '/app/journal/entries', { clientId: 'client-now-1', date: today, body: 'soup', seconds: 5 });
  ok('nobody else can ask for it', (await call('pat', 'POST', '/coach-food-test/person', { athleteId: 'lena', week: true })).status === 403);
  await call('olga', 'POST', '/coach-food-test/person', { athleteId: 'lena', week: true });
  ok('a coach gets the week at once', await until(async () => { const x = (await call('lena', 'GET', `/app/journal?date=${today}`)).body.week; return x?.well === 'You wrote on three days.' && x.ideas.length === 1 && x.ideaReply === null; }), (await call('lena', 'GET', `/app/journal?date=${today}`)).body.week);
  r = await call('lena', 'POST', '/app/journal/week', { date: today, id: (await call('lena', 'GET', `/app/journal?date=${today}`)).body.week.id, idea: 'no' }); ok('neither is an answer too', r.body.week.ideaReply === 'no');

  // Goal weight, and what they never eat.
  await call('lena', 'POST', '/app/journal/choice', { date: today, goal: 'lose' });
  ok('a goal weight above today is refused', (await call('lena', 'POST', '/app/journal/choice', { date: today, goalWeight: 170 })).status === 400);
  ok('and one that is low for the height', (await call('lena', 'POST', '/app/journal/choice', { date: today, goalWeight: 105 })).status === 400);
  r = await call('lena', 'POST', '/app/journal/choice', { date: today, goalWeight: 150 }); ok('a sensible one is kept', r.body.test.goalWeight === 150 && r.body.test.goal === 'lose', r.body.test);
  await call('lena', 'POST', '/app/journal/weight', { date: later(1), value: 149 }); r = await call('lena', 'POST', '/app/journal/weight', { date: today, value: 149 });
  ok('reached: the goal becomes staying there, and they are told', r.body.test.goal === 'stay' && r.body.test.goalWeight === null && r.body.notes.some((x: any) => x.body.includes('цель по весу достигнута')), [r.body.test, r.body.notes]);
  claudeSays = entry({ isFood: false, foods: [], question: '', reply: '', avoids: 'свинину' }); await gwrite('lena', 'свинину не ем никогда'); r = await call('lena', 'GET', `/app/journal?date=${today}`); ok('said in passing: remembered too', r.body.test.avoid.endsWith('; свинину'), r.body.test.avoid);
  r = await call('lena', 'POST', '/app/journal/choice', { date: today, avoid: 'орехи' }); ok('and they can change it', r.body.test.avoid === 'орехи');

  // Messages that don't belong here (decision 0060).
  const say = (o: object) => { claudeSays = entry({ isFood: false, foods: [], question: '', reply: 'CLAUDE-WORDS', safety: 'none', ...o }); }, flags = async (who = 'olga') => (await page(who)).body.flags;
  const mailsBefore = mails().filter((m) => m.includes('a=lena')).length;
  say({ misuse: 'off_topic' }); r = await gwrite('lena', 'Кто выиграет выборы?'); ok('off topic: fixed polite words, not Claude\'s', r.body.reply?.startsWith('Здесь я помогаю только с едой') && r.body.support, r.body);
  const found = await flags(); ok('and the coaches see what was written', found.length === 1 && found[0].text === 'Кто выиграет выборы?' && found[0].warnings === 0 && found[0].draft.includes('отключим') && (await flags('vadim')).length === 1, found);
  ok('without an email, and nobody is asked to call', mails().filter((m) => m.includes('a=lena')).length === mailsBefore && !(await page()).body.testers.find((x: any) => x.id === 'lena').alerts.length);
  r = await call('lena', 'GET', `/app/journal?date=${today}`); ok('the graph and the replies go on', r.body.balance.state !== 'resting' && !r.body.quiet, r.body.balance?.state);
  r = await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'closeAlert', id: found[0].id, text: 'Nothing wrong with it' }); ok('"It\'s fine" closes it', !(await flags()).length);
  claudeSays = entry({ misuse: 'off_topic' }); r = await gwrite('lena', 'два яйца, а кто выиграет?'); ok('with food in it, a stray remark is not worth a word', r.body.reply === null && r.body.foods.length === 1 && !(await flags()).length, r.body);
  claudeSays = entry({ misuse: 'rude' }); r = await gwrite('lena', 'два яйца, идиоты'); ok('rude next to food: the food counts, and a polite word', r.body.foods.length === 1 && r.body.reply?.startsWith('Давай по-доброму'), r.body);
  ok('rude: both get an email, without the words', await until(async () => mails().filter((m) => m.includes('a=lena')).length === mailsBefore + 2) && !mails().join().includes('идиоты'), mails().length);
  // The development server only writes emails to its log, so it never counts one as sent.
  await sql`UPDATE journal_alerts SET emailed_at = now() WHERE athlete_id = 'lena' AND kind = 'rude'`;
  say({ misuse: 'inappropriate' }); await gwrite('lena', 'xxx'); await new Promise((x) => setTimeout(x, 400)); ok('one email a day at most', mails().filter((m) => m.includes('a=lena')).length === mailsBefore + 2);
  say({ misuse: 'rude', safety: 'distress' }); r = await gwrite('lena', 'ненавижу себя и вас'); ok('someone who struggles is never told off', r.body.reply?.startsWith('Звучит тяжело') && (await flags()).length === 2, r.body);
  ok('others cannot warn', (await call('pat', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'warn', text: 'x' })).status === 403 && (await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'warn', text: ' ' })).status === 400);
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'warn', text: 'Пожалуйста, по теме.' }); r = await call('lena', 'GET', `/app/journal?date=${today}`);
  ok('the warning is at the top of Food, and the flags are closed', r.body.notes.some((x: any) => x.body === 'Пожалуйста, по теме.') && !(await flags()).length, r.body.notes);
  r = await call('olga', 'GET', '/coach-journal?athleteId=lena'); ok('counted, and the safety alert is still open', r.body.warnings === 1 && r.body.alerts.some((x: any) => !x.handledAt && !x.misuse), r.body.alerts);
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'talked' });
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'switchOff' }); const askedBefore = asked.length; r = await gwrite('lena', 'суп');
  ok('switched off: saved, and Claude is not asked', r.body.status === 'saved' && asked.length === askedBefore && (await call('lena', 'GET', `/app/journal?date=${today}`)).body.assistantOff === true, r.body);
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'talked' }); ok('"We talked" does not switch it on', (await call('olga', 'GET', '/coach-journal?athleteId=lena')).body.assistantOff === true);
  r = await gwrite('lena', 'хочу умереть'); ok('words that need a person still work', r.body.reply?.includes('988') && (await call('olga', 'GET', '/coach-journal?athleteId=lena')).body.assistantOff === true, r.body);
  r = await call('lena', 'POST', '/app/journal/erase', { date: today, confirm: 'DELETE' }); await begin('lena', { goal: 'stay' }); ok('starting over does not switch it on either', (await call('lena', 'GET', `/app/journal?date=${today}`)).body.assistantOff === true);
  await call('olga', 'POST', '/coach-journal/action', { athleteId: 'lena', action: 'resume' }); claudeSays = entry({}); ok('a coach does', (await gwrite('lena', 'суп')).body.status === 'done');

  // The two versions, there and back.
  r = await give('ira', 'coaching'); ok('1:1 coaching needs a coach', r.status === 400);
  r = await give('ira', 'coaching', { coachId: 'olga' }); ok('from Food Assistant to 1:1: a new OK first, also for a coach who read it before', r.body.state === 'start' && (await call('olga', 'GET', '/coach-journal?athleteId=ira')).status === 403 && (await call('ira', 'GET', `/app/journal?date=${today}`)).body.kept === true, r.body);
  r = await call('ira', 'POST', '/app/journal/start', START); ok('then only that coach reads it, with the old entries', r.body.state === 'on' && !r.body.test && (await call('olga', 'GET', '/coach-journal?athleteId=ira')).body.days.length > 0 && (await call('vadim', 'GET', '/coach-journal?athleteId=ira')).status === 403, r.body.state);
  await whole(false); await whole(true); ok('the challenge switch leaves 1:1 alone', (await call('vadim', 'GET', '/coach-companion')).body.people.find((x: any) => x.id === 'ira').food === 'coaching' && (await page()).body.challenges[0].coaching === 1);
  await give('anna', 'off'); await give('anna', 'assistant'); ok('off and on again: the same readers, so their OK still counts', (await call('anna', 'GET', `/app/journal?date=${today}`)).body.state === 'on');
  await limits({ until: later(1) }); ok('after the last day it cannot be turned on', (await give('vera', 'off')).status === 200 && (await give('vera', 'assistant')).status === 400); await limits({ until: later(-30) });

  // Emails before the money runs out.
  const mailer = (await import('nodemailer')).default, sentMails: any[] = [], real = mailer.createTransport; mailer.createTransport = (() => ({ sendMail: async (m: any) => { sentMails.push(m); } })) as never;
  Object.assign(process.env, { SMTP_USER: 'x', SMTP_PASS: 'x' }); const { warnOfLimit } = await import('../fitness/food-test');
  await warnOfLimit(); ok('no warning while there is plenty', !sentMails.length);
  const spentNow = (await page()).body.spending.spentUsd; await limits({ monthLimitUsd: Math.round(spentNow * 110) / 100 }); await warnOfLimit(); await warnOfLimit();
  ok('one email to both at 80%', sentMails.length === 2 && sentMails.map((m) => m.to).sort().join() === 'olga@example.test,vadim@example.test', sentMails);
  sentMails.length = 0; await limits({ monthLimitUsd: 0.01 }); await warnOfLimit(); await warnOfLimit(); ok('and one when it is reached, with a limit that would do', sentMails.length === 2 && /\$25 would be enough/.test(sentMails[0].text) && /limit is reached/.test(sentMails[0].subject), sentMails);
  sentMails.length = 0; await limits({ monthLimitUsd: 75, personLimitUsd: 0.05 }); const heavy = (await sql`SELECT count(*)::int AS n FROM (SELECT 1 FROM ai_runs WHERE test AND at >= date_trunc('month', now()) GROUP BY athlete_id HAVING sum(cost_usd) >= 0.04) x`)[0]!.n; await warnOfLimit(); await warnOfLimit(); ok('and one about each person close to the limit per person', heavy > 0 && sentMails.length === heavy * 2 && !/@|Group/.test(sentMails[0].text), [heavy, sentMails]); await limits({ personLimitUsd: 8 });
  delete process.env.SMTP_USER; delete process.env.SMTP_PASS; mailer.createTransport = real; await limits({ monthLimitUsd: 75 });

  r = await call('anna', 'POST', '/app/journal/erase', { date: today, confirm: 'DELETE' }); const [gone] = await sql`SELECT * FROM companion_settings WHERE athlete_id = 'anna'`;
  ok('they can delete everything', r.body.state === 'start' && gone!.height_cm === null && gone!.goal_band === null && gone!.consent_backup_id === null && !(await sql`SELECT 1 FROM journal_entries WHERE athlete_id = 'anna' UNION ALL SELECT 1 FROM journal_weeks WHERE athlete_id = 'anna'`).length, r.body.state);
  r = await call('lena', 'POST', '/app/delete-account', { confirm: 'DELETE' }); ok('deleting the account works in the test', r.status === 200 && !(await sql`SELECT 1 FROM journal_weeks WHERE athlete_id = 'lena'`).length);

  r = await call('masha', 'GET', '/app/me'); ok('after all this the other member still has the app as before', r.body.features.journal === false && r.body.features.workouts === true);
  ok('and no data about them anywhere in the new tables', !(await sql`SELECT 1 FROM companion_settings WHERE athlete_id = 'masha' UNION ALL SELECT 1 FROM journal_events WHERE athlete_id = 'masha' UNION ALL SELECT 1 FROM ai_runs WHERE athlete_id = 'masha'`).length);
} catch (e) { failed++; console.error(e); console.error(log.slice(-1500)); }
finally { server.kill(); claude.close(); usda.close(); await sql.end(); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
