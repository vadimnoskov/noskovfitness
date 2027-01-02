/**
 * People (decision 0082): everyone we know, in the app or not yet, as one record each. The same email is the same person,
 * so someone from an old list who joins the app becomes that member by themselves. Where a person is (Paying, Left) comes
 * from what they did, never from a label someone typed.
 */
import { Resolver } from 'node:dns/promises';
import { sql } from '@workspace/fitness-db';
import { cleanEmail, cleanName, cleanPhone } from '@workspace/fitness-core';
import type { CoachPeople, CoachPerson, CoachPersonDetail, ImportCoachPeopleInput, CoachPeopleImport, SaveCoachPersonInput } from '@workspace/api-zod';
import type { User } from './accounts';
import { GROUP_ID } from './data';
import { InputError } from './logging';
import { logger } from '../lib/logger';

const PAGE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (d: unknown) => new Date(d as string).toISOString();

/** Members (without coaches, the family and anyone under 18), then everyone from a list who isn't in the app. */
export const PEOPLE = sql`
  SELECT 'a:' || a.id AS key, a.id AS athlete_id, c.id AS contact_id, a.name, lower(a.email) AS email, coalesce(a.phone, c.phone) AS phone, a.language, c.kind, c.created_at AS known_at, a.joined_at,
    CASE WHEN a.archived_at IS NOT NULL THEN 'archived' WHEN m.comped THEN 'free' WHEN m.status = 'active' THEN 'paying' WHEN m.status = 'trialing' THEN 'trial' WHEN m.status IN ('past_due','unpaid') THEN 'problem'
      WHEN m.status IN ('canceled','paused') THEN 'left' WHEN a.offer_code IS NOT NULL THEN 'nocard' ELSE 'signedup' END AS stage,
    CASE WHEN a.offer_code IS NOT NULL THEN 'WhatsApp group' WHEN i.kind = 'member' THEN 'Invited by ' || v.name WHEN i.challenge_id IS NOT NULL THEN 'Website' WHEN i.code IS NOT NULL THEN 'Link: ' || coalesce(i.label, 'no label') END AS via
  FROM athletes a LEFT JOIN memberships m ON m.athlete_id = a.id LEFT JOIN invites i ON i.code = a.invited_by LEFT JOIN athletes v ON v.id = i.inviter_id LEFT JOIN contacts c ON c.email = lower(a.email)
  WHERE NOT a.is_coach AND NOT EXISTS (SELECT 1 FROM group_members g WHERE g.athlete_id = a.id AND g.group_id = ${GROUP_ID})
    AND NOT coalesce(a.birth_date > current_date - interval '18 years', a.birth_year > extract(year FROM current_date) - 18, false)
  UNION ALL
  SELECT 'c:' || c.id, NULL, c.id, c.name, c.email, c.phone, c.language, c.kind, c.created_at, NULL, 'known', NULL
  FROM contacts c WHERE c.email IS NULL OR NOT EXISTS (SELECT 1 FROM athletes a WHERE lower(a.email) = c.email)`;

const ROW = (where: any, more: any) => sql`
  SELECT p.*, count(*) OVER ()::int AS total, s.reason AS stopped,
    (SELECT string_agg(l.name, ', ' ORDER BY l.created_at) FROM contact_list_people x JOIN contact_lists l ON l.id = x.list_id WHERE x.contact_id = p.contact_id) AS lists
  FROM (${PEOPLE}) p LEFT JOIN email_stops s ON s.address = p.email WHERE ${where} ${more}`;

async function shape(rows: readonly Record<string, any>[]): Promise<CoachPerson[]> {
  const a = rows.map((r) => r.athlete_id).filter(Boolean) as string[], c = rows.map((r) => r.contact_id).filter(Boolean) as string[];
  // The last thing each of them did, newest first; what we did (an email sent) doesn't count.
  const did = rows.length ? await sql`
    SELECT athlete_id, NULL::uuid AS contact_id, 'Logged a workout' AS what, max(created_at) AS at FROM results WHERE athlete_id = ANY(${a}) GROUP BY 1
    UNION ALL SELECT athlete_id, NULL, 'Opened the app', max(started_at) FROM app_visits WHERE athlete_id = ANY(${a}) GROUP BY 1
    UNION ALL SELECT s.athlete_id, s.contact_id, 'Clicked "' || e.subject || '"', max(s.clicked_at) FROM email_sends s JOIN emails e ON e.id = s.email_id WHERE s.clicked_at IS NOT NULL AND (s.athlete_id = ANY(${a}) OR s.contact_id = ANY(${c})) GROUP BY 1, 2, e.subject
    ORDER BY at DESC` : [];
  return rows.map((r) => {
    const last = did.find((d) => (r.athlete_id && d.athlete_id === r.athlete_id) || (r.contact_id && d.contact_id === r.contact_id));
    return { key: r.key, memberId: r.athlete_id ?? null, name: r.name, email: r.email ?? null, phone: r.phone ?? null, lang: r.language === 'ru' ? 'ru' : 'en', stage: r.stage, kind: r.kind ?? null, stopped: r.stopped ?? null,
      last: last ? { what: last.what as string, at: iso(last.at) } : r.joined_at ? { what: 'Signed up', at: iso(r.joined_at) } : null,
      from: [r.via, r.lists].filter(Boolean).join(', ') || null };
  });
}

export async function people(q: { find?: string; list?: string; page?: number }): Promise<CoachPeople> {
  const find = (q.find ?? '').trim().slice(0, 80), list = q.list || 'all', page = Math.max(0, Math.floor(q.page ?? 0));
  const like = `%${find.replace(/[\\%_]/g, '\\$&')}%`, digits = find.replace(/\D/g, '');
  const on = list === 'app' ? sql`p.athlete_id IS NOT NULL AND p.stage <> 'archived'` : list === 'notapp' ? sql`p.athlete_id IS NULL`
    : ['trained', 'coached', 'asked', 'client'].includes(list) ? sql`p.kind = ${list}` : list === 'stopped' ? sql`s.address IS NOT NULL`
      : UUID.test(list) ? sql`(EXISTS (SELECT 1 FROM challenge_members x WHERE x.challenge_id = ${list} AND x.athlete_id = p.athlete_id) OR EXISTS (SELECT 1 FROM contact_list_people x WHERE x.list_id = ${list} AND x.contact_id = p.contact_id))` : sql`true`;
  const where = sql`${on} AND ${find ? sql`(p.name ILIKE ${like} OR p.email ILIKE ${like} OR ${digits.length >= 4 ? sql`p.phone LIKE ${`%${digits}%`}` : sql`false`})` : sql`true`}`;
  const [rows, lists, challenges] = await Promise.all([
    sql`${ROW(where, sql`ORDER BY p.joined_at DESC NULLS LAST, p.name, p.key LIMIT ${PAGE} OFFSET ${page * PAGE}`)}`,
    sql`SELECT l.id, l.name, l.created_at, (SELECT count(*)::int FROM contact_list_people x WHERE x.list_id = l.id) AS n FROM contact_lists l ORDER BY l.created_at DESC`,
    sql`SELECT id, name FROM challenges ORDER BY starts DESC`,
  ]);
  return { people: await shape(rows), total: (rows[0]?.total as number | undefined) ?? 0, pageSize: PAGE, lists: lists.map((l) => ({ id: l.id as string, name: l.name as string, people: l.n as number, at: iso(l.created_at) })), challenges: challenges.map((c) => ({ id: c.id as string, name: c.name as string })) };
}

export async function person(key: string): Promise<CoachPersonDetail> {
  const rows = await sql`${ROW(sql`p.key = ${key}`, sql``)}`, r = rows[0];
  if (!r) throw new InputError("This person isn't here any more.", 404);
  const a = (r.athlete_id as string | null) ?? '', c = (r.contact_id as string | null) ?? '00000000-0000-0000-0000-000000000000';
  const history = await sql`SELECT * FROM (
      (SELECT 'done' AS kind, 'Logged a workout' AS what, created_at AS at, NULL::uuid AS note_id, NULL AS by FROM results WHERE athlete_id = ${a} ORDER BY created_at DESC LIMIT 30)
      UNION ALL (SELECT 'done', 'Opened the app for the first time', min(started_at), NULL, NULL FROM app_visits WHERE athlete_id = ${a} HAVING min(started_at) IS NOT NULL)
      UNION ALL (SELECT 'list', 'Follow up planned' || coalesce(': ' || f.note, ''), f.until, NULL, v.name FROM follow_ups f LEFT JOIN athletes v ON v.id = f.set_by WHERE f.reason = 'planned' AND (f.athlete_id = ${a} OR f.contact_id = ${c}))
      UNION ALL (SELECT 'done', 'Signed up', joined_at, NULL, NULL FROM athletes WHERE id = ${a} AND joined_at IS NOT NULL)
      UNION ALL (SELECT 'email', CASE s.status WHEN 'sent' THEN 'Got "' ELSE 'Could not get "' END || e.subject || '"', s.at, NULL, NULL FROM email_sends s JOIN emails e ON e.id = s.email_id WHERE s.athlete_id = ${a} OR s.contact_id = ${c})
      UNION ALL (SELECT 'done', 'Clicked "' || e.subject || '"', s.clicked_at, NULL, NULL FROM email_sends s JOIN emails e ON e.id = s.email_id WHERE s.clicked_at IS NOT NULL AND (s.athlete_id = ${a} OR s.contact_id = ${c}))
      UNION ALL (SELECT 'list', CASE WHEN reason = 'bounced' THEN 'Their address stopped working' WHEN reason = 'complained' THEN 'Marked an email as spam' ELSE 'No more emails from us' END, at, NULL, NULL FROM email_stops WHERE address = ${r.email as string | null})
      UNION ALL (SELECT 'list', 'Added with "' || l.name || '"', l.created_at, NULL, NULL FROM contact_list_people x JOIN contact_lists l ON l.id = x.list_id WHERE x.contact_id = ${c})
      UNION ALL (SELECT CASE WHEN n.kind = 'sent' THEN 'email' ELSE 'note' END, CASE WHEN n.kind = 'sent' THEN 'We wrote: ' ELSE '' END || n.body, n.at, CASE WHEN n.kind = 'note' THEN n.id END, v.name FROM people_notes n LEFT JOIN athletes v ON v.id = n.written_by WHERE n.athlete_id = ${a} OR n.contact_id = ${c})
    ) h ORDER BY at DESC LIMIT 100`;
  return { person: (await shape(rows))[0]!, history: history.map((h) => ({ kind: h.kind as 'done', what: h.what as string, at: iso(h.at), noteId: (h.note_id as string | null) ?? null, by: (h.by as string | null) ?? null })) };
}

/** Adds someone by hand, or changes someone who isn't in the app. Members are changed in Members. */
export async function savePerson(d: SaveCoachPersonInput): Promise<CoachPersonDetail> {
  const name = cleanName(d.name), email = d.email.trim() ? cleanEmail(d.email) : null, phone = d.phone.trim() ? cleanPhone(d.phone) : null;
  if (!name) throw new InputError('Write a name.');
  if (d.email.trim() && !email) throw new InputError('Check the email address.');
  if (d.phone.trim() && !phone) throw new InputError('Check the phone number.');
  if (!email && !phone) throw new InputError('Write an email or a phone number.');
  const id = d.key?.startsWith('c:') ? d.key.slice(2) : null;
  if (d.key && (!id || !UUID.test(id))) throw new InputError('Change members in Members.');
  const [same] = await sql`SELECT name FROM contacts WHERE id <> ${id ?? '00000000-0000-0000-0000-000000000000'} AND (email = ${email} OR (phone = ${phone} AND (email IS NULL OR ${email}::text IS NULL)))
    UNION ALL SELECT name FROM athletes WHERE lower(email) = ${email}`;
  if (same) throw new InputError(`${same.name as string} is already here with the same ${email ? 'email or phone' : 'phone'}.`);
  const row = { name, email, phone, language: d.lang, kind: d.kind };
  const [r] = id ? await sql`UPDATE contacts SET ${sql(row)} WHERE id = ${id} RETURNING id` : await sql`INSERT INTO contacts ${sql(row)} RETURNING id`;
  if (!r) throw new InputError("This person isn't here any more.", 404);
  return person(`c:${r.id as string}`);
}

export const find = async (key: string) => { const [r] = await sql`SELECT * FROM (${PEOPLE}) p WHERE p.key = ${key}`; if (!r) throw new InputError("This person isn't here any more.", 404); return r; };
export async function addNote(user: User, key: string, body: string): Promise<CoachPersonDetail> {
  const r = await find(key), text = body.trim().slice(0, 2000);
  if (!text) throw new InputError('Write the note first.');
  await sql`INSERT INTO people_notes (athlete_id, contact_id, body, written_by) VALUES (${r.athlete_id}, ${r.athlete_id ? null : r.contact_id}, ${text}, ${user.id})`;
  return person(key);
}
export async function removeNote(key: string, noteId: string): Promise<CoachPersonDetail> {
  const r = await find(key);
  await sql`DELETE FROM people_notes WHERE id = ${noteId} AND (athlete_id = ${r.athlete_id} OR contact_id = ${r.contact_id})`;
  return person(key);
}
export async function stopEmails(key: string): Promise<CoachPersonDetail> {
  const r = await find(key);
  if (!r.email) throw new InputError('There is no email address here.');
  await sql`INSERT INTO email_stops (address, reason) VALUES (${r.email}, 'asked') ON CONFLICT (address) DO NOTHING`;
  return person(key);
}
/** Forgets someone who isn't in the app. Only their address stays, on the list of addresses we never write to, so an old file can't bring them back. */
export async function removePerson(key: string): Promise<void> {
  const r = await find(key);
  if (r.athlete_id) throw new InputError('This person is in the app. Archive or delete them in Members.');
  await sql.begin(async (tx) => {
    if (r.email) await tx`INSERT INTO email_stops (address, reason) VALUES (${r.email}, 'removed') ON CONFLICT (address) DO NOTHING`;
    await tx`DELETE FROM contacts WHERE id = ${r.contact_id}`;
  });
}

// ---------- bringing in a list ----------
/** Domains that can't receive mail (closed companies, typing mistakes). When the lookup itself doesn't work, nobody is left out. */
async function deadDomains(domains: string[]): Promise<Set<string>> {
  const dns = new Resolver({ timeout: 2000, tries: 2 }), dead = new Set<string>();
  const gone = async (d: string) => {
    const code = (e: unknown) => (e as { code?: string }).code ?? '', none = (c: string) => c === 'ENOTFOUND' || c === 'ENODATA';
    try { const mx = await dns.resolveMx(d); return mx.length > 0 && mx.every((m) => !m.exchange || m.exchange === '.'); } catch (e) { if (!none(code(e))) return false; }
    try { await dns.resolve4(d); return false; } catch (e) { return none(code(e)); }
  };
  if (await gone('gmail.com').catch(() => true)) { logger.warn('addresses not checked: no DNS here'); return dead; }
  const queue = [...new Set(domains)], until = Date.now() + 20000;
  await Promise.all(Array.from({ length: 25 }, async () => { for (let d = queue.pop(); d && Date.now() < until; d = queue.pop()) if (await gone(d)) dead.add(d); }));
  return dead;
}

/** With `save` false it only says what would happen. Saving works it out again, so the two can't disagree. */
export async function importPeople(user: User, d: ImportCoachPeopleInput): Promise<CoachPeopleImport> {
  const name = d.name.trim().slice(0, 80);
  if (!name) throw new InputError('Give the list a name.');
  const no = [...new Set([...d.no, ...(d.kind === 'no' ? d.people.map((p) => p.email) : [])].map((e) => cleanEmail(e)).filter((e): e is string => !!e))];
  const sum: CoachPeopleImport = { added: 0, filled: 0, inApp: 0, stopped: 0, dead: 0, no: no.length, listId: null };
  const stop = (tx: any) => (no.length ? tx`INSERT INTO email_stops (address, reason) SELECT x, 'imported' FROM unnest(${no}::text[]) x ON CONFLICT (address) DO NOTHING` : null);
  if (d.kind === 'no') { if (d.save) await stop(sql); return sum; }

  const rows = new Map(d.people.flatMap((p) => { const email = cleanEmail(p.email); return email ? [[email, { email, name: cleanName(p.name), phone: p.phone ? cleanPhone(p.phone) : null }] as const] : []; }));
  for (const e of no) rows.delete(e);
  const all = [...rows.keys()];
  const [stops, members, known] = await Promise.all([sql`SELECT address FROM email_stops WHERE address = ANY(${all})`, sql`SELECT lower(email) AS email FROM athletes WHERE lower(email) = ANY(${all})`, sql`SELECT email FROM contacts WHERE email = ANY(${all})`]);
  const here = new Set(known.map((k) => k.email as string));
  for (const s of stops) if (rows.delete(s.address as string)) sum.stopped++;
  for (const m of members) if (rows.delete(m.email as string)) sum.inApp++;
  const dead = await deadDomains([...rows.keys()].filter((e) => !here.has(e)).map((e) => e.split('@')[1]!));
  for (const e of rows.keys()) if (!here.has(e) && dead.has(e.split('@')[1]!)) { rows.delete(e); sum.dead++; }
  for (const e of rows.keys()) { if (here.has(e)) sum.filled++; else sum.added++; }
  if (!d.save) return sum;
  const list = [...rows.values()];
  await sql.begin(async (tx) => {
    await stop(tx);
    if (!list.length) return;
    const [l] = await tx`INSERT INTO contact_lists (name, kind, added_by) VALUES (${name}, ${d.kind}, ${user.id}) RETURNING id`;
    sum.listId = l!.id as string;
    // Someone already here keeps what we knew; only what was empty is filled in.
    await tx`INSERT INTO contacts (email, name, phone, language, kind, first_list_id) SELECT x.email, x.name, x.phone, ${d.lang}, ${d.kind}, ${l!.id} FROM jsonb_to_recordset(${tx.json(list as any)}) AS x(email text, name text, phone text)
      ON CONFLICT (email) DO UPDATE SET name = coalesce(nullif(contacts.name, ''), EXCLUDED.name), phone = coalesce(contacts.phone, EXCLUDED.phone), kind = CASE WHEN ${d.kind} = 'client' THEN 'client' ELSE coalesce(contacts.kind, EXCLUDED.kind) END`;
    await tx`INSERT INTO contact_list_people (list_id, contact_id) SELECT ${l!.id}, id FROM contacts WHERE email = ANY(${list.map((p) => p.email)})`;
  });
  logger.info({ ...sum }, 'people brought in');
  return sum;
}

/** Takes a list back: whoever came only with it goes, except people who already got an email or have a note. */
export async function undoList(id: string): Promise<string> {
  return sql.begin(async (tx) => {
    const [l] = await tx`SELECT name FROM contact_lists WHERE id = ${id} FOR UPDATE`;
    if (!l) throw new InputError("This list isn't here any more.", 404);
    if ((await tx`SELECT 1 FROM emails WHERE people_list_id = ${id} AND status IN ('scheduled', 'sending')`).length) throw new InputError('An email to this list is on the schedule. Take it off first.');
    const gone = await tx`DELETE FROM contacts c WHERE c.first_list_id = ${id} AND NOT EXISTS (SELECT 1 FROM contact_list_people x WHERE x.contact_id = c.id AND x.list_id <> ${id})
      AND NOT EXISTS (SELECT 1 FROM email_sends s WHERE s.contact_id = c.id) AND NOT EXISTS (SELECT 1 FROM people_notes n WHERE n.contact_id = c.id) RETURNING id`;
    await tx`DELETE FROM contact_lists WHERE id = ${id}`;
    return `"${l.name as string}" is undone: ${gone.length} ${gone.length === 1 ? 'person' : 'people'} removed.`;
  }) as Promise<string>;
}
