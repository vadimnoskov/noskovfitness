// The imported PostgreSQL schema, preserved for Replit's schema management.
import { sql } from 'drizzle-orm';
import { pgTable, text, char, integer, boolean, jsonb, uuid, date, timestamp, numeric, primaryKey, unique, index, uniqueIndex, check, real } from 'drizzle-orm/pg-core';

export const movements = pgTable('movements', {
  key: text('key').primaryKey(), family: text('family').notNull(), name: text('name').notNull(),
  modality: char('modality', { length: 1 }).notNull(), pattern: text('pattern').notNull(), ref: jsonb('ref').notNull(),
}, t => [check('movements_modality_check', sql`${t.modality} IN ('G','W','M')`)]);

/**
 * The movement catalog (decision 0050): one row per base movement, read by the server into the engine at start. Filled
 * once from the built-in list (fitness-core movements/seed.ts); after that this table is the source of truth.
 * `movements` above holds the variants workouts actually use (Dumbbell Thruster), derived from it.
 */
export const movementFamilies = pgTable('movement_families', {
  id: text('id').primaryKey(),
  /** Matching order: the first movement whose spelling fits a line wins, so specific ones come first. */
  sort: integer('sort').notNull(),
  name: text('name').notNull(),
  modality: char('modality', { length: 1 }).notNull(), pattern: text('pattern').notNull(), unit: text('unit').notNull(),
  /** Equipment it can be done with; the first is the default. */
  implements: jsonb('implements').notNull(),
  /** What tells its versions apart: { count, start, receive, style, position, variants, defaultCount }. */
  attributes: jsonb('attributes').notNull().default({}),
  /** Patterns that find it in written text, and the ones that find its variants ([variant, pattern], first match wins). */
  match: jsonb('match').notNull(), variantMatch: jsonb('variant_match').notNull().default([]),
  /** Display names: per variant, and when no variant is set (Dip shows as Ring Dip). */
  variantNames: jsonb('variant_names').notNull().default({}), baseName: text('base_name'),
  /** Movements whose keyword is part of this one's text; naming both is not a complex. */
  contains: jsonb('contains').notNull().default([]),
  /** What the planner, time estimate, warm-up, home version and equipment check know about it (PlannerFacts). */
  facts: jsonb('facts'),
  /** The coach's own additions: spellings in plain words, instructions, and whether the movement itself is theirs. */
  spellings: jsonb('spellings').notNull().default([]), instructions: text('instructions'), own: boolean('own').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [check('movement_families_modality_check', sql`${t.modality} IN ('G','W','M')`)]);

/** Every change made on the Movements screen, with the record before and after, so any of them can be undone. */
export const movementChanges = pgTable('movement_changes', {
  id: uuid('id').primaryKey().defaultRandom(), familyId: text('family_id').notNull(), changedBy: text('changed_by'),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(), before: jsonb('before'), after: jsonb('after'),
}, t => [index('movement_changes_family_id_idx').on(t.familyId)]);

export const athletes = pgTable('athletes', {
  id: text('id').primaryKey(), name: text('name').notNull(), birthYear: integer('birth_year'), sex: text('sex').notNull(),
  units: text('units').notNull().default('lb'), isCoach: boolean('is_coach').notNull().default(false),
  canLogForOthers: boolean('can_log_for_others').notNull().default(false),
  /** scrypt hash of the athlete's own password; null until the coach sets one. */
  /** Full birth date when known (clients); birth_year stays for the family. */
  birthDate: date('birth_date'),
  passwordHash: text('password_hash'),
  /** Standing load setting: fraction of the standard Rx per kind of equipment, e.g. {"dumbbell":0.6}. Null = full Rx. */
  loadProfile: jsonb('load_profile'),
  /** The coach's starting estimate of conditioning, 0–1 (blended with results; see fitness-core condition.ts). */
  conditioningPrior: real('conditioning_prior'),
  /** The coach's list of skill weaknesses (movement keys, e.g. "hspu", "jump-rope:du") for warm-up weakness work. */
  weaknesses: jsonb('weaknesses').notNull().default(sql`'[]'::jsonb`),
  /** Starter tests: { from, beginner, screen: { movementKey: 'good' | 'needs-work' | 'not-here' }, screenDate }. */
  starter: jsonb('starter'),
  /** The athlete's own track inside a shared program ('full' | 'dumbbell'); null = the program's track. */
  track: text('track'),
  /** The coach's ratings of the practice skills: { skillKey: { rating 1–5, date, note } } (fitness-core skills.ts). */
  skillRatings: jsonb('skill_ratings'),
  /** Which pod activity shows on the Pod tab's badge: 'all' (anything new), 'mine' (on my posts and conversations I'm in), 'none'. */
  podNotify: text('pod_notify').notNull().default('all'),
  /** Post a "new best" to their pod by itself when they beat their old score on a workout. */
  podShareBests: boolean('pod_share_bests').notNull().default(true),
  /** Profile picture: its media key (avatars/<id>-<random>.jpg) under MEDIA_BASE_URL; null = the initial on teal. */
  photo: text('photo'),
  /** First-run answers (decision 0014): { equipment[], days, goals[], careful[], note, answeredAt, skipped? }; null = not asked yet. */
  intake: jsonb('intake'),
  /** Email for sign-in codes (decision 0033), stored lowercase; null = signs in with name and password only. */
  email: text('email'),
  /** The invite they joined with (invites.code), and when. */
  invitedBy: text('invited_by'),
  joinedAt: timestamp('joined_at', { withTimezone: true }),
  /** US ZIP code (5 digits) for nearby pods (decision 0037); never shown to other members. Null = not given. */
  zip: text('zip'),
  /** The app's language (decision 0038): 'en' or 'ru'. Movement names and workout lines stay English either way. */
  language: text('language').notNull().default('en'),
  /** How much of the warm-up, stimulus and plan Today shows (decision 0045): { coach?: {warmUp?, stimulus?, plan?}, member?: {…} }, each 'full' | 'simple' | 'off'. */
  detailPrefs: jsonb('detail_prefs'),
  /** Comes to Olga's Sunday park workouts: sees the challenge program's Sunday workout (decision 0047). */
  sundayPark: boolean('sunday_park').notNull().default(false),
  /** Mobile phone ("+" and digits), asked at sign-up (decision 0048); only coaches see it. Null = joined before it was asked. */
  phone: text('phone'),
  /** The no-card group link they came through (invites.code, decision 0048), and when: free without a card until the challenge's trial date. */
  offerCode: text('offer_code'),
  offerAt: timestamp('offer_at', { withTimezone: true }),
  /** Archived by a coach (decision 0070): out of programs, pods and challenges, results kept. Null = active. */
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  /** Where they were when archived, to put them back: { groups[], pods[], challenges[{ id, joinedAt }] }. */
  archivedFrom: jsonb('archived_from'),
}, t => [uniqueIndex('athletes_email_idx').on(t.email), check('athletes_sex_check', sql`${t.sex} IN ('male','female')`), check('athletes_units_check', sql`${t.units} IN ('lb','kg')`),
  check('athletes_pod_notify_check', sql`${t.podNotify} IN ('all','mine','none')`), check('athletes_language_check', sql`${t.language} IN ('en','ru')`)]);

export const groups = pgTable('groups', {
  id: text('id').primaryKey(), name: text('name').notNull(),
  trainingDays: integer('training_days').array().notNull().default(sql`'{1,2,4,5,6}'::integer[]`),
  defaultEquipmentId: text('default_equipment_id'),
  /** The program's coach (the head coach coaches every program). Null = the head coach. */
  coachId: text('coach_id'),
  /** The program's track: 'full' (workouts as written) or 'dumbbell' (minimal equipment; Phase 8). */
  track: text('track').notNull().default('full'),
  /** The program's default for Today's warm-up, stimulus and plan (decision 0045): {warmUp?, stimulus?, plan?}; missing = by track. */
  detailDefaults: jsonb('detail_defaults'),
  /** How many days after today people see this program's workouts in the app (decision 0054). Null = by track, -1 = no limit. */
  daysAhead: integer('days_ahead'),
});
export const groupMembers = pgTable('group_members', {
  groupId: text('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
}, t => [primaryKey({ columns: [t.groupId, t.athleteId] })]);
export const equipmentProfiles = pgTable('equipment_profiles', {
  id: text('id').primaryKey(), groupId: text('group_id').references(() => groups.id, { onDelete: 'cascade' }),
  name: text('name').notNull(), items: jsonb('items').notNull(),
  /** What the place can't do even with that equipment (fitness-core LocationLimit). */
  limits: jsonb('limits').notNull().default(sql`'[]'::jsonb`),
});
export const workouts = pgTable('workouts', {
  id: uuid('id').primaryKey().defaultRandom(), signature: text('signature').unique().notNull(), name: text('name'),
  structure: jsonb('structure').notNull(), movements: jsonb('movements').notNull(), scoreType: text('score_type').notNull(),
  stimulus: text('stimulus'), targetMinutes: numeric('target_minutes').array(), benchmark: jsonb('benchmark'),
  tagsOverride: jsonb('tags_override'), tags: jsonb('tags').notNull(), source: text('source'), originalText: text('original_text'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  programmable: boolean('programmable').notNull().default(true), programmableReason: text('programmable_reason'),
  /** Coach exception to the no-repeat rule: propose again every N days, until repeat_until (null = no end). */
  repeatEveryDays: integer('repeat_every_days'), repeatUntil: date('repeat_until', { mode: 'string' }),
  /** How many times the coach-set repeat runs (null = until the end date or the coach removes it), counted from repeat_since. */
  repeatTimes: integer('repeat_times'), repeatSince: date('repeat_since', { mode: 'string' }),
  /** "Bring back": the repeat only starts on this date (a skipped workout the coach wants soon, after the planned days). */
  repeatFrom: date('repeat_from', { mode: 'string' }),
  /** Coach's saved warm-up for this workout (used whenever it is programmed, unless the day has its own). */
  warmUp: text('warm_up'),
  /** Library review: todo | reviewed | hidden | deleted. The planner proposes only reviewed workouts. */
  reviewStatus: text('review_status').notNull().default('todo'), reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  /** The crossfit.com text as published (original_text can be edited by the coach; this keeps the source for comparison). */
  publishedText: text('published_text'),
  /** Does the planner's reading carry every number of the written text? match | differs (null = not checked). */
  textCheck: text('text_check'), textMissing: jsonb('text_missing'),
});
export const workoutMovements = pgTable('workout_movements', {
  workoutId: uuid('workout_id').notNull().references(() => workouts.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(), movementKey: text('movement_key').notNull().references(() => movements.key),
}, t => [primaryKey({ columns: [t.workoutId, t.position] }), index('workout_movements_movement_key_idx').on(t.movementKey)]);
export const programDays = pgTable('program_days', {
  id: uuid('id').primaryKey().defaultRandom(), groupId: text('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  date: date('date', { mode: 'string' }).notNull(), seq: integer('seq').notNull().default(1), status: text('status').notNull(),
  equipmentProfileId: text('equipment_profile_id').references(() => equipmentProfiles.id),
  practiceWorkoutId: uuid('practice_workout_id').references(() => workouts.id),
  mainWorkoutId: uuid('main_workout_id').notNull().references(() => workouts.id),
  origin: jsonb('origin').notNull().default({ by: 'coach' }), coachNote: text('coach_note'),
  /** Coach's warm-up for this day only; null = the workout's saved warm-up or the suggested one. */
  warmUp: text('warm_up'),
  alternatives: jsonb('alternatives').notNull().default([]), warnings: jsonb('warnings').notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique('program_days_group_id_date_seq_key').on(t.groupId, t.date, t.seq),
  check('program_days_status_check', sql`${t.status} IN ('proposed','approved','done','skipped')`)]);
export const athleteVersions = pgTable('athlete_versions', {
  dayId: uuid('day_id').notNull().references(() => programDays.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  workout: jsonb('workout').notNull(), changes: jsonb('changes').notNull().default([]), coachingNote: jsonb('coaching_note'),
  /** Coach: give this person the standard reps and rounds today (no Individual Rx scaling). */
  rxStandard: boolean('rx_standard').notNull().default(false),
}, t => [primaryKey({ columns: [t.dayId, t.athleteId] })]);
export const results = pgTable('results', {
  id: uuid('id').primaryKey().defaultRandom(), athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  date: date('date', { mode: 'string' }).notNull(), dayId: uuid('day_id').references(() => programDays.id, { onDelete: 'set null' }),
  workoutId: uuid('workout_id').references(() => workouts.id), performed: jsonb('performed').notNull(),
  asPrescribed: boolean('as_prescribed').notNull(), completed: boolean('completed').notNull().default(true), score: jsonb('score').notNull(),
  tags: jsonb('tags'), notes: text('notes'), source: text('source').notNull(), enteredBy: text('entered_by').references(() => athletes.id),
  uncertain: boolean('uncertain').notNull().default(false), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** Made by the phone app for each new result, so a retried save (offline sync) can't create a duplicate. */
  clientId: text('client_id'),
}, t => [index('results_athlete_id_date_idx').on(t.athleteId, t.date), index('results_workout_id_idx').on(t.workoutId), unique('results_client_id_key').on(t.clientId)]);
export const measurements = pgTable('measurements', {
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }), date: date('date', { mode: 'string' }).notNull(),
  kind: text('kind').notNull(), value: numeric('value').notNull(), unit: text('unit').notNull(),
}, t => [primaryKey({ columns: [t.athleteId, t.date, t.kind] })]);
export const programmingPolicy = pgTable('programming_policy', {
  groupId: text('group_id').primaryKey().references(() => groups.id, { onDelete: 'cascade' }), policy: jsonb('policy').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
/** One-tap readiness check-in: "How do you feel today?" 1–5, one per person per day. */
export const checkIns = pgTable('check_ins', {
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }), date: date('date', { mode: 'string' }).notNull(),
  feeling: integer('feeling').notNull(), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.athleteId, t.date] }), check('check_ins_feeling_check', sql`${t.feeling} BETWEEN 1 AND 5`)]);
/** Small app-wide values, e.g. tags_version (which tag derivation the stored tags were computed with). */
export const appMeta = pgTable('app_meta', { key: text('key').primaryKey(), value: text('value').notNull() });
export const schemaMigrations = pgTable('schema_migrations', {
  name: text('name').primaryKey(), appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Signed-in devices. The cookie holds a random token; only its SHA-256 hash is stored. */
export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, t => [index('sessions_athlete_id_idx').on(t.athleteId)]);

/** AI-written coaching note per person per program day; rewritten when anything it is based on changes (input_hash). */
export const coachingNotes = pgTable('coaching_notes', {
  dayId: uuid('day_id').notNull().references(() => programDays.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  inputHash: text('input_hash').notNull(), note: jsonb('note').notNull(), model: text('model').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.dayId, t.athleteId] })]);

/** Coach's own warm-ups, to pick for any day (e.g. "Burgener + bar complex"). */
export const warmUpTemplates = pgTable('warm_up_templates', {
  id: uuid('id').primaryKey().defaultRandom(), name: text('name').notNull().unique(), body: text('body').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Coach's edit of one person's "Plan for today" on a program day; replaces the AI or built-in plan for that day. */
export const planEdits = pgTable('plan_edits', {
  dayId: uuid('day_id').notNull().references(() => programDays.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  editedAt: timestamp('edited_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.dayId, t.athleteId] })]);

/** Where and when a workout was published (e.g. the daily archive), one row per appearance. Feeds era weighting and anti-copy. */
export const workoutSources = pgTable('workout_sources', {
  workoutId: uuid('workout_id').notNull().references(() => workouts.id, { onDelete: 'cascade' }),
  source: text('source').notNull(), sourceDate: date('source_date', { mode: 'string' }).notNull(),
}, t => [primaryKey({ columns: [t.workoutId, t.source, t.sourceDate] }), index('workout_sources_date_idx').on(t.sourceDate)]);

/** The coach's layer on Chalkboard's knowledge cards (the cards themselves live in code): status changes and notes. */
export const knowledgeState = pgTable('knowledge_state', {
  cardId: text('card_id').primaryKey(),
  status: text('status'), coachNote: text('coach_note'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [check('knowledge_state_status_check', sql`${t.status} IS NULL OR ${t.status} IN ('confirmed','proposed','disputed','gap')`)]);

/** History of every change to the knowledge (who, what, when), for the change log and undo. */
export const knowledgeEvents = pgTable('knowledge_events', {
  id: uuid('id').primaryKey().defaultRandom(), cardId: text('card_id').notNull(),
  action: text('action').notNull(), detail: jsonb('detail').notNull().default({}),
  byAthlete: text('by_athlete').references(() => athletes.id, { onDelete: 'set null' }),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('knowledge_events_card_idx').on(t.cardId)]);

/** Questions the coach asked Chalkboard, with its answer and the cards it used; unanswered ones become gaps. */
export const knowledgeQuestions = pgTable('knowledge_questions', {
  id: uuid('id').primaryKey().defaultRandom(), question: text('question').notNull(), answer: text('answer').notNull(),
  cardIds: text('card_ids').array().notNull().default(sql`'{}'::text[]`), covered: boolean('covered').notNull(), gap: text('gap'),
  model: text('model').notNull(), byAthlete: text('by_athlete').references(() => athletes.id, { onDelete: 'set null' }),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

/** What the coach taught Chalkboard: the explanation, Chalkboard's draft (cards, setting changes, conflicts), the preview and the decision. */
export const knowledgeTeachings = pgTable('knowledge_teachings', {
  id: uuid('id').primaryKey().defaultRandom(), text: text('text').notNull(),
  draft: jsonb('draft').notNull(), preview: jsonb('preview'), status: text('status').notNull().default('draft'),
  decision: text('decision'), policyBefore: jsonb('policy_before'), policyAfter: jsonb('policy_after'),
  byAthlete: text('by_athlete').references(() => athletes.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
}, t => [check('knowledge_teachings_status_check', sql`${t.status} IN ('draft','confirmed','discarded','undone')`)]);

/** Cards the coach taught (same shape as methodology cards), merged into the knowledge when active. */
export const coachCards = pgTable('coach_cards', {
  id: text('id').primaryKey(), body: jsonb('body').notNull(),
  teachingId: uuid('teaching_id').references(() => knowledgeTeachings.id, { onDelete: 'set null' }),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Pods: small accountability groups (decision log 2026-12-13: coach-placed, no rotation, invited friends join the
 * inviter's pod). Phase 1 has one, the family's, made on first use from the family program's members.
 */
export const pods = pgTable('pods', {
  id: uuid('id').primaryKey().defaultRandom(), name: text('name').notNull(), kind: text('kind').notNull().default('members'),
  /** The program a pod was made from (the family pod: 'family'); null for pods the coach builds by hand. */
  groupId: text('group_id').references(() => groups.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** The pod's home area (a ZIP the coach sets, decision 0037); null = the middle of its members' ZIPs. */
  zip: text('zip'),
  /** Shown to members under "Pods near you" (the family pod never is). */
  listed: boolean('listed').notNull().default(true),
}, t => [check('pods_kind_check', sql`${t.kind} IN ('family','members')`)]);
/** A member asking to join a pod near them; the coach says yes (places them) or no. One open ask per person. */
export const podRequests = pgTable('pod_requests', {
  athleteId: text('athlete_id').primaryKey().references(() => athletes.id, { onDelete: 'cascade' }),
  podId: uuid('pod_id').notNull().references(() => pods.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export const podMembers = pgTable('pod_members', {
  podId: uuid('pod_id').notNull().references(() => pods.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  /** When they last opened the Pod: what came after is "new" and counts on the tab's badge. Null = never (joined_at counts). */
  seenAt: timestamp('seen_at', { withTimezone: true }),
}, t => [primaryKey({ columns: [t.podId, t.athleteId] }), index('pod_members_athlete_id_idx').on(t.athleteId)]);
/** A post in the pod chat: words, and optionally a result it shares ("Done! 8:50"). */
export const podPosts = pgTable('pod_posts', {
  id: uuid('id').primaryKey().defaultRandom(), podId: uuid('pod_id').notNull().references(() => pods.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  body: text('body').notNull().default(''), resultId: uuid('result_id').references(() => results.id, { onDelete: 'set null' }),
  /** 'post' (written by a person) or 'best' (posted by itself when they beat their old score). */
  kind: text('kind').notNull().default('post'),
  /** Shown at the top of the chat (Olga's weekly question); one per pod, set by a coach. */
  pinned: boolean('pinned').notNull().default(false),
  /** A photo with the post: its media key (pods/<id>.jpg) under MEDIA_BASE_URL. */
  photo: text('photo'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('pod_posts_pod_id_created_at_idx').on(t.podId, t.createdAt), check('pod_posts_kind_check', sql`${t.kind} IN ('post','best')`)]);
/** One 💪 per person per post. */
export const podCheers = pgTable('pod_cheers', {
  postId: uuid('post_id').notNull().references(() => podPosts.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.postId, t.athleteId] })]);
export const podComments = pgTable('pod_comments', {
  id: uuid('id').primaryKey().defaultRandom(), postId: uuid('post_id').notNull().references(() => podPosts.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  body: text('body').notNull(), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('pod_comments_post_id_idx').on(t.postId)]);

/**
 * Ask Coach (decision log 2026-12-12: human review first). One thread per member: their questions and the coach's
 * answers. status 'draft' is for answers the AI drafts later (only the coach sees them until sent).
 */
export const coachMessages = pgTable('coach_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The member whose thread this is. */
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  /** Who wrote it: the member, or the coach who answered. */
  authorId: text('author_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  fromCoach: boolean('from_coach').notNull().default(false),
  body: text('body').notNull(),
  status: text('status').notNull().default('sent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** When the other side saw it (member: a coach answer; coach: a member question). */
  readAt: timestamp('read_at', { withTimezone: true }),
}, t => [index('coach_messages_athlete_id_created_at_idx').on(t.athleteId, t.createdAt), check('coach_messages_status_check', sql`${t.status} IN ('sent','draft')`)]);
/**
 * Claude's draft answer to a member's latest Ask Coach question (decision 0035): one per thread, seen only by coaches,
 * who edit and send it as their own answer or discard it. A new question or a coach answer makes it stale.
 */
export const coachDrafts = pgTable('coach_drafts', {
  athleteId: text('athlete_id').primaryKey().references(() => athletes.id, { onDelete: 'cascade' }),
  /** The member message it answers; the draft only shows while that is still the last message. */
  forMessageId: uuid('for_message_id').notNull().references(() => coachMessages.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  noteForCoach: text('note_for_coach'),
  model: text('model').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
/**
 * Days a following program (Minimal Equipment) no longer takes from the program it follows: the coach changed that
 * day here (swap, move, skip, approve…), so the family's re-plans leave it alone. "Use the family's version again"
 * removes the hold.
 */
export const followHolds = pgTable('follow_holds', {
  groupId: text('group_id').notNull().references(() => groups.id, { onDelete: 'cascade' }),
  date: date('date', { mode: 'string' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.groupId, t.date] })]);
/**
 * Olga's demo clips, as the coach console keeps them (decision 0028): seeded from the built-in list
 * (fitness-core media/demos.ts), then added to, replaced and re-linked from the console. `file` is the clip's
 * place under MEDIA_BASE_URL without .mp4/.jpg; a replaced take gets a new file name so phones don't keep the old one.
 */
export const demoClips = pgTable('demo_clips', {
  slug: text('slug').primaryKey(), title: text('title').notNull(),
  /** The movement it shows (keyOf), or null: kept in the library, never shown on a workout. */
  movementKey: text('movement_key'),
  /** More movements the same clip shows (decision 0076): Dumbbell Power Snatch on the DB Snatch clip. */
  alsoKeys: text('also_keys').array(),
  file: text('file').notNull(), hidden: boolean('hidden').notNull().default(false), builtIn: boolean('built_in').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The coach's note for a week (Olga's weekly note, decision 0031): shown on Today under the workout, Monday to Sunday.
 * group_id '*' = everyone; a program's own note wins over it.
 */
export const weeklyNotes = pgTable('weekly_notes', {
  weekStart: date('week_start').notNull(),
  groupId: text('group_id').notNull().default('*'),
  body: text('body').notNull(),
  /** The Russian version (decision 0038): Russian-language members see it; empty = they see the English one. */
  bodyRu: text('body_ru').notNull().default(''),
  authorId: text('author_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.weekStart, t.groupId] })]);

/**
 * Membership pauses (decision 0032): up to 90 days in any 12 months. While paused, Today says so and the person
 * doesn't show as "gone quiet". Billing pauses with it once subscriptions exist.
 */
export const membershipPauses = pgTable('membership_pauses', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  starts: date('starts').notNull(),
  ends: date('ends').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('membership_pauses_athlete_idx').on(t.athleteId, t.ends)]);

/** Sign-in codes sent by email (decision 0033): 6 digits, 10 minutes, 5 tries. Only a hash is kept. */
export const loginCodes = pgTable('login_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  tries: integer('tries').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('login_codes_email_idx').on(t.email, t.createdAt)]);

/**
 * Invite links (decision 0033). A member's own link (kind 'member', one per person) puts friends in the inviter's pod;
 * a coach's link (kind 'coach') can name a program, a pod, a trial length and a number of uses.
 */
export const invites = pgTable('invites', {
  code: text('code').primaryKey(),
  kind: text('kind').notNull().default('member'),
  inviterId: text('inviter_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  label: text('label'),
  programId: text('program_id'),
  podId: uuid('pod_id').references(() => pods.id, { onDelete: 'set null' }),
  trialDays: integer('trial_days').notNull().default(30),
  maxUses: integer('max_uses'),
  uses: integer('uses').notNull().default(0),
  disabled: boolean('disabled').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** A challenge link (decision 0041): joining puts them in the challenge, its pod and program, free until its trial date. */
  challengeId: uuid('challenge_id').references(() => challenges.id, { onDelete: 'set null' }),
  /** A member's link (decision 0044): true puts the friend in the inviter's pod (Pod's Invite, or "Also add them to my
   * Pod" ticked in Profile); false joins the app with no pod, and the coach places them. */
  toPod: boolean('to_pod').notNull().default(true),
  /** The group link (decision 0048): joining needs no card until the challenge's trial date. */
  noCard: boolean('no_card').notNull().default(false),
  /** The last day the link works (New York time); null = no end. The coach can move it, also after it has passed. */
  expiresOn: date('expires_on', { mode: 'string' }),
}, (t) => [index('invites_inviter_idx').on(t.inviterId), check('invites_kind_check', sql`${t.kind} IN ('member','coach')`)]);

/**
 * Membership and billing (decision 0034): the Stripe customer and subscription, and the coach's comp. Access itself is
 * worked out in the API (family and coaches free, comped, subscribed, or within their free days).
 */
export const memberships = pgTable('memberships', {
  athleteId: text('athlete_id').primaryKey().references(() => athletes.id, { onDelete: 'cascade' }),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  /** Stripe's subscription status: trialing, active, past_due, canceled, unpaid, incomplete, paused. */
  status: text('status'),
  plan: text('plan'),
  trialEnd: timestamp('trial_end', { withTimezone: true }),
  periodEnd: timestamp('period_end', { withTimezone: true }),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
  comped: boolean('comped').notNull().default(false),
  compNote: text('comp_note'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('memberships_customer_idx').on(t.stripeCustomerId)]);

/**
 * Challenges (decision 0041), e.g. "12 workouts in 4 weeks". Weeks start on week_start (0 = Sunday). Only logged
 * workouts count for now (counts = 'logged_workouts'); rules holds what later formats need (check-ins, weigh-ins,
 * points, pods as teams). Everyone is in one pod (pod_id) and on one program (group_id, the "Sunday + 2" program built
 * from source_group_id). Joining through the challenge is free until trial_until.
 */
export const challenges = pgTable('challenges', {
  id: uuid('id').primaryKey().defaultRandom(), name: text('name').notNull(),
  starts: date('starts', { mode: 'string' }).notNull(), ends: date('ends', { mode: 'string' }).notNull(),
  weekStart: integer('week_start').notNull().default(0), perWeek: integer('per_week').notNull().default(3), goal: integer('goal').notNull().default(12),
  counts: text('counts').notNull().default('logged_workouts'), reward: text('reward'), rewardRu: text('reward_ru'),
  /** Optional wide photo for the phone's challenge card (R2 key challenges/<id>-<rand>.jpg, decision 0042). */
  photo: text('photo'),
  podId: uuid('pod_id').references(() => pods.id, { onDelete: 'set null' }),
  groupId: text('group_id').references(() => groups.id, { onDelete: 'set null' }),
  sourceGroupId: text('source_group_id').references(() => groups.id, { onDelete: 'set null' }),
  trialUntil: date('trial_until', { mode: 'string' }),
  rules: jsonb('rules').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export const challengeMembers = pgTable('challenge_members', {
  challengeId: uuid('challenge_id').notNull().references(() => challenges.id, { onDelete: 'cascade' }),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.challengeId, t.athleteId] }), index('challenge_members_athlete_idx').on(t.athleteId)]);
/** The coach's pick for a challenge week: which of the source program's workouts that week is the Sunday one (by its date there). */
export const challengeWeeks = pgTable('challenge_weeks', {
  challengeId: uuid('challenge_id').notNull().references(() => challenges.id, { onDelete: 'cascade' }),
  weekStart: date('week_start', { mode: 'string' }).notNull(),
  sundayFrom: date('sunday_from', { mode: 'string' }),
  sundaySeq: integer('sunday_seq').notNull().default(1),
}, (t) => [primaryKey({ columns: [t.challengeId, t.weekStart] })]);
/** Reminders to add a card, already sent to someone who joined through a no-card link (decision 0048): each stage once. */
export const offerReminders = pgTable('offer_reminders', {
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  offerCode: text('offer_code').notNull(),
  stage: integer('stage').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.athleteId, t.offerCode, t.stage] })]);

/**
 * Food Journal Companion (decision 0055). Everything it needs is in its own tables and nothing existing changes: a
 * person with no row here has the app exactly as before (workouts on, no Journal).
 */
export const companionSettings = pgTable('companion_settings', {
  athleteId: text('athlete_id').primaryKey().references(() => athletes.id, { onDelete: 'cascade' }),
  /** The two switches: the Journal (off until a coach turns it on) and the workouts (on until a coach turns them off). */
  companion: boolean('companion').notNull().default(false), workouts: boolean('workouts').notNull().default(true),
  /** The designated coach: the only person who reads this journal and gets its alerts. */
  coachId: text('coach_id').references(() => athletes.id, { onDelete: 'set null' }),
  weight: boolean('weight').notNull().default(true),
  /**
   * Which numbers the client sees (decision 0069): 'client' = their choice (my_*), 'off' = none, 'on' = what the coach
   * ticked (show_*). show_macros and my_macros stay null until saved for the first time under these rules; until then
   * companion.ts reads the older meaning, in which numbers_choice and 'on' stood for protein and fiber together.
   */
  numbers: text('numbers').notNull().default('client'), numbersChoice: boolean('numbers_choice').notNull().default(false),
  showMacros: boolean('show_macros'), showCalories: boolean('show_calories').notNull().default(false), showFiber: boolean('show_fiber').notNull().default(false),
  myMacros: boolean('my_macros'), myCalories: boolean('my_calories').notNull().default(false), myFiber: boolean('my_fiber').notNull().default(false),
  /** Grams, or percent of the calories (macros only), and whether they have read that these are estimates. */
  macrosIn: text('macros_in').notNull().default('grams'), numbersNoted: boolean('numbers_noted').notNull().default(false),
  checkIns: boolean('check_ins').notNull().default(true), checkInHour: integer('check_in_hour').notNull().default(19),
  /** The client's own switch for the evening email. */
  checkInsChoice: boolean('check_ins_choice').notNull().default(true),
  /** What they work toward, the goal weight, and what the coach tells the Companion about them. */
  goal: text('goal'), goalWeight: numeric('goal_weight'), guidance: text('guidance'),
  /** "Your balance" (decision 0056): who sees the graph, the coach's goal band (lose, stay or gain; none until set), and the client's own choice of colors. */
  graph: text('graph').notNull().default('client'), goalBand: text('goal_band'), graphColors: text('graph_colors').notNull().default('green'),
  timeZone: text('time_zone').notNull().default('America/New_York'),
  /** The client's OK: when, to which wording, and for which coach. A new coach needs a new OK before reading anything. */
  consentAt: timestamp('consent_at', { withTimezone: true }), consentVersion: integer('consent_version'), consentCoachId: text('consent_coach_id'),
  /** Answers to the safety questions: { pregnant, eatingDisorder, diabetes, kidney, allergies }. */
  health: jsonb('health'),
  startedOn: date('started_on', { mode: 'string' }),
  /** Quiet until the coach has looked (a safety kind, or 'start'): no AI, no numbers, no reminders. */
  hold: text('hold'),
  /**
   * The version for the challenge's WhatsApp group (decision 0057): they joined by themselves from a card on Today. Two
   * people read it, the coach and the backup, and the client agrees to both by name. Private clients have test = false.
   */
  test: boolean('test').notNull().default(false),
  backupId: text('backup_id').references(() => athletes.id, { onDelete: 'set null' }), consentBackupId: text('consent_backup_id'),
  /** Their last free day when a coach set one for this person; otherwise the date for everyone (app_meta). */
  freeUntil: date('free_until', { mode: 'string' }),
  /** For the goal "Lose body fat slowly", which means eating about even when weight is low for the height. */
  heightCm: numeric('height_cm'),
  /** Their answer to "Are you 18 or older?" (decision 0065). Only asked in Food Assistant, when the birth date doesn't already say it. */
  adult: boolean('adult'),
  weekOn: boolean('week_on').notNull().default(true), pausedAt: timestamp('paused_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('companion_settings_coach_idx').on(t.coachId), check('companion_settings_numbers_check', sql`${t.numbers} IN ('client','off','on')`), check('companion_settings_macros_in_check', sql`${t.macrosIn} IN ('grams','percent')`),
  check('companion_settings_graph_check', sql`${t.graph} IN ('client','coach')`), check('companion_settings_goal_band_check', sql`${t.goalBand} IN ('lose','stay','gain')`), check('companion_settings_graph_colors_check', sql`${t.graphColors} IN ('green','cream')`)]);

/** One line in the journal: something eaten, a note, or the evening wrap-up. */
export const journalEntries = pgTable('journal_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  /** Made on the phone, so a retried save is saved once. */
  clientId: text('client_id').notNull(),
  date: date('date', { mode: 'string' }).notNull(), at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  kind: text('kind').notNull().default('entry'),
  body: text('body').notNull().default(''),
  /** How it came in: text, photo, or a usual food tapped again; and how long writing it took. */
  mode: text('mode').notNull().default('text'), seconds: real('seconds'),
  /** pending → done, or failed (will be tried again), or saved (nothing for Claude to do). */
  status: text('status').notNull().default('pending'), tries: integer('tries').notNull().default(0),
  title: text('title'), isFood: boolean('is_food').notNull().default(false),
  /** Foods as understood: [{ name, amount, gramsLow, gramsHigh, per100, source }], and their sum as ranges. */
  foods: jsonb('foods').notNull().default([]), nutrition: jsonb('nutrition'),
  reply: text('reply'), question: text('question'), answer: text('answer'),
  noteForCoach: text('note_for_coach'), safety: text('safety'),
  rating: integer('rating'),
  /** The wrap-up's taps, 1 to 3: { hunger, energy, stress }, and whether everything eaten is in the journal. */
  wrap: jsonb('wrap'), complete: boolean('complete').notNull().default(false),
  coachNote: text('coach_note'), coachNoteAt: timestamp('coach_note_at', { withTimezone: true }),
  model: text('model'),
  /** The same entry read by another model, when the coach asked for it. */
  compare: jsonb('compare'),
}, (t) => [uniqueIndex('journal_entries_client_idx').on(t.athleteId, t.clientId), index('journal_entries_day_idx').on(t.athleteId, t.date)]);

/** A journal photo (JPEG, base64, without its location data). Kept here and not with the public pictures: only signed-in requests from the client or their coach get it. */
export const journalPhotos = pgTable('journal_photos', {
  entryId: uuid('entry_id').primaryKey().references(() => journalEntries.id, { onDelete: 'cascade' }),
  data: text('data').notNull(), bytes: integer('bytes').notNull(),
});

/** The second to sixth photo of the same meal; position starts at 1. */
export const journalMorePhotos = pgTable('journal_more_photos', {
  entryId: uuid('entry_id').notNull().references(() => journalEntries.id, { onDelete: 'cascade' }), position: integer('position').notNull(),
  data: text('data').notNull(), bytes: integer('bytes').notNull(),
}, (t) => [primaryKey({ columns: [t.entryId, t.position] })]);

/** Their usual foods, with numbers when a label gave them: one tap to log again. */
export const journalFoods = pgTable('journal_foods', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  name: text('name').notNull(), key: text('key').notNull(),
  /** The meal as last understood: [{ name, amount, gramsLow, gramsHigh, per100, source }]. */
  foods: jsonb('foods').notNull(), uses: integer('uses').notNull().default(1),
  lastUsed: timestamp('last_used', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('journal_foods_key_idx').on(t.athleteId, t.key)]);

/** Weigh-ins from the Journal, one a day. Apart from `measurements`, which every coach of the program can see. */
export const journalWeights = pgTable('journal_weights', {
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  date: date('date', { mode: 'string' }).notNull(), value: numeric('value').notNull(), unit: text('unit').notNull(),
}, (t) => [primaryKey({ columns: [t.athleteId, t.date] })]);

/** Between coach and client: something to try, what they agreed, or a message; with the client's answer and how it went. */
export const journalNotes = pgTable('journal_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), body: text('body').notNull(), fromAi: boolean('from_ai').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), createdBy: text('created_by'),
  reply: text('reply'), repliedAt: timestamp('replied_at', { withTimezone: true }), outcome: text('outcome'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
}, (t) => [index('journal_notes_athlete_idx').on(t.athleteId, t.createdAt), check('journal_notes_kind_check', sql`${t.kind} IN ('try','agreed','message')`)]);

/** What to look at before a call: patterns with their evidence, things to try, questions to ask. Only the coach sees it. */
export const journalSheets = pgTable('journal_sheets', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(), fromDay: date('from_day', { mode: 'string' }).notNull(), toDay: date('to_day', { mode: 'string' }).notNull(),
  content: jsonb('content').notNull(), model: text('model').notNull(),
}, (t) => [index('journal_sheets_athlete_idx').on(t.athleteId, t.createdAt)]);

/** Safety alerts for the designated coach: open until they say what they did. */
export const journalAlerts = pgTable('journal_alerts', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  entryId: uuid('entry_id').references(() => journalEntries.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(), detail: text('detail'), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  emailedAt: timestamp('emailed_at', { withTimezone: true }), handledAt: timestamp('handled_at', { withTimezone: true }), handledBy: text('handled_by'), handledNote: text('handled_note'),
}, (t) => [index('journal_alerts_athlete_idx').on(t.athleteId, t.createdAt)]);

/** The complete log: what the client, the coach and the Companion did, and when. Never the words of an entry. */
export const journalEvents = pgTable('journal_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(), actor: text('actor').notNull(), type: text('type').notNull(), detail: jsonb('detail').notNull().default({}),
}, (t) => [index('journal_events_athlete_idx').on(t.athleteId, t.at)]);

/** Every request to Claude the Companion makes, with its tokens and price. */
export const aiRuns = pgTable('ai_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').references(() => athletes.id, { onDelete: 'set null' }), entryId: uuid('entry_id'),
  purpose: text('purpose').notNull(), model: text('model').notNull(), at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  inputTokens: integer('input_tokens').notNull().default(0), outputTokens: integer('output_tokens').notNull().default(0),
  cacheWriteTokens: integer('cache_write_tokens').notNull().default(0), cacheReadTokens: integer('cache_read_tokens').notNull().default(0),
  costUsd: real('cost_usd').notNull().default(0), ms: integer('ms').notNull().default(0), ok: boolean('ok').notNull(), problem: text('problem'),
  /** Made for someone in the WhatsApp group's version, which has its own monthly limit. */
  test: boolean('test').notNull().default(false),
}, (t) => [index('ai_runs_at_idx').on(t.at), index('ai_runs_athlete_idx').on(t.athleteId, t.at)]);

/** The card on Today for the WhatsApp group's version: who put it away, and who a coach invited by hand. No row = not answered yet. */
export const companionOffers = pgTable('companion_offers', {
  athleteId: text('athlete_id').primaryKey().references(() => athletes.id, { onDelete: 'cascade' }),
  dismissedAt: timestamp('dismissed_at', { withTimezone: true }), invited: boolean('invited').notNull().default(false),
});

/** What "Your week" looks for (decision 0060), most important first. A coach switches each one on. */
export const companionPatterns = pgTable('companion_patterns', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** `sees` is for the assistant, in English; people read `why`. */
  name: text('name').notNull(), sees: text('sees').notNull(), whyEn: text('why_en').notNull(), whyRu: text('why_ru').notNull(),
  active: boolean('active').notNull().default(false), position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** The ideas of a pattern; Claude can only pick numbers from this list. Rows without a pattern are the list from before decision 0060 and are no longer used. */
export const companionIdeas = pgTable('companion_ideas', {
  id: uuid('id').primaryKey().defaultRandom(),
  patternId: uuid('pattern_id').references(() => companionPatterns.id, { onDelete: 'cascade' }),
  en: text('en').notNull(), ru: text('ru').notNull(), active: boolean('active').notNull().default(false), position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** "Your week" (decision 0057): one a week per person, named by its Monday, with their answers. */
export const journalWeeks = pgTable('journal_weeks', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').notNull().references(() => athletes.id, { onDelete: 'cascade' }),
  week: date('week', { mode: 'string' }).notNull(),
  /** making → done, or failed (tried again, three times at most). */
  status: text('status').notNull().default('making'), tries: integer('tries').notNull().default(1), startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  well: text('well'), standsOut: text('stands_out'),
  /** The pattern, why it matters and the two ideas as they saw them, in their language. Reply: yes (the first), second, or no (neither). */
  patternId: uuid('pattern_id').references(() => companionPatterns.id, { onDelete: 'set null' }), why: text('why'),
  ideaId: uuid('idea_id').references(() => companionIdeas.id, { onDelete: 'set null' }), idea: text('idea'),
  idea2Id: uuid('idea2_id').references(() => companionIdeas.id, { onDelete: 'set null' }), idea2: text('idea2'), ideaReply: text('idea_reply'),
  /** Their answer to "What got in your way this week?", and the fixed safety message when it needed one. */
  blocker: text('blocker'), blockerAt: timestamp('blocker_at', { withTimezone: true }), support: text('support'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
}, (t) => [uniqueIndex('journal_weeks_week_idx').on(t.athleteId, t.week)]);

/** Foods looked up at USDA FoodData Central (public domain), kept so the same food is asked once. Null = nothing fit. */
export const foodReference = pgTable('food_reference', {
  query: text('query').primaryKey(), found: jsonb('found').notNull(), at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * App activity (decision 0074). A visit is one sitting with the app; a visitor is one browser or phone, known by a random
 * id. Visits before sign-in have no athlete; signing in on the same browser gives them one. Nothing here comes from what
 * people type (fitness-core members/activity.ts is the full list). Deleting an account deletes its rows.
 */
export const appVisits = pgTable('app_visits', {
  id: text('id').primaryKey(), visitorId: text('visitor_id').notNull(),
  athleteId: text('athlete_id').references(() => athletes.id, { onDelete: 'cascade' }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  /** 'web', 'ios' or 'android' (the installed apps), and on the web whether it was opened from the Home Screen icon. */
  platform: text('platform').notNull(), fromIcon: boolean('from_icon').notNull().default(false),
  /** "iPhone", "Android", "Computer"; "Safari 26"; the app's language; minutes from UTC, to know the hour people train. */
  device: text('device'), browser: text('browser'), language: text('language'), utcOffset: integer('utc_offset'),
  /** The invite link the visit came through (invites.code), kept as text: the link may be gone later. */
  invite: text('invite'),
}, (t) => [index('app_visits_athlete_idx').on(t.athleteId, t.startedAt), index('app_visits_visitor_idx').on(t.visitorId), index('app_visits_started_idx').on(t.startedAt)]);
export const appEvents = pgTable('app_events', {
  /** Made in the app, so a repeated send is stored once. */
  id: text('id').primaryKey(),
  visitId: text('visit_id').notNull().references(() => appVisits.id, { onDelete: 'cascade' }),
  at: timestamp('at', { withTimezone: true }).notNull(),
  name: text('name').notNull(), screen: text('screen').notNull().default(''), ms: integer('ms'),
  detail: jsonb('detail').notNull().default({}),
}, (t) => [index('app_events_visit_idx').on(t.visitId, t.at), index('app_events_name_idx').on(t.name, t.at)]);

/**
 * Emails written in the console (decision 0081): one-time ones and the welcome series, each to one list on one day. Who
 * is on the list is worked out when it goes out, so people who join later get the later ones.
 */
export const emails = pgTable('emails', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The series it belongs to, in the coach's words ("Welcome, January challenge"); null = a one-time email. */
  series: text('series'),
  subject: text('subject').notNull().default(''), body: text('body').notNull().default(''),
  /** For people who use the app in Russian; empty = they get the English one. */
  subjectRu: text('subject_ru').notNull().default(''), bodyRu: text('body_ru').notNull().default(''),
  /** The list: 'members' (everyone in the app), 'challenge' and which, 'people' (everyone we know who isn't in the app) or 'people_list' and which. A deleted challenge leaves nobody, never everybody. */
  list: text('list').notNull().default('challenge'),
  challengeId: uuid('challenge_id').references(() => challenges.id, { onDelete: 'set null' }),
  /** For the list 'people_list' (decision 0082): which brought-in list. Undone = nobody. */
  peopleListId: uuid('people_list_id').references(() => contactLists.id, { onDelete: 'set null' }),
  who: text('who').notNull().default('all'),
  sendAt: timestamp('send_at', { withTimezone: true }),
  /** draft → scheduled → sending → sent. Missed = the server wasn't awake in time; nothing went out. */
  status: text('status').notNull().default('draft'),
  createdBy: text('created_by'), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  startedAt: timestamp('started_at', { withTimezone: true }), sentAt: timestamp('sent_at', { withTimezone: true }),
}, (t) => [index('emails_status_idx').on(t.status, t.sendAt),
  check('emails_lists_check', sql`${t.list} IN ('members','challenge','people','people_list')`), check('emails_people_check', sql`${t.who} IN ('all','in','out','card','nocard','trained','coached','asked','client')`), check('emails_status_check', sql`${t.status} IN ('draft','scheduled','sending','sent','missed')`)]);

/** One row per person per email, written before it goes out, so nobody can get the same one twice. Its id is in their links. */
export const emailSends = pgTable('email_sends', {
  id: uuid('id').primaryKey().defaultRandom(),
  emailId: uuid('email_id').notNull().references(() => emails.id, { onDelete: 'cascade' }),
  /** One of the two: a member, or someone who isn't in the app. */
  athleteId: text('athlete_id').references(() => athletes.id, { onDelete: 'cascade' }),
  contactId: uuid('contact_id').references(() => contacts.id, { onDelete: 'cascade' }),
  address: text('address').notNull(), language: text('language').notNull(),
  /** sending → sent or failed (tried three times at most). */
  status: text('status').notNull().default('sending'), tries: integer('tries').notNull().default(1), problem: text('problem'),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(), clickedAt: timestamp('clicked_at', { withTimezone: true }),
  unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
}, (t) => [unique('email_sends_once').on(t.emailId, t.athleteId), unique('email_sends_once_contact').on(t.emailId, t.contactId), index('email_sends_address_idx').on(t.address), index('email_sends_athlete_idx').on(t.athleteId)]);

/** Addresses we never write to again with these emails. Kept when an account is deleted, so a new one stays left out. */
export const emailStops = pgTable('email_stops', {
  address: text('address').primaryKey(), reason: text('reason').notNull().default('unsubscribed'),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

/** A list someone brought in (decision 0082), so it can be written to, or undone. */
export const contactLists = pgTable('contact_lists', {
  id: uuid('id').primaryKey().defaultRandom(), name: text('name').notNull(), kind: text('kind').notNull(),
  addedBy: text('added_by'), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
/**
 * People we know who may not be in the app: from old lists, or added by hand. The same email is the same person, so once
 * they join, the member is who the console shows and this row only says where we knew them from.
 */
export const contacts = pgTable('contacts', {
  id: uuid('id').primaryKey().defaultRandom(), name: text('name').notNull().default(''),
  /** Lowercase. Null = we only have a phone number. */
  email: text('email'), phone: text('phone'), language: text('language').notNull().default('en'),
  /** How we know them: trained with us, coached online before, asked about it, or Olga's client now (left out of emails to everyone). */
  kind: text('kind').notNull(),
  firstListId: uuid('first_list_id').references(() => contactLists.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique('contacts_email_key').on(t.email), check('contacts_kind_check', sql`${t.kind} IN ('trained','coached','asked','client')`)]);
export const contactListPeople = pgTable('contact_list_people', {
  listId: uuid('list_id').notNull().references(() => contactLists.id, { onDelete: 'cascade' }),
  contactId: uuid('contact_id').notNull().references(() => contacts.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.listId, t.contactId] }), index('contact_list_people_contact_idx').on(t.contactId)]);
/** What a coach wrote down about someone in People. */
export const peopleNotes = pgTable('people_notes', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').references(() => athletes.id, { onDelete: 'cascade' }), contactId: uuid('contact_id').references(() => contacts.id, { onDelete: 'cascade' }),
  /** 'note', or 'sent' for a message a coach wrote to them from Follow up. */
  kind: text('kind').notNull().default('note'),
  body: text('body').notNull(), writtenBy: text('written_by'), at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('people_notes_athlete_idx').on(t.athleteId), index('people_notes_contact_idx').on(t.contactId)]);
/**
 * Follow up (decision 0082): who to write to works itself out; this only keeps what a coach decided about it. For a reason
 * the app found ('stuck', 'quiet', …) it hides them until then; 'planned' is a day the coach chose, and shows them from then.
 */
export const followUps = pgTable('follow_ups', {
  id: uuid('id').primaryKey().defaultRandom(),
  athleteId: text('athlete_id').references(() => athletes.id, { onDelete: 'cascade' }), contactId: uuid('contact_id').references(() => contacts.id, { onDelete: 'cascade' }),
  reason: text('reason').notNull(), until: timestamp('until', { withTimezone: true }).notNull(), note: text('note'),
  setBy: text('set_by'), at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [unique('follow_ups_athlete').on(t.athleteId, t.reason), unique('follow_ups_contact').on(t.contactId, t.reason)]);
