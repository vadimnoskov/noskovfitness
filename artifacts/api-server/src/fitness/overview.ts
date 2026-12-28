/**
 * The new coach console's home ("Needs you") and Members list: everyone the coach coaches in one table, and the few
 * things only a person should decide (questions waiting, days to approve, rule warnings, people gone quiet).
 */
import { sql } from '@workspace/fitness-db';
import type { CoachOverview } from '@workspace/api-zod';
import type { User } from './accounts';
import { getPeople } from './people';
import { inbox } from './ask-coach';
import * as intake from './intake';
import { pausedIds } from './pause';
import { membershipOf } from './billing';
import { requestsFor } from './nearby-pods';
import { areaOf } from './zips';
import { openAlerts, withoutWorkouts } from './companion';
import { logger } from '../lib/logger';

const TRACK: Record<string, string> = { full: 'Full equipment', dumbbell: 'Minimal Equipment', minimal: 'Minimal Equipment' };
/** Days without a logged result before someone shows under "Gone quiet". */
export const QUIET_DAYS = 4;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/**
 * How someone came in (decision 0073), read from the link they joined with: the WhatsApp group's no-card link, a
 * challenge's own link (the website's buttons use it), a member's invite, or another link the coach made. Null: added by hand.
 */
function sourceOf(r: Record<string, any>): CoachOverview['members'][number]['source'] {
  if (r.offer_code) return { kind: 'group', label: 'WhatsApp group' };
  if (r.via === 'member') return { kind: 'friend', label: `Invited by ${r.via_name as string}` };
  if (r.via_site) return { kind: 'website', label: 'Website' };
  return r.via ? { kind: 'link', label: `Link: ${(r.via_label as string | null) ?? 'no label'}` } : null;
}

export async function overview(user: User, today: string): Promise<CoachOverview> {
  const people = await getPeople(user);
  const all = people.programs.flatMap((p) => p.members.map((m) => ({ ...m, program: p })));
  const ids = [...new Set(all.map((m) => m.id))];
  const programIds = people.programs.map((p) => p.id);
  // Typed so an empty list (no people, no programs) reads the same as rows.
  const none: Record<string, any>[] = [];
  const [last, pods, days, box, answers, questions] = await Promise.all([
    ids.length ? sql`SELECT athlete_id, max(date)::text AS d FROM results WHERE athlete_id IN ${sql(ids)} AND date <= ${today} GROUP BY athlete_id` : none,
    ids.length ? sql`SELECT pm.athlete_id, p.name FROM pod_members pm JOIN pods p ON p.id = pm.pod_id WHERE pm.athlete_id IN ${sql(ids)}` : none,
    programIds.length ? sql`SELECT group_id, date::text AS date, status, warnings FROM program_days
      WHERE group_id IN ${sql(programIds)} AND date >= ${today} AND status IN ('proposed','approved') ORDER BY date` : none,
    inbox(user),
    ids.length ? sql`SELECT a.id, a.intake, a.email, a.zip, a.sunday_park, a.phone, a.offer_code, i.kind AS via, i.label AS via_label, i.challenge_id IS NOT NULL AND NOT i.no_card AS via_site, v.name AS via_name
      FROM athletes a LEFT JOIN invites i ON i.code = a.invited_by LEFT JOIN athletes v ON v.id = i.inviter_id WHERE a.id IN ${sql(ids)}` : none,
    intake.questions(),
  ]);
  // A challenge's program has the workouts of the program it is built from, so it shows that one's track.
  const sources = new Map((await sql`SELECT c.group_id, g.track FROM challenges c JOIN groups g ON g.id = c.source_group_id ORDER BY c.starts`).map((r) => [r.group_id as string, r.track as string]));
  const programTrack = (p: { id: string; track: string }) => TRACK[p.track === 'challenge' ? sources.get(p.id) ?? 'minimal' : p.track] ?? 'Full equipment';
  const paused = await pausedIds(ids, today);
  const memberships = new Map(await Promise.all(ids.map(async (id) => [id, await membershipOf(id)] as const)));
  const intakeOf = new Map(answers.map((r) => [r.id as string, intake.describe(questions, (r.intake as intake.Answers | null) ?? null)]));
  const emailOf = new Map(answers.map((r) => [r.id as string, (r.email as string | null) ?? null]));
  const parkOf = new Set(answers.filter((r) => r.sunday_park).map((r) => r.id as string));
  const phoneOf = new Map(answers.map((r) => [r.id as string, (r.phone as string | null) ?? null]));
  const cameFrom = new Map(answers.map((r) => [r.id as string, sourceOf(r)]));
  const zipOf = new Map(answers.map((r) => [r.id as string, (r.zip as string | null) ?? null]));
  const lastOf = new Map(last.map((r) => [r.athlete_id as string, r.d as string]));
  const podOf = new Map(pods.map((r) => [r.athlete_id as string, r.name as string]));
  const seen = new Set<string>();
  const members = all.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true))).map((m) => {
    const lastTrained = lastOf.get(m.id) ?? null;
    return {
      id: m.id, name: m.name as string, sex: m.sex as string, units: m.units as string, isCoach: !!m.isCoach, hasPassword: !!m.hasPassword,
      programId: m.program.id, programName: m.program.name, track: TRACK[(m.track as string | null) ?? ''] ?? programTrack(m.program), programTrack: programTrack(m.program),
      pod: podOf.get(m.id) ?? null, lastTrained, daysSince: lastTrained ? daysBetween(lastTrained, today) : null, intake: intakeOf.get(m.id) ?? null, pausedUntil: paused.get(m.id) ?? null, email: emailOf.get(m.id) ?? null, membership: memberships.get(m.id)?.label ?? '',
      zip: zipOf.get(m.id) ?? null, area: areaOf(zipOf.get(m.id)), sundayPark: parkOf.has(m.id), phone: phoneOf.get(m.id) ?? null, source: cameFrom.get(m.id) ?? null,
      billing: (() => { const b = memberships.get(m.id); return b ? { state: b.state, detail: b.detail, monthlyCents: b.monthlyCents, trialing: b.trialing, daysLeft: b.daysLeft } : { state: 'added' as const, detail: '', monthlyCents: 0, trialing: false, daysLeft: null }; })(),
    };
  });
  const nameOf = (id: string) => people.programs.find((p) => p.id === id)?.name ?? id;
  const proposed = programIds.map((id) => {
    const mine = days.filter((d) => d.group_id === id && d.status === 'proposed');
    return { programId: id, programName: nameOf(id), days: mine.length, from: (mine[0]?.date as string | undefined) ?? null };
  }).filter((p) => p.days > 0);
  const warnings = days.flatMap((d) => ((d.warnings as string[] | null) ?? []).map((text) => ({ programId: d.group_id as string, programName: nameOf(d.group_id as string), date: d.date as string, text })));
  // The food journal's own alerts, for the designated coach; people without workouts aren't "quiet" for not logging any.
  const [journal, noWorkouts] = await Promise.all([openAlerts(user).catch((e) => { logger.error({ err: String(e) }, 'Journal alerts not readable'); return []; }), withoutWorkouts()]);
  const quiet = members.filter((m) => !m.isCoach && !m.pausedUntil && !noWorkouts.has(m.id) && (m.daysSince === null || m.daysSince >= QUIET_DAYS))
    .map((m) => ({ id: m.id, name: m.name, daysSince: m.daysSince }))
    .sort((a, b) => (b.daysSince ?? 9999) - (a.daysSince ?? 9999));
  return {
    members,
    needs: {
      waiting: box.threads.filter((t) => t.waiting).map((t) => ({ athlete: t.athlete, body: t.last.body, createdAt: t.last.createdAt })),
      proposed, warnings, quiet, journal, podRequests: (await requestsFor(new Set(ids))).length,
    },
  };
}
