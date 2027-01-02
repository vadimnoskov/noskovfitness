/**
 * Runs the built server against an EMPTY local test database, with a stand-in for the mail server, and checks what emails
 * from the console promise (decision 0081): who gets one, never twice, never after unsubscribing, never late, and only
 * head coaches see any of it.
 *
 *   DATABASE_URL=postgres://…@localhost/emails_check pnpm --filter @workspace/api-server run check:emails
 *
 * It writes test people, so it refuses any database that isn't on this computer or that already has people in it.
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer as tcpServer } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from '@workspace/fitness-db';

const url = new URL(process.env.DATABASE_URL!);
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Use an empty test database on this computer.');
if ((await sql`SELECT 1 FROM athletes LIMIT 1`).length) throw new Error('This database has people in it. Use an empty one.');
for (const k of Object.keys(process.env)) if (/SMTP/.test(k)) delete process.env[k];

let failed = 0, passed = 0;
const ok = (name: string, pass: unknown, more?: unknown) => { if (pass) passed++; else { failed++; console.log(`FAILED  ${name}`, more === undefined ? '' : JSON.stringify(more).slice(0, 600)); } };
const names = (d: any) => d.people.map((p: any) => p.id).sort().join(' ');

// ---------- people ----------
const tokens: Record<string, string> = {};
await sql`INSERT INTO groups (id, name) VALUES ('family', 'Family'), ('home', 'Home')`;
const add = async (id: string, o: { coach?: boolean; family?: boolean; ru?: boolean; birth?: number; archived?: boolean; email?: null } = {}) => {
  await sql`INSERT INTO athletes (id, name, sex, is_coach, email, birth_year, language, archived_at, joined_at) VALUES (${id}, ${`${id[0]!.toUpperCase()}${id.slice(1)} Test`}, 'female', ${!!o.coach}, ${o.email === null ? null : `${id}@Example.test`}, ${o.birth ?? 1980}, ${o.ru ? 'ru' : 'en'}, ${o.archived ? new Date() : null}, now() - interval '5 days')`;
  await sql`INSERT INTO group_members (group_id, athlete_id) VALUES (${o.coach || o.family ? 'family' : 'home'}, ${id})`;
  const t = randomBytes(24).toString('base64url'); tokens[id] = t;
  await sql`INSERT INTO sessions (token_hash, athlete_id, expires_at) VALUES (${createHash('sha256').update(t).digest('hex')}, ${id}, now() + interval '1 day')`;
};
await add('olga', { coach: true }); await add('son', { family: true }); await add('kid', { birth: new Date().getFullYear() - 15 }); await add('gone', { archived: true }); await add('nomail', { email: null });
await add('anna'); await add('ira', { ru: true }); await add('lena'); await add('member');
const [c] = await sql`INSERT INTO challenges (name, starts, ends) VALUES ('January challenge', '2027-01-03', '2027-01-31') RETURNING id`;
await sql`INSERT INTO challenges (name, starts, ends) VALUES ('Test challenge', '2027-01-03', '2027-01-31')`;
for (const id of ['olga', 'son', 'kid', 'gone', 'nomail', 'anna', 'ira', 'lena']) await sql`INSERT INTO challenge_members (challenge_id, athlete_id) VALUES (${c!.id}, ${id})`;
await sql`INSERT INTO memberships (athlete_id, status) VALUES ('anna', 'trialing'), ('ira', 'canceled')`;
await sql`INSERT INTO app_visits (id, visitor_id, athlete_id, platform, from_icon, started_at) VALUES ('v1', 'p1', 'anna', 'web', true, now() - interval '4 days'), ('v2', 'p2', 'ira', 'web', false, now() - interval '5 days')`;

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist/index.mjs');
let out = '';
async function start(more: Record<string, string> = {}) {
  const port = await new Promise<number>((r) => { const s = tcpServer(); s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => r(p)); }); });
  const server = spawn(process.execPath, [dist], { env: { ...process.env, NODE_ENV: 'development', PORT: String(port), APP_PASSWORD: 'x', PUBLIC_APP_URL: 'https://app.example.test', NO_PROXY: '127.0.0.1,localhost', ...more } as Record<string, string>, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => (out += d)); server.stderr.on('data', (d) => (out += d));
  await until(async () => (await fetch(`http://127.0.0.1:${port}/api/healthz`)).ok);
  return { port, stop: () => new Promise<void>((r) => { server.once('exit', () => r()); server.kill(); }) };
}
const until = async (f: () => Promise<unknown>) => { for (let i = 0; i < 100; i++) { if (await f().catch(() => false)) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
const clean = () => out.replace(/\u001b\[\d+m/g, '');
/** The development server writes each email it would send to its log. */
const mails = () => [...clean().matchAll(/email \(not sent[^\n]*\n(?:\s+to: "([^"]+)"\n)\s+subject: "([^\n]*)"\n\s+text: ([\s\S]*?)(?=\n\[|$)/g)].map((m) => ({ to: m[1]!, subject: m[2]!, text: m[3]! }));

let s = await start();
const call = async (who: string, method: 'GET' | 'POST', p: string, body?: object) => {
  const r = await fetch(`http://127.0.0.1:${s.port}/api/fitness${p}`, { method, headers: { authorization: `Bearer ${tokens[who]}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: (await r.json().catch(() => ({}))) as any };
};
const act = (id: string, action: string, more: object = {}) => call('olga', 'POST', '/coach-emails/action', { id, action, ...more });
const open = async (id: string) => (await call('olga', 'GET', `/coach-emails/one?id=${id}`)).body;
const soon = () => new Date(Date.now() - 1000).toISOString();

try {
  // ---------- the welcome series ----------
  await until(async () => (await sql`SELECT 1 FROM emails`).length);
  const l = (await call('olga', 'GET', '/coach-emails')).body;
  ok('eight welcome emails, all drafts', l.emails?.length === 8 && l.emails.every((e: any) => e.status === 'draft' && e.series && e.bodyRu), l);
  ok('for the challenge that has people, not the test one', l.emails?.every((e: any) => e.challengeId === c!.id));
  const by = Object.fromEntries(l.emails.map((e: any) => [`${e.sendAt.slice(0, 10)} ${e.who}`, e]));
  ok('9 AM in New York', l.emails.every((e: any) => e.sendAt.slice(11, 16) === '14:00'));
  const [all, inn, outt, card, nocard] = await Promise.all(['2027-01-07 all', '2027-01-04 in', '2027-01-04 out', '2027-02-02 card', '2027-02-02 nocard'].map((k) => open(by[k].id)));
  ok('everyone: no coach, family, child, archived, or address missing', names(all) === 'anna ira lena', all.people);
  ok('have been in the app', names(inn) === 'anna', inn.people); ok('not in yet', names(outt) === 'ira lena', outt.people);
  ok('card on file', names(card) === 'anna', card.people); ok('no card, also a cancelled one', names(nocard) === 'ira lena', nocard.people);

  // ---------- who may ----------
  ok('a member sees nothing', (await call('anna', 'GET', '/coach-emails')).status === 403);
  ok('nor one email', (await call('anna', 'GET', `/coach-emails/one?id=${all.email.id}`)).status === 403);
  ok('nor sends', (await call('anna', 'POST', '/coach-emails/action', { id: all.email.id, action: 'schedule', sendAt: soon(), people: 3 })).status === 403);
  ok('nor writes', (await call('anna', 'POST', '/coach-emails/save', { series: null, subject: 'x', body: 'y', subjectRu: '', bodyRu: '', list: 'members', challengeId: null, who: 'all', sendAt: null })).status === 403);

  // ---------- writing and scheduling ----------
  const draft = { series: null, subject: 'Hello {name}', body: 'Hi {name}!\n\n[[Open]](https://app.noskovfitness.com/app/)\n\n[Blog](https://noskovfitness.com/blog)', subjectRu: '', bodyRu: '', list: 'members', challengeId: null, who: 'all', sendAt: null };
  const mine = (await call('olga', 'POST', '/coach-emails/save', draft)).body;
  ok('all members', names(mine) === 'anna ira lena member', mine);
  const id = mine.email.id as string;
  ok('a deleted challenge is nobody', (await call('olga', 'POST', '/coach-emails/save', { ...draft, list: 'challenge' })).status === 400);
  ok('a wrong count asks again', (await act(id, 'schedule', { sendAt: soon(), people: 3 })).status === 409);
  ok('not in the past', (await act(id, 'schedule', { sendAt: '2020-01-01T00:00:00Z', people: 4 })).status === 400);
  ok('later is scheduled', (await act(id, 'schedule', { sendAt: new Date(Date.now() + 864e5).toISOString(), people: 4 })).body.detail?.email.status === 'scheduled');
  ok('a scheduled one is locked', (await call('olga', 'POST', '/coach-emails/save', { ...draft, id, body: 'x' })).status === 400);
  ok('and cannot be deleted', (await act(id, 'delete')).status === 400);
  ok('off the schedule', (await act(id, 'unschedule')).body.detail?.email.status === 'draft');
  ok('nothing has gone out so far', mails().length === 0, mails());
  const t = await act(all.email.id, 'test', { lang: 'ru' });
  await until(async () => mails().length === 1);
  ok('a test goes to the coach alone, in Russian', t.status === 200 && mails().length === 1 && /olga@/i.test(mails()[0]!.to) && /^Test: Почему/.test(mails()[0]!.subject), [t, mails()]);

  // ---------- going out ----------
  ok('someone asked by mail to stop', (await act(id, 'stop', { athleteId: 'member' })).body.detail?.people.length === 3);
  const g = await act(all.email.id, 'schedule', { sendAt: soon(), people: 3 });
  ok('goes out at once when the time is now', g.status === 200, g);
  ok('sent', await until(async () => (await open(all.email.id)).email.status === 'sent'), await open(all.email.id));
  const went = mails().slice(1);
  ok('one each', went.map((m) => m.to.toLowerCase()).sort().join(' ') === 'anna@example.test ira@example.test lena@example.test', went.map((m) => m.to));
  ok('each in their language', /Почему/.test(went.find((m) => /^ira/.test(m.to))!.subject) && /Why is it/.test(went.find((m) => /^anna/.test(m.to))!.subject));
  ok('first names', /Hi Anna!/.test(went.find((m) => /^anna/.test(m.to))!.text));
  await sql`UPDATE emails SET status = 'sending' WHERE id = ${all.email.id}`;
  await s.stop(); s = await start();
  await until(async () => (await open(all.email.id)).email.status === 'sent');
  ok('a restart halfway sends nobody the same one twice', (await open(all.email.id)).email.status === 'sent' && mails().length === 4, mails().length);
  ok('the series is not added again', (await sql`SELECT 1 FROM emails WHERE series IS NOT NULL`).length === 8);

  // ---------- links ----------
  const sends = Object.fromEntries((await sql`SELECT athlete_id, id FROM email_sends`).map((r) => [r.athlete_id, r.id]));
  const at = `http://127.0.0.1:${s.port}/api/fitness/e`, go = (p: string, method = 'GET', body?: URLSearchParams) => fetch(`${at}${p}`, { method, redirect: 'manual', body });
  const click = await go(`/c/${sends.anna}/0`);
  ok('a link leads where it was written, without signing in', click.status === 302 && click.headers.get('location') === 'https://app.noskovfitness.com/app/', click.headers.get('location'));
  ok('a made-up place leads home', (await go(`/c/${sends.anna}/9`)).headers.get('location') === 'https://app.example.test/app/' && (await go('/c/nope/0')).headers.get('location') === 'https://app.example.test/app/');
  const page = await (await go(`/u/${sends.lena}`)).text();
  ok('opening the unsubscribe page changes nothing', /Stop getting/.test(page) && !(await sql`SELECT 1 FROM email_stops WHERE address = 'lena@example.test'`).length, page);
  ok('the button does', /unsubscribed/.test(await (await go(`/u/${sends.lena}`, 'POST')).text()));
  await go(`/u/${sends.ira}`, 'POST', new URLSearchParams({ 'List-Unsubscribe': 'One-Click' }));
  ok("so does Gmail's own button", (await sql`SELECT 1 FROM email_stops`).length === 3);
  const after = await open(all.email.id);
  ok('counted', after.email.results.sent === 3 && after.email.results.clicked === 1 && after.email.results.unsubscribed === 2 && after.email.results.failed === 0, after.email.results);
  ok('nobody who stopped is on a list again', names(await open(id)) === 'anna');

  // ---------- too late ----------
  await sql`UPDATE emails SET status = 'scheduled', send_at = now() - interval '7 hours' WHERE id = ${id}`;
  await s.stop(); s = await start();
  ok('seven hours late is not sent', await until(async () => (await open(id)).email.status === 'missed') && mails().length === 4);

  // ---------- a mail server that refuses ----------
  await s.stop();
  await sql`UPDATE emails SET status = 'scheduled', send_at = now() WHERE id = ${id}`;
  s = await start({ MARKETING_SMTP_HOST: '127.0.0.1', MARKETING_SMTP_USER: 'u', MARKETING_SMTP_PASS: 'p', MARKETING_FROM: 'olga@news.example.test' });
  ok('a refused one is kept, with the reason, and tried again later', await until(async () => { const d = await open(id); return d.email.status === 'sending' && d.people[0]?.status === 'failed' && d.people[0].problem; }), await open(id));
  ok('from the sending service once it is set up', /news\.example\.test/.test((await call('olga', 'GET', '/coach-emails')).body.from));
} finally {
  await s.stop(); await sql.end();
  if (failed) console.log(clean().split('\n').filter((x) => /ERROR|Error/.test(x)).slice(0, 15).join('\n'));
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
