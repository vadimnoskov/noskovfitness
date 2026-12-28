/**
 * Per-person accounts. Passwords are stored as scrypt hashes; a session is a random token in an HTTP-only cookie,
 * stored server-side only as its SHA-256 hash so it can be revoked (sign out, password change).
 *
 * First sign-in: the coach signs in with their name and the family password (APP_PASSWORD) until they set their own,
 * then sets everyone else's password on the Family page.
 */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { sql } from '@workspace/fitness-db';
import type { LoadProfile } from '@workspace/fitness-core';
import { InputError } from './logging';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number }) => Promise<Buffer>;
const PARAMS = { N: 16384, r: 8, p: 1 };
export const SESSION_COOKIE = 'nf_sid';
export const SESSION_DAYS = 90;

export interface User { id: string; name: string; sex: 'male' | 'female'; units: 'lb' | 'kg'; isCoach: boolean; canLogForOthers: boolean; hasPassword: boolean; loadProfile: LoadProfile | null; photo: string | null; language: Language;
  /** Archived by a coach (decision 0070): can only sign in, rejoin or delete the account. */
  archived?: boolean }
/** The app's language for this person (decision 0038): Russian, or English for anything else. */
export type Language = 'en' | 'ru';

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32, PARAMS);
  return `scrypt$${PARAMS.N}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, salt, hash] = stored.split('$');
  if (kind !== 'scrypt' || !n || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, { ...PARAMS, N: Number(n) });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function passwordProblem(pw: unknown): string | undefined {
  if (typeof pw !== 'string' || pw.length < 8) return 'Use at least 8 characters.';
  if (pw.length > 200) return 'That password is too long.';
  return undefined;
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

const toUser = (r: Record<string, unknown>): User => ({
  id: r.id as string, name: r.name as string, sex: r.sex as User['sex'], units: r.units as User['units'],
  isCoach: !!r.is_coach, canLogForOthers: !!r.can_log_for_others, hasPassword: !!r.password_hash,
  loadProfile: (r.a_load as LoadProfile | null) ?? null, photo: (r.photo as string | null) ?? null,
  language: r.language === 'ru' ? 'ru' : 'en', ...(r.archived_at ? { archived: true } : {}),
});

/**
 * Who a typed name means at sign-in: the full name, or the first name when only one person with a password has it (so
 * adding someone's last name doesn't change how they sign in). Two people sharing a first name type the full name.
 */
export async function findAthleteByName(name: string) {
  const typed = name.trim().replace(/\s+/g, ' ').toLowerCase();
  const rows = await sql`SELECT id, name, sex, units, is_coach, can_log_for_others, password_hash, load_profile AS a_load, photo, language, lower(name) = ${typed} AS exact, archived_at IS NULL AS active FROM athletes
    WHERE lower(name) = ${typed} OR lower(split_part(name, ' ', 1)) = ${typed}
    ORDER BY exact DESC, active DESC, (password_hash IS NOT NULL) DESC, is_coach DESC`;
  const byFirst = rows.filter((r) => r.active && (r.password_hash || r.is_coach));
  // A full name counts only with a way in, so a member called just "Olga" (email sign-in) can't stand before Olga Noskova.
  const r = rows.find((x) => x.exact && x.password_hash) ?? (byFirst.length === 1 ? byFirst[0] : undefined) ?? rows.find((x) => x.exact);
  return r ? { user: toUser(r), passwordHash: (r.password_hash as string | null) ?? null } : undefined;
}

const part = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
/** Changes someone's name: first and last, kept as one "First Last". Their own program of one is named after them, so it follows. */
export async function setName(athleteId: string, firstName: unknown, lastName: unknown): Promise<{ name: string }> {
  const first = part(firstName), last = part(lastName), name = `${first} ${last}`.trim();
  if (first.length < 2 || !/\p{L}/u.test(first)) throw new InputError('Enter the first name.');
  if (last && !/\p{L}/u.test(last)) throw new InputError('Check the last name.');
  if (name.length > 60) throw new InputError('That name is too long.');
  const [me] = await sql`SELECT name, password_hash IS NOT NULL AS pw FROM athletes WHERE id = ${athleteId}`;
  if (!me) throw new InputError('Person not found.', 404);
  if (me.pw && (await sql`SELECT 1 FROM athletes WHERE id <> ${athleteId} AND password_hash IS NOT NULL AND lower(name) = lower(${name})`).length) throw new InputError('Someone else signs in with that name. Make it a little different.');
  await sql.begin(async (tx) => {
    await tx`UPDATE groups g SET name = ${name} WHERE g.name = ${me.name as string} AND g.track NOT IN ('minimal', 'challenge') AND EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.athlete_id = ${athleteId})
      AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.athlete_id <> ${athleteId})`;
    await tx`UPDATE athletes SET name = ${name} WHERE id = ${athleteId}`;
  });
  return { name };
}

export async function getAthlete(id: string): Promise<User | undefined> {
  const [r] = await sql`SELECT id, name, sex, units, is_coach, can_log_for_others, password_hash, load_profile AS a_load, photo, language, archived_at FROM athletes WHERE id = ${id}`;
  return r ? toUser(r) : undefined;
}

export async function getCoach(): Promise<User | undefined> {
  const [r] = await sql`SELECT id, name, sex, units, is_coach, can_log_for_others, password_hash, load_profile AS a_load, photo, language FROM athletes WHERE is_coach ORDER BY (id = 'vadim') DESC, id LIMIT 1`;
  return r ? toUser(r) : undefined;
}

/** Everyone, without the archived. */
export async function listAthletes(): Promise<User[]> {
  const rows = await sql`SELECT id, name, sex, units, is_coach, can_log_for_others, password_hash, load_profile AS a_load, photo, language FROM athletes
    WHERE archived_at IS NULL ORDER BY is_coach DESC, CASE sex WHEN 'female' THEN 0 ELSE 1 END, birth_year NULLS FIRST, name`;
  return rows.map(toUser);
}

export async function createSession(athleteId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await sql`INSERT INTO sessions (token_hash, athlete_id, expires_at) VALUES (${tokenHash(token)}, ${athleteId}, now() + ${`${SESSION_DAYS} days`}::interval)`;
  // Opportunistic cleanup of expired sessions.
  await sql`DELETE FROM sessions WHERE expires_at < now()`;
  return token;
}

export async function userForSession(token: string | undefined): Promise<User | undefined> {
  if (!token) return undefined;
  const [r] = await sql`SELECT a.id, a.name, a.sex, a.units, a.is_coach, a.can_log_for_others, a.password_hash, a.load_profile AS a_load, a.photo, a.language, a.archived_at
    FROM sessions s JOIN athletes a ON a.id = s.athlete_id WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > now()`;
  return r ? toUser(r) : undefined;
}

export async function endSession(token: string | undefined) {
  if (token) await sql`DELETE FROM sessions WHERE token_hash = ${tokenHash(token)}`;
}

/** Set a password and sign the person out everywhere else (keepToken stays signed in). */
export async function setPassword(athleteId: string, password: string, keepToken?: string) {
  await sql`UPDATE athletes SET password_hash = ${await hashPassword(password)} WHERE id = ${athleteId}`;
  await sql`DELETE FROM sessions WHERE athlete_id = ${athleteId} ${keepToken ? sql`AND token_hash <> ${tokenHash(keepToken)}` : sql``}`;
}

/**
 * Save the coach's standing weights (fractions of the standard Rx; 1 = full Rx, kept: it is a choice too). An implement
 * left out follows what the person used lately (learned from results).
 */
export async function setLoadProfile(athleteId: string, profile: LoadProfile) {
  const clean = Object.fromEntries(Object.entries(profile).filter(([, v]) => typeof v === 'number' && v > 0));
  await sql`UPDATE athletes SET load_profile = ${Object.keys(clean).length ? sql.json(clean) : null} WHERE id = ${athleteId}`;
}
