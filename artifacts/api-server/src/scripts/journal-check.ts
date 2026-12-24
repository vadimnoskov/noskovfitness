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
import { createServer, type Server } from 'node:http';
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
const entry = (o: object) => ({ isFood: true, title: 'Eggs', foods: [eggs], question: '', reply: 'Eggs give a solid start with protein.', noteForCoach: '', safety: 'none', ...o });
let claudeSays: object | string = entry({});
const asked: { model: string; text: string; image: boolean }[] = [];
const claude = createServer((req, res) => {
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    const j = JSON.parse(b), c = j.messages[0].content as { type: string; text?: string }[];
    asked.push({ model: j.model, text: c.map((x) => x.text ?? '').join('\n'), image: c.some((x) => x.type === 'image') });
    const stop = claudeSays === 'refusal' ? 'refusal' : 'end_turn';
    const sheet = /You prepare a coach/.test(j.system) ? { summary: 'A steady week.', goingWell: ['Protein at breakfast'], patterns: [{ what: 'Hungry after light lunches', evidence: '2 of 3 days', sure: 'maybe' }], tries: [{ text: 'Add beans to lunch.', why: 'Fiber' }], questions: ['How are evenings?'], watch: [] } : null;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: j.model, stop_reason: stop, stop_sequence: null, content: stop === 'refusal' ? [] : [{ type: 'text', text: JSON.stringify(sheet ?? claudeSays) }], usage: { input_tokens: 3000, output_tokens: 700, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }));
  });
});
const searches: string[] = [];
const usda = createServer((req, res) => { searches.push(new URL(req.url!, 'http://x').searchParams.get('query') ?? ''); res.end(JSON.stringify({ foods: [{ description: 'Egg, whole, cooked, hard-boiled', foodNutrients: [{ nutrientNumber: '208', unitName: 'KCAL', value: 155 }, { nutrientNumber: '203', value: 12.6 }, { nutrientNumber: '204', value: 10.6 }, { nutrientNumber: '205', value: 1.1 }] }] })); });
const ports = { claude: await listen(claude), usda: await listen(usda) };
const api = await new Promise<number>((r) => { const s = tcpServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });

// ---------- people ----------
const people = [['olga', 'Olga Coach', true], ['vadim', 'Vadim Coach', true], ['nina', 'Nina Client', false], ['masha', 'Masha Member', false], ['pat', 'Pat Trainer', false]] as const;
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
const today = new Date().toISOString().slice(0, 10), later = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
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
  r = await call('masha', 'POST', '/coach-companion/settings', { athleteId: 'masha', companion: true, coachId: 'olga' }); ok('a member cannot switch it on', r.status === 403);
  ok('no row was made for a person who only looked', !(await sql`SELECT 1 FROM companion_settings`).length);

  // Switching on.
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', companion: true }); ok('needs a coach first', r.status === 400);
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', companion: true, coachId: 'olga' }); ok('a head coach switches it on', r.status === 200 && r.body.state === 'start', r.body);
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'nina', guidance: 'x' }); ok('but does not write the notes for another coach', r.status === 403);
  r = await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', goal: 'Steady energy', guidance: 'SECRET-GUIDANCE', goalWeight: 140 }); ok('the designated coach does', r.status === 200 && r.body.settings.goal === 'Steady energy', r.body);
  r = await call('vadim', 'POST', '/coach-companion/settings', { athleteId: 'vadim', companion: true, coachId: 'olga' }); ok('a head coach can be a client of the other coach', r.status === 200, r.body);
  r = await call('olga', 'GET', '/coach-journal?athleteId=nina'); ok('no reading before the client agreed', r.status === 403);
  r = await call('nina', 'GET', '/app/me'); ok('the client now has the Journal', r.body.features.journal && r.body.features.workouts);
  r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('and is asked first, with the coach named', r.body.state === 'start' && r.body.coachName === 'Olga', r.body);
  r = await call('nina', 'POST', '/app/journal/entries', { clientId: 'client-early', date: today, body: 'soup' }); ok('nothing is written before the OK', r.status === 403);
  r = await call('nina', 'POST', '/app/journal/start', { ...START, agree: false }); ok('no OK, no start', r.status === 400);
  r = await call('nina', 'POST', '/app/journal/start', START); ok('started', r.body.state === 'on', r.body);

  // An entry.
  r = await write('two boiled eggs');
  ok('read by Claude', r.body.status === 'done' && r.body.title === 'Eggs' && r.body.foods[0].includes('boiled eggs'), r.body);
  ok('no numbers in the first week', r.body.numbers === null && !JSON.stringify(r.body).includes('kcal":{'), r.body);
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
  claudeSays = entry({ reply: 'That is about 400 calories.' }); r = await write('pasta'); ok('a reply with calories is held back', r.body.reply === null && r.body.status === 'done', r.body);
  claudeSays = entry({ reply: 'About 25 g of protein.' }); r = await write('fish'); ok('so are grams while numbers are off', r.body.reply === null, r.body);
  claudeSays = entry({ question: 'One bowl or two?' }); r = await write('soup'); ok('one question', r.body.question === 'One bowl or two?', r.body);
  claudeSays = entry({ question: 'And bread?' });
  await call('nina', 'POST', '/app/journal/entry', { id: r.body.id, action: 'answer', text: 'one' }); const again = await call('nina', 'POST', '/app/journal/think', { id: r.body.id });
  ok('never a second question', again.body.question === 'One bowl or two?' && again.body.answer === 'one' && again.body.status === 'done', again.body);
  await write('a'); await write('b'); r = await write('c'); ok('at most three questions a day', r.body.question === null, r.body);
  claudeSays = 'refusal'; r = await write('stew'); ok('when Claude does not answer, the entry is kept', r.body.status === 'failed' && r.body.body === 'stew', r.body);
  claudeSays = entry({});
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x0e]), Buffer.from('GPS-SECRET-1'), Buffer.from([0xff, 0xdb, 0x00, 0x04, 1, 2, 0xff, 0xda, 0x00, 0x02]), Buffer.alloc(120, 7), Buffer.from([0xff, 0xd9])]);
  r = await write('', { photo: jpeg.toString('base64') }); const pic = r.body.id as string;
  ok('a photo is read', r.body.hasPhoto && asked.at(-1)!.image, r.body);
  const [p] = await sql`SELECT data FROM journal_photos WHERE entry_id = ${pic}`; ok('its location data is gone', !Buffer.from(p!.data as string, 'base64').includes('GPS-SECRET') && Buffer.from(p!.data as string, 'base64').subarray(-2).equals(Buffer.from([0xff, 0xd9])));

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

  // Numbers after the first week.
  r = await call('nina', 'POST', '/app/journal/choice', { date: today, numbers: true }); ok('no choosing numbers in the first week', r.status === 403);
  await sql`UPDATE companion_settings SET started_on = ${later(10)} WHERE athlete_id = 'nina'`;
  r = await call('nina', 'POST', '/app/journal/choice', { date: today, numbers: true }); ok('after it: protein and fiber, never calories', r.body.day.protein.low > 0 && r.body.day.kcal === null && r.body.entries.every((e: any) => !e.numbers?.kcal), r.body.day);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', showCalories: true }); r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('calories only when the coach shows them', r.body.day.kcal?.low > 0);
  await call('olga', 'POST', '/coach-companion/settings', { athleteId: 'nina', showCalories: false, numbers: 'off' }); r = await call('nina', 'GET', `/app/journal?date=${today}`); ok('the coach can turn numbers off', r.body.day === null && !r.body.numbers.canChoose);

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
  r = await call('masha', 'GET', '/app/me'); ok('after all this the other member still has the app as before', r.body.features.journal === false && r.body.features.workouts === true);
  ok('and no data about them anywhere in the new tables', !(await sql`SELECT 1 FROM companion_settings WHERE athlete_id = 'masha' UNION ALL SELECT 1 FROM journal_events WHERE athlete_id = 'masha' UNION ALL SELECT 1 FROM ai_runs WHERE athlete_id = 'masha'`).length);
} catch (e) { failed++; console.error(e); console.error(log.slice(-1500)); }
finally { server.kill(); claude.close(); usda.close(); await sql.end(); }
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
