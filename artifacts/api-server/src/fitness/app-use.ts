/** The console's App use page (decision 0075): who gets into the app, how, and who seems stuck. For head coaches. */
import { sql } from '@workspace/fitness-db';
import { gettingIn, stuckOrder } from '@workspace/fitness-core';
import type { CoachAppUse } from '@workspace/api-zod';
import { GROUP_ID } from './data';

/** Sign-in trouble counts for two weeks, so an old bad day doesn't keep someone on top. */
const RECENT = '14 days';
const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null);

export async function appUse(now = new Date()): Promise<CoachAppUse> {
  const [[first], people, lost] = await Promise.all([
    sql`SELECT min(started_at) AS at FROM app_visits`,
    // Members only: no coaches, no family, nobody archived. One row each, with or without visits.
    sql`SELECT a.id, a.name, a.phone, coalesce(a.joined_at, a_first.at) AS joined, v.*, coalesce(e.failed, 0)::int AS failed, coalesce(e.open, 0)::int AS open, coalesce(e.again, 0)::int AS again, e.offer, r.n::int AS workouts
      FROM athletes a
      LEFT JOIN LATERAL (SELECT min(cm.joined_at) AS at FROM challenge_members cm WHERE cm.athlete_id = a.id) a_first ON true
      LEFT JOIN LATERAL (SELECT max(coalesce(l.at, v.started_at)) AS last_opened, count(*)::int AS visits, count(*) FILTER (WHERE v.from_icon)::int AS icon_visits, count(*) FILTER (WHERE v.platform <> 'web')::int AS app_visits,
          (array_agg(v.device ORDER BY v.started_at DESC))[1] AS device, (array_agg(v.browser ORDER BY v.started_at DESC))[1] AS browser
        FROM app_visits v LEFT JOIN LATERAL (SELECT max(x.at) AS at FROM app_events x WHERE x.visit_id = v.id) l ON true WHERE v.athlete_id = a.id) v ON true
      LEFT JOIN LATERAL (SELECT
          count(*) FILTER (WHERE x.name = 'error' AND x.detail->>'path' IN ('/app/email-login', '/app/email-code', '/app/login') AND x.at > ${now}::timestamptz - ${RECENT}::interval) AS failed,
          -- Still open: this browser hasn't shown a screen for signed-in people since.
          count(*) FILTER (WHERE x.name = 'error' AND x.detail->>'path' IN ('/app/email-login', '/app/email-code', '/app/login') AND x.at > ${now}::timestamptz - ${RECENT}::interval
            AND NOT EXISTS (SELECT 1 FROM app_visits y JOIN app_events z ON z.visit_id = y.id WHERE y.visitor_id = w.visitor_id AND y.athlete_id = a.id AND z.at > x.at AND z.screen NOT IN ('/login', '/join', '/home-icon', '/welcome'))) AS open,
          count(*) FILTER (WHERE x.name = 'form' AND x.detail->>'form' = 'signin' AND x.detail->>'step' = 'done' AND x.at > ${now}::timestamptz - ${RECENT}::interval) AS again,
          (array_agg(x.detail->>'action' ORDER BY x.at DESC) FILTER (WHERE x.name = 'card_action' AND x.detail->>'card' = 'app icon'))[1] AS offer
        FROM app_visits w JOIN app_events x ON x.visit_id = w.id WHERE w.athlete_id = a.id) e ON true
      LEFT JOIN LATERAL (SELECT count(*) AS n FROM results r WHERE r.athlete_id = a.id) r ON true
      WHERE a.archived_at IS NULL AND NOT a.is_coach
        AND EXISTS (SELECT 1 FROM group_members g WHERE g.athlete_id = a.id) AND NOT EXISTS (SELECT 1 FROM group_members g WHERE g.athlete_id = a.id AND g.group_id = ${GROUP_ID})
      ORDER BY a.name`,
    // Browsers where someone asked for a code and nobody has signed in since: we know the phone, not the person.
    sql`SELECT max(e.at) AS at, bool_or(v.from_icon) AS icon, bool_or(e.detail->>'form' = 'signup') AS signup,
        (array_agg(v.device ORDER BY v.started_at DESC))[1] AS device, (array_agg(v.browser ORDER BY v.started_at DESC))[1] AS browser
      FROM app_visits v JOIN app_events e ON e.visit_id = v.id AND e.name = 'form' AND e.detail->>'step' IN ('code', 'name and code')
      WHERE v.athlete_id IS NULL AND e.at > ${now}::timestamptz - ${RECENT}::interval
        AND NOT EXISTS (SELECT 1 FROM app_visits w JOIN app_events d ON d.visit_id = w.id AND d.name = 'form' AND d.detail->>'step' IN ('done', 'to card page') WHERE w.visitor_id = v.visitor_id AND d.at > e.at)
      GROUP BY v.visitor_id ORDER BY 1 DESC LIMIT 50`,
  ]);
  const since = first?.at ? new Date(first.at as string) : null;
  const members = people.map((r) => {
    const joinedAt = new Date((r.joined as string | null) ?? 0), lastOpened = r.last_opened ? new Date(r.last_opened as string) : null;
    const signedInAgain = r.again as number, failed = r.failed as number, workouts = r.workouts as number;
    return {
      id: r.id as string, name: r.name as string, phone: (r.phone as string | null) ?? null, joinedAt: r.joined ? joinedAt.toISOString() : null, lastOpened: iso(lastOpened),
      visits: (r.visits as number | null) ?? 0, device: (r.device as string | null) ?? null, browser: (r.browser as string | null) ?? null,
      way: !r.visits ? null : r.app_visits ? 'app' as const : r.icon_visits ? 'icon' as const : 'browser' as const,
      iconOffer: r.offer === 'open' ? 'open' as const : r.offer === 'not now' ? 'not now' as const : r.offer === 'done' ? 'done' as const : null,
      signedInAgain, failed, workouts, // Once they're in, the failed tries stay in their column but no longer ask for a hand (decision 0084).
      stuck: gettingIn({ joinedAt, lastOpened, failed: r.open as number, signedInAgain, workouts }, since, now),
    };
  }).sort((a, b) => stuckOrder(a.stuck) - stuckOrder(b.stuck) || (b.lastOpened ?? '').localeCompare(a.lastOpened ?? '') || a.name.localeCompare(b.name));
  return { since: iso(since), members, lost: lost.map((r) => ({ at: iso(r.at)!, device: (r.device as string | null) ?? null, browser: (r.browser as string | null) ?? null, icon: !!r.icon, signup: !!r.signup })) };
}
