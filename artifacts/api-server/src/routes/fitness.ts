import { Router, type IRouter } from 'express';
import cookieParser from 'cookie-parser';
import { timingSafeEqual } from 'node:crypto';
import { getGroup, getPolicy, getEquipmentProfiles, syncFollower, refreshMovementCatalog, holdDates, heldDates, sql, importLibrary, libraryCounts, flaggedWorkouts, readLibrary } from '@workspace/fitness-db';
import { GetPlannerOptionsQueryParams, PreviewPlanBody, UsePreviewedPlanBody, SavePlannerBoardBody, SettleWorkoutLoadBody, FamilyLoginBody, FitnessActionBody, FitnessActionParams, GetFitnessPageQueryParams, GetFitnessPageResponse, ChangeMyPasswordBody, SetAthletePasswordBody, SetAthletePasswordParams, GetTodayQueryParams, GetCoachingNoteQueryParams, SetPlanNoteBody, GetHistoryQueryParams, GetWorkoutDetailQueryParams, SearchWorkoutsQueryParams, LogResultBody, DeleteResultParams, CreateWorkoutBody, SetLoadProfileBody, SetLoadProfileParams, SetAthleteVersionBody, SetKnowledgeCardBody, AskKnowledgeBody, TeachKnowledgeBody, DecideTeachingBody, SaveMeasurementsBody, ImportWeightsBody, SaveCheckInBody, SetConditioningPriorBody, SetWeaknessesBody,
  AppLoginResponse, GetAppMeResponse, GetAppTodayQueryParams, GetAppCoachResponse, AppAskCoachBody, AppAskCoachResponse, GetCoachInboxResponse, GetCoachOverviewQueryParams, GetCoachOverviewResponse, GetCoachAppUseResponse, GetCoachThreadQueryParams, GetCoachThreadResponse, CoachReplyBody, CoachReplyResponse, CoachDraftActionBody, CoachDraftActionResponse, GetAppPodQueryParams, GetAppPodResponse, AppPodPostBody, AppPodPostResponse, AppPodCheerBody, AppPodCheerResponse, AppPodCommentBody, AppPodCommentResponse, AppPodDeleteBody, AppPodDeleteResponse, GetAppPodUnreadResponse, SetAppPodNotifyBody, SetAppPodNotifyResponse, AppPodPinBody, AppPodPinResponse, AppPhotoBody, AppPhotoResponse, GetAppIntakeQueryParams, GetAppIntakeResponse, SaveAppIntakeBody, SaveAppIntakeResponse, SaveIntakeQuestionsBody, SaveIntakeQuestionsResponse, GetCoachNotesQueryParams, GetCoachNotesResponse, SaveCoachNoteBody, SaveCoachNoteResponse, GetAppPauseQueryParams, GetAppPauseResponse, SetAppPauseBody, SetAppPauseResponse, GetAppNearbyPodsResponse, SetAppLanguageBody, SetAppNameBody, SetAppNameResponse, SendAppActivityBody, SendAppActivityResponse, SetAppLanguageResponse, AppNearbyPodsActionBody, AppNearbyPodsActionResponse, DeleteAppAccountBody, DeleteAppAccountResponse, AppEmailCodeBody, AppEmailCodeResponse, AppEmailLoginBody, AppEmailLoginResponse, GetAppInviteInfoQueryParams, GetAppInviteInfoResponse, GetAppInviteResponse, GetCoachInvitesResponse, CoachInviteActionBody, CoachInviteActionResponse, SetMemberEmailBody, SetMemberEmailResponse, SetMemberZipBody, SetMemberParkBody, SetMemberParkResponse, SetAppParkBody, SetAppParkResponse, SetMemberZipResponse, GetAppMembershipResponse, AppMembershipCheckoutResponse, AppMembershipPortalResponse, SetMemberCompBody, SetMemberCompResponse, GetCoachPriceResponse, SetCoachPriceBody, SetCoachPriceResponse, GetAppProgressQueryParams, GetAppProgressResponse, GetAppTodayResponse, GetAppHistoryQueryParams, GetAppHistoryResponse, GetAppWorkoutQueryParams, GetAppWorkoutResponse, AppLogResultBody, AppLogResultResponse, GetCoachPodsQueryParams, GetCoachPodsResponse, GetCoachPodPostsQueryParams, GetCoachPodPostsResponse, CoachPodActionBody, CoachPodActionResponse, GetCoachDemosQueryParams, GetCoachMovementsQueryParams, GetCoachMovementsResponse, CoachMovementSaveBody, CoachMovementSaveResponse, CoachMovementDeleteBody, CoachMovementDeleteResponse, GetCoachDemosResponse, CoachDemoUploadLinkBody, CoachDemoUploadLinkResponse, CoachDemoActionBody, CoachDemoActionResponse, GetCoachLibraryResponse, GetCoachLibraryWorkoutQueryParams, GetCoachLibraryWorkoutResponse, ReadCoachLibraryTextBody, ReadCoachLibraryTextResponse, SaveCoachLibraryWorkoutBody, SaveCoachLibraryWorkoutResponse, CoachLibraryActionBody, CoachLibraryActionResponse, GetAppChallengeQueryParams, GetAppChallengeResponse, GetCoachChallengesResponse, GetCoachChallengeQueryParams, GetCoachChallengeResponse, SaveCoachChallengeBody, SaveCoachChallengeResponse, CoachChallengeActionBody, CoachChallengeActionResponse, GetAppDetailsResponse, SetAppDetailsBody, SetAppDetailsResponse, GetCoachDetailsResponse, SetCoachDetailsBody, SetCoachDetailsResponse, GetCoachMemberDetailsQueryParams, GetCoachMemberDetailsResponse, SetCoachMemberDetailsBody, SetCoachMemberDetailsResponse } from '@workspace/api-zod';
import { COOKIE } from '../fitness/auth';
import * as accounts from '../fitness/accounts';
import { SESSION_COOKIE, SESSION_DAYS } from '../fitness/accounts';
import * as logging from '../fitness/logging';
import * as data from '../fitness/data';
import * as demos from '../fitness/demos';
import * as movementAdmin from '../fitness/movement-admin';
import * as pods from '../fitness/pods';
import * as nearbyPods from '../fitness/nearby-pods';
import * as askCoach from '../fitness/ask-coach';
import { deleteMyAccount } from '../fitness/delete-account';
import { overview } from '../fitness/overview';
import { getPlannedDays } from '../fitness/program';
import * as program from '../fitness/program-actions';
import * as planner from '../fitness/planner';
import * as settings from '../fitness/settings-actions';
import * as warmups from '../fitness/warmups';
import * as knowledge from '../fitness/knowledge';
import * as knowledgeAsk from '../fitness/knowledge-ask';
import * as teaching from '../fitness/knowledge-teach';
import * as picture from '../fitness/athlete-picture';
import * as people from '../fitness/people';
import * as designer from '../fitness/designer';
import * as app from '../fitness/app-view';
import * as intake from '../fitness/intake';
import * as notes from '../fitness/notes';
import * as pause from '../fitness/pause';
import * as signin from '../fitness/signin';
import * as billing from '../fitness/billing';
import * as offerReminders from '../fitness/offer-reminders';
import * as libraryReview from '../fitness/library-review';
import * as challenges from '../fitness/challenge';
import * as details from '../fitness/details';
import * as ahead from '../fitness/ahead';
import * as activity from '../fitness/activity';
import { appUse } from '../fitness/app-use';
import * as emails from '../fitness/emails';
import * as known from '../fitness/contacts';
import * as followUp from '../fitness/follow-up';
import { libraryGz, getPublishedProfile } from '../fitness/library-data';
import * as i18n from '../fitness/i18n';
import * as companion from '../fitness/companion';
import * as journal from '../fitness/journal';
import * as journalCoach from '../fitness/journal-coach';
import * as foodTest from '../fitness/food-test';
import * as journalTick from '../fitness/journal-tick';
import { GetCoachFollowUpResponse, CoachFollowUpActionBody, CoachFollowUpActionResponse, GetCoachGrowthQueryParams, GetCoachGrowthResponse, GetCoachPeopleQueryParams, GetCoachPeopleResponse, GetCoachPersonQueryParams, GetCoachPersonResponse, SaveCoachPersonBody, SaveCoachPersonResponse, CoachPersonActionBody, CoachPersonActionResponse, ImportCoachPeopleBody, ImportCoachPeopleResponse } from '@workspace/api-zod';
import { GetCoachEmailsResponse, GetCoachEmailQueryParams, GetCoachEmailResponse, SaveCoachEmailBody, SaveCoachEmailResponse, CoachEmailActionBody, CoachEmailActionResponse } from '@workspace/api-zod';
import { StepAppFoodTestBody, StepAppFoodTestResponse, StartAppFoodTestBody, StartAppFoodTestResponse, AnswerAppWeekBody, AnswerAppWeekResponse, GetCoachFoodTestResponse, SetCoachFoodTestBody, SetCoachFoodTestResponse, SetCoachFoodChallengeBody, SetCoachFoodChallengeResponse, SetCoachFoodIdeaBody, SetCoachFoodPatternBody, SetCoachFoodPatternResponse, SetCoachFoodIdeaResponse, SetCoachFoodTesterBody, SetCoachFoodTesterResponse, GetAppJournalQueryParams, GetAppJournalResponse, StartAppJournalBody, StartAppJournalResponse, AddAppJournalEntryBody, AddAppJournalEntryResponse, ThinkAppJournalEntryBody, ThinkAppJournalEntryResponse, ChangeAppJournalEntryBody, ChangeAppJournalEntryResponse, WrapAppJournalDayBody, WrapAppJournalDayResponse, SetAppJournalWeightBody, SetAppJournalWeightResponse, SetAppJournalChoiceBody, SetAppJournalChoiceResponse, AnswerAppJournalNoteBody, AnswerAppJournalNoteResponse, GetAppJournalPhotoQueryParams, GetAppJournalPhotoResponse, EraseAppJournalBody, EraseAppJournalResponse, GetCoachCompanionQueryParams, GetCoachCompanionResponse, SetCoachCompanionBody, SetCoachCompanionResponse, SetCompanionModelBody, SetCompanionModelResponse, GetCoachJournalQueryParams, GetCoachJournalResponse, CoachJournalActionBody, CoachJournalActionResponse } from '@workspace/api-zod';

const router: IRouter = Router();
// Phone app errors in the person's language (decision 0038): any { error } sent on /fitness/app/*.
router.use('/fitness/app', (req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body: any) => {
    if (body && typeof body.error === 'string' && res.statusCode >= 400) {
      const lang = (res.locals.user as accounts.User | undefined)?.language ?? i18n.languageOf(req.get('accept-language'));
      body = { ...body, error: i18n.errorIn(body.error, lang) };
    }
    return json(body);
  };
  next();
});
router.use(cookieParser());
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
// A movement changed on another server shows here within a minute.
router.use((_req, _res, next) => { refreshMovementCatalog().catch(() => {}); next(); });
const safeNext = (value: unknown) => typeof value === 'string' && /^\/(?![\\/])/.test(value) && !/[\r\n\\]/.test(value) ? value : '/';
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const failures = new Map<string, { count: number; until: number }>();
const cookieParserToken = (req: { cookies?: Record<string, string> }) => req.cookies?.[SESSION_COOKIE];
/** The phone app signs in with a bearer token (Authorization: Bearer …) instead of the browser cookie. */
const bearerToken = (req: { get(name: string): string | undefined }) => {
  const m = /^Bearer ([A-Za-z0-9_-]{20,200})$/.exec(req.get('authorization') ?? '');
  return m?.[1];
};
const tokenOf = (req: { cookies?: Record<string, string>; get(name: string): string | undefined }) => bearerToken(req) ?? cookieParserToken(req);

const isProd = () => process.env.NODE_ENV === 'production';
const cookieOpts = () => ({ httpOnly: true, sameSite: 'lax' as const, secure: isProd(), maxAge: SESSION_DAYS * 86400000, path: '/' });
/**
 * Failed attempts are counted per account (10 in 15 minutes) and, much higher, per address: behind the host's proxy many
 * people can share one address, and one person's typos must not lock everyone out (decision 0066).
 */
const PER_ACCOUNT = 10, PER_ADDRESS = 200;
const tooMany = (key: string, limit = PER_ACCOUNT) => { const a = failures.get(key); return !!a && a.until > Date.now() && a.count >= limit; };
const fail = (key: string) => {
  const a = failures.get(key);
  if (failures.size > 1000) for (const [k, v] of failures) if (v.until < Date.now()) failures.delete(k);
  failures.set(key, { count: a && a.until > Date.now() ? a.count + 1 : 1, until: Date.now() + 900000 });
};

/** Checks a name and password (with the failed-attempt limit); sends the error and returns undefined when it fails. */
async function checkLogin(req: any, res: any) {
  const parsed = FamilyLoginBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.name.trim()) { res.status(400).json({ error: 'Enter your name and password.' }); return undefined; }
  const key = `name:${parsed.data.name.trim().toLowerCase().slice(0, 100)}`, address = `ip:${req.ip ?? 'unknown'}`;
  if (tooMany(key) || tooMany(address, PER_ADDRESS)) { res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' }); return undefined; }
  const found = await accounts.findAthleteByName(parsed.data.name);
  let ok = false;
  if (found?.passwordHash) ok = await accounts.verifyPassword(parsed.data.password, found.passwordHash);
  else if (found?.user.isCoach && process.env.APP_PASSWORD) ok = same(parsed.data.password, process.env.APP_PASSWORD);
  if (!ok) {
    fail(key); fail(address);
    const noPassword = found && !found.passwordHash && !found.user.isCoach;
    res.status(401).json({ error: noPassword ? `${found!.user.name} doesn't have a password yet. Ask the coach to set one on the Family page.` : "Name or password didn't match." });
    return undefined;
  }
  failures.delete(key);
  return { found: found!, next: parsed.data.next };
}

router.post('/fitness/login', async (req, res) => {
  const ok = await checkLogin(req, res);
  if (!ok) return;
  res.cookie(SESSION_COOKIE, await accounts.createSession(ok.found.user.id), cookieOpts());
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true, redirect: !ok.found.passwordHash ? '/account?setup=1' : safeNext(ok.next) });
});

// Phone app: the same name and password for now (email codes come before members join); the token goes in the
// Authorization header. A coach still on the first-sign-in password sets their own on the web first.
router.post('/fitness/app/login', async (req, res) => {
  const ok = await checkLogin(req, res);
  if (!ok) return;
  if (!ok.found.passwordHash) { res.status(401).json({ error: 'Set your own password in the web app first (Account), then sign in here.' }); return; }
  const u = ok.found.user;
  res.json(AppLoginResponse.parse({ token: await accounts.createSession(u.id),
    user: app.appUser(u) }));
});

// Email codes and invites (decision 0033). Public: they come before a session exists. Errors count toward the same
// per-address limit as passwords.
const publicWrap = (fn: (req: any) => Promise<unknown>) => async (req: any, res: any) => {
  const address = `code:${req.ip ?? 'unknown'}`, email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 200) : '';
  const key = email && `email:${email}`;
  if ((key && tooMany(key)) || tooMany(address, PER_ADDRESS)) { res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' }); return; }
  try { res.json(await fn(req)); }
  catch (e) {
    if (e instanceof logging.InputError) { if (!(e instanceof signin.DetailsError)) { if (key) fail(key); fail(address); } res.status(e.status).json({ error: e.message }); return; }
    req.log?.error?.(e); res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};
router.post('/fitness/app/email-code', publicWrap(async (req) => {
  const p = AppEmailCodeBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Enter your email.');
  return AppEmailCodeResponse.parse(await signin.requestCode(p.data));
}));
router.post('/fitness/app/email-login', publicWrap(async (req) => {
  const p = AppEmailLoginBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Enter the code from the email.');
  // A new account keeps the language the sign-up screens were in (the phone's), so its emails match; Profile changes it.
  const r = await signin.verifyCode({ ...p.data, language: i18n.languageOf(req.get('accept-language')) });
  // Joined through a challenge (decision 0041): straight on to Stripe Checkout, card up front, free until the trial date.
  // The WhatsApp group's link asks for no card (decision 0048).
  let checkoutUrl: string | null = null;
  if (!r.noCard && billing.billingEnabled() && await challenges.challengeTrialOf(r.user.id)) {
    const m = await billing.membershipOf(r.user.id);
    if (m.canSubscribe) {
      const back = `/app/welcome${p.data.invite ? `?i=${encodeURIComponent(p.data.invite)}` : ''}`;
      checkoutUrl = (await billing.checkout(r.user, publicBase(req), { successPath: back, cancelPath: back }).catch(() => null))?.url ?? null;
    }
  }
  return AppEmailLoginResponse.parse({ token: r.token, user: app.appUser(r.user), checkoutUrl, noCard: r.noCard });
}));
router.get('/fitness/app/invite-info', publicWrap(async (req) => {
  const p = GetAppInviteInfoQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Invite not found.');
  return GetAppInviteInfoResponse.parse(await signin.invitePublic(p.data.code));
}));
/** The address invite links point at: PUBLIC_APP_URL, or the host the request came to. */
const publicBase = (req: any) => process.env.PUBLIC_APP_URL || `${String(req.headers['x-forwarded-proto'] ?? req.protocol).split(',')[0]}://${req.headers['x-forwarded-host'] ?? req.get('host')}`;

// How the app is used (decision 0074), before and after sign-in. It never fails loudly: the app doesn't wait for it.
router.post('/fitness/app/activity', async (req, res) => {
  const p = SendAppActivityBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Not readable.' }); return; }
  try {
    const user = await accounts.userForSession(bearerToken(req));
    if (activity.overLimit(p.data.visitor, !!user, p.data.events.length)) { res.status(429).json({ error: 'Too much at once.' }); return; }
    await activity.save(user, p.data);
    res.json(SendAppActivityResponse.parse({ ok: true }));
  } catch (e) { req.log?.error?.(e); res.status(500).json({ error: 'Not saved.' }); }
});

router.post('/fitness/app/logout', async (req, res) => {
  await accounts.endSession(bearerToken(req));
  res.json({ ok: true });
});

router.post('/fitness/logout', async (req, res) => {
  await accounts.endSession(cookieParserToken(req));
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true, redirect: '/login' });
});

// Links in emails written in the console (decision 0081): people open them without signing in.
router.get('/fitness/e/c/:id/:n', async (req, res) => {
  try { res.redirect(302, await emails.click(req.params.id, req.params.n, req.method === 'GET')); }
  catch (e) { req.log?.error?.(e); res.redirect(302, '/app/'); }
});
const stopPage = (confirmed: boolean) => async (req: any, res: any) => {
  try { res.type('html').send(await emails.stopPage(req.params.id, confirmed)); }
  catch (e) { req.log?.error?.(e); res.status(500).type('html').send('Something went wrong. Please try again, or reply to the email.'); }
};
router.get('/fitness/e/u/:id', stopPage(false));
router.post('/fitness/e/u/:id', stopPage(true));

// Reminders to add a card (decision 0048) go out while people use the app: Replit stops an idle server, so a timer alone could sleep.
router.use('/fitness', (_req, _res, next) => { offerReminders.tick(); journalTick.tick(); emails.tick(); next(); });

// Every other /fitness route needs a signed-in person. Local development without APP_PASSWORD runs as the coach.
router.use('/fitness', async (req, res, next) => {
  const user = await accounts.userForSession(tokenOf(req));
  if (user) { res.locals.user = user; next(); return; }
  if (!isProd() && !process.env.APP_PASSWORD) {
    const coach = await accounts.getCoach().catch(() => undefined);
    if (coach) { res.locals.user = coach; next(); return; }
    if (req.path === '/pages') { next(); return; } // empty development database: let screens show their own message
  }
  if (isProd() && !process.env.APP_PASSWORD) {
    const anyPassword = await accounts.listAthletes().then((a) => a.some((x) => x.hasPassword)).catch(() => false);
    if (!anyPassword) { res.status(503).json({ error: 'APP_PASSWORD is not set. Add it as a secret, then restart.' }); return; }
  }
  res.status(401).json({ error: 'Sign-in required.' });
});
const userOf = (res: { locals: Record<string, unknown> }) => res.locals.user as accounts.User | undefined;
/** The language for a phone request: the signed-in person's setting, else the phone's Accept-Language (decision 0038). */
const langOf = (req: any, res: { locals: Record<string, unknown> }): i18n.Lang => userOf(res)?.language ?? i18n.languageOf(req.get?.('accept-language'));
// Someone archived (decision 0070) can see their membership, rejoin, change the language or delete the account, and nothing else.
const ARCHIVED_MAY = new Set(['/me', '/app/me', '/app/membership', '/app/membership/checkout', '/app/membership/portal', '/app/language', '/app/delete-account']);
router.use('/fitness', (req, res, next) => {
  if (userOf(res)?.archived && !ARCHIVED_MAY.has(req.path)) { res.status(403).json({ error: 'Your membership has ended. Open the app to join again.' }); return; }
  next();
});
const COACH_SCREENS = new Set(['calendar', 'program', 'analysis', 'settings']);
router.use('/fitness', (req, res, next) => {
  // Cross-site checks are for cookies; a request signed with a bearer token can't be forged by another site.
  if (req.method !== 'GET' && !bearerToken(req)) {
    const origin = req.get('origin');
    const host = req.get('x-forwarded-host') ?? req.get('host');
    if (origin && new URL(origin).host !== host) { res.status(403).json({ error: 'Cross-site requests are not allowed.' }); return; }
  }
  next();
});

const date = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
router.get('/fitness/pages', async (req, res) => {
  const parsed = GetFitnessPageQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: 'Unknown fitness screen.' }); return; }
  const { screen, from, to } = parsed.data;
  const user = userOf(res);
  if (user && COACH_SCREENS.has(screen) && !(await data.isCoaching(user))) { res.status(403).json({ error: 'This page is for the coach.' }); return; }
  if ((from && !date(from)) || (to && !date(to))) { res.status(400).json({ error: 'Use a valid YYYY-MM-DD date.' }); return; }
  const latestDate = await data.getLatestDate();
  const start = from ?? `${latestDate.slice(0, 4)}-01-01`, end = to ?? `${latestDate.slice(0, 4)}-12-31`;
  if (start > end || Date.parse(end) - Date.parse(start) > 3660 * 86400000) { res.status(400).json({ error: 'Choose a valid date range of up to 10 years.' }); return; }
  // Coach screens are about one program (the X-Program header; the family's by default).
  let g = data.GROUP_ID;
  if (user && COACH_SCREENS.has(screen) || (user && screen === 'benchmarks' && (user.isCoach || req.get('x-program')))) {
    try { g = await data.programFor(user!, req.get('x-program')); } catch { res.status(403).json({ error: 'You do not coach this program.' }); return; }
  }
  // A program that follows the family's (minimal-equipment track) is brought in step before it is shown.
  if (g !== data.GROUP_ID && (screen === 'program' || screen === 'calendar')) await syncFollower(g, data.GROUP_ID, start, end);
  let payload: Record<string, unknown>;
  switch (screen) {
    case 'calendar': payload = { latestDate, days: [...(await data.getDays(start, end, g)).entries()] }; break;
    case 'analysis': { const who = await data.analysisAthlete(g); payload = { latestDate, use: await data.getMovementUse(start, end, who), mix: await data.getMix(start, end, who) }; break; }
    case 'benchmarks': {
      const all = await data.getAthletes(user && !user.isCoach && !req.get('x-program') ? await data.programOfAthlete(user.id) : g);
      const mineOnly = user && !user.isCoach;
      const rows = await data.getBenchmarks();
      payload = {
        rows: mineOnly ? rows.map((r) => ({ ...r, results: (r.results as { athleteId: string }[]).filter((x) => x.athleteId === user.id) })) : rows,
        athletes: mineOnly ? all.filter((a) => a.id === user.id) : all, today: latestDate,
      };
      break;
    }
    case 'program':
    case 'settings': {
      const group = await getGroup(g);
      if (!group) { res.status(503).json({ error: 'The family data has not been imported yet. Restore the existing private database export to use Program and Settings. No training records have been created or changed.' }); return; }
      const profiles = await getEquipmentProfiles(g);
      payload = screen === 'program'
        ? { days: await (async () => { const days = await getPlannedDays(g, start, end); const held = await heldDates(g, start, end); return days.map((d) => ({ ...d, held: held.has(d.date) })); })(), profiles, group }
        : { policy: await getPolicy(g), profiles, group, published: getPublishedProfile() };
      break;
    }
  }
  res.json(GetFitnessPageResponse.parse(payload!));
});

const actions = { ...program, ...settings, setWarmUp: warmups.setWarmUp, saveWarmUpTemplate: warmups.saveWarmUpTemplate, deleteWarmUpTemplate: warmups.deleteWarmUpTemplate };
/** Changes to the plan the coach can take back right away. */
const UNDOABLE = new Set(['propose', 'approve', 'approveAll', 'unapprove', 'swap', 'setLocation', 'skip', 'insert', 'replan', 'fixDay', 'move', 'useDraft', 'followFamily', 'again', 'neverPropose']);
router.post('/fitness/actions/:action', async (req, res) => {
  if (!userOf(res) || !(await data.isCoaching(userOf(res)!))) { res.status(403).json({ error: 'Only the coach can change the program and settings.' }); return; }
  const params = FitnessActionParams.safeParse(req.params), body = FitnessActionBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Invalid coach action or form.' }); return; }
  const action = params.data.action;
  const f = new FormData();
  for (const [key, values] of Object.entries(body.data)) for (const value of Array.isArray(values) ? values : [values]) f.append(key, value);
  for (const key of ['date', 'from', 'to']) if (f.has(key) && !date(f.get(key))) { res.status(400).json({ error: 'Choose a valid date.' }); return; }
  for (const key of ['id', 'workoutId']) if (f.has(key) && !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(String(f.get(key)))) { res.status(400).json({ error: 'Invalid workout or day identifier.' }); return; }
  if (['approve', 'unapprove', 'swap', 'setLocation', 'skip', 'neverPropose', 'move', 'useDraft', 'followFamily', 'again'].includes(action) && !f.get('id')) { res.status(400).json({ error: 'Select a program day.' }); return; }
  if (action === 'setWarmUp' && (!f.get('id') || String(f.get('text') ?? '').length > warmups.MAX_WARM_UP)) { res.status(400).json({ error: 'Select a day and keep the warm-up under 4000 characters.' }); return; }
  if (action === 'saveWarmUpTemplate' && (!String(f.get('name') ?? '').trim() || !String(f.get('text') ?? '').trim())) { res.status(400).json({ error: 'Give the warm-up a name and some text.' }); return; }
  if (action === 'deleteWarmUpTemplate' && !/^[\da-f-]{36}$/i.test(String(f.get('templateId') ?? ''))) { res.status(400).json({ error: 'Select a saved warm-up.' }); return; }
  if (['move', 'again'].includes(action) && !date(f.get('date'))) { res.status(400).json({ error: 'Choose the new date.' }); return; }
  if (['setCap', 'setRepeat'].includes(action) && !f.get('workoutId')) { res.status(400).json({ error: 'Select a workout.' }); return; }
  if (action === 'setCap' && !(Number(f.get('capMin')) >= 0 && Number(f.get('capMin')) <= 120)) { res.status(400).json({ error: 'Use a time cap between 0 and 120 minutes.' }); return; }
  if (action === 'setRepeat' && (!(Number(f.get('everyDays')) >= 0 && Number(f.get('everyDays')) <= 365) || (f.get('until') && !date(f.get('until'))))) { res.status(400).json({ error: 'Use 0–365 days and a valid end date.' }); return; }
  if (['swap', 'neverPropose'].includes(action) && !f.get('workoutId')) { res.status(400).json({ error: 'Select a workout.' }); return; }
  if (action === 'setLocation' && !f.get('equipmentId')) { res.status(400).json({ error: 'Select a location.' }); return; }
  if (action === 'insert' && !date(f.get('date'))) { res.status(400).json({ error: 'Choose a valid date.' }); return; }
  if (action === 'skip' && !['drop', 'push', 'later'].includes(String(f.get('mode')))) { res.status(400).json({ error: 'Choose skip, skip and bring back, or push forward.' }); return; }
  if (action === 'skip' && f.get('from') !== null && !date(f.get('from'))) { res.status(400).json({ error: 'Choose a valid date to bring it back.' }); return; }
  if (action === 'move' && f.get('both') !== null && !['', 'first', 'second'].includes(String(f.get('both')))) { res.status(400).json({ error: 'Choose swap or keep both.' }); return; }
  // The program the action is for (X-Program header), and every program day it names must belong to it.
  let g: string;
  try { g = await data.programFor(userOf(res)!, req.get('x-program')); } catch { res.status(403).json({ error: 'You do not coach this program.' }); return; }
  f.set('group', g);
  if (f.get('id') && action !== 'deleteWarmUpTemplate') {
    const [d] = await sql`SELECT group_id FROM program_days WHERE id = ${String(f.get('id'))}`;
    if (!d || d.group_id !== g) { res.status(404).json({ error: 'That program day is not in this program.' }); return; }
  }
  if (!await getGroup(g)) { res.status(503).json({ error: 'Restore the family database export before changing the program.' }); return; }
  if (action === 'insert' && f.get('position') !== null && !['', 'first', 'last'].includes(String(f.get('position')))) { res.status(400).json({ error: 'Choose before or after.' }); return; }
  if (['propose', 'replan', 'insert', 'setLocation', 'neverPropose'].includes(action) && !(await getEquipmentProfiles(g)).length) {
    res.status(409).json({ error: 'Add a location with its equipment (Athletes) before proposing workouts.' }); return;
  }
  // A challenge program fills its weekdays from Minimal Equipment by itself; the coach only adds the Sunday park workout (decision 0047).
  if (['propose', 'replan'].includes(action) && (await getGroup(g))?.track as string === 'challenge') {
    res.status(409).json({ error: 'This program fills Monday to Friday from Minimal Equipment by itself. Use "+ Add" on a Sunday for the park workout.' }); return;
  }
  if (['propose', 'approveAll', 'replan'].includes(action) && !date(f.get('from'))) { res.status(400).json({ error: 'Choose a start date.' }); return; }
  if (['approveAll', 'replan'].includes(action) && (!date(f.get('to')) || String(f.get('from')) > String(f.get('to')))) { res.status(400).json({ error: 'Choose a valid end date.' }); return; }
  // On a following program (Minimal Equipment), every day the coach changes is held: the family's re-plans leave it alone.
  const follower = (await getGroup(g))?.track === 'minimal' && !['followFamily', 'propose', 'replan'].includes(action);
  const snap = async () => follower ? new Map((await sql`SELECT date::text AS date, string_agg(id::text || main_workout_id::text || status || seq::text, ',' ORDER BY seq) AS s FROM program_days WHERE group_id = ${g} GROUP BY date`).map((r) => [r.date as string, r.s as string])) : new Map<string, string>();
  const before = await snap();
  // Skipping a workout or never proposing it also marks the workout itself, so undo needs to know it.
  const marked = ['skip', 'neverPropose'].includes(action) ? (await sql`SELECT main_workout_id AS id FROM program_days WHERE id = ${String(f.get('id'))}`)[0]?.id as string | undefined : undefined;
  const undoFrom = UNDOABLE.has(action) ? await planner.snapshot(g, marked) : undefined;
  const done = await actions[action](f);
  if (done?.error) { res.status(409).json({ error: done.error }); return; }
  if (follower) {
    const after = await snap();
    await holdDates(g, [...new Set([...before.keys(), ...after.keys()])].filter((d) => before.get(d) !== after.get(d)));
  }
  const undo = undoFrom ? await planner.remember(g, undoFrom) : false;
  // A workout the coach added to a day: open that day on Today, where it is ready to log.
  if (action === 'insert' && f.get('workoutId')) { res.json({ ok: true, undo, redirect: `/today?d=${String(f.get('date'))}` }); return; }
  res.json({ ok: true, undo, ...(['savePolicyAction', 'resetPolicyAction', 'usePublishedProfileAction'].includes(action) ? { redirect: '/settings?saved=1' } : {}) });
});


// ---------- people ----------
function wrap(fn: (req: any, res: any) => Promise<unknown>) {
  return async (req: any, res: any, next: any) => {
    try { const out = await fn(req, res); if (out !== undefined) res.json(out); }
    catch (e) { if (e instanceof logging.InputError) res.status(e.status).json({ error: e.message }); else next(e); }
  };
}
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
/** The athlete a request is about: yourself, or someone you may log for. */
const subject = async (res: { locals: Record<string, unknown> }, requested?: string) => {
  const user = userOf(res)!;
  const id = requested || user.id;
  if (!await logging.canActFor(user, id)) throw new logging.InputError('You can only see your own results.', 403);
  return id;
};

router.get('/fitness/me', async (_req, res) => {
  const user = userOf(res)!;
  // Everyone this person may see, each with their program; and the programs they coach (for the program picker),
  // including one with nobody in it yet (the Minimal Equipment program).
  const visible = await data.visibleAthleteIds(user);
  const programs = await data.allPrograms();
  const programOf = new Map(programs.flatMap((p) => p.members.map((m) => [m.id, p.id] as const)));
  const logFor = (await accounts.listAthletes()).filter((a) => visible.has(a.id))
    .map((a) => ({ id: a.id, name: a.name, sex: a.sex, units: a.units, program: programOf.get(a.id) ?? data.GROUP_ID }));
  const coaches = await data.programsFor(user);
  res.json({ user, logFor, programs: programs.filter((p) => logFor.some((a) => a.program === p.id) || coaches.some((c) => c.id === p.id)).map((p) => ({ id: p.id, name: p.name, coached: coaches.some((c) => c.id === p.id) })),
    today: new Date().toISOString().slice(0, 10) });
});

router.get('/fitness/people', wrap(async (_req, res) => people.getPeople(userOf(res)!)));
router.post('/fitness/people/:action', wrap(async (req, res) => {
  const body = FitnessActionBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Invalid form.');
  return people.peopleAction(userOf(res)!, String(req.params.action), body.data);
}));

router.post('/fitness/account/password', async (req, res) => {
  const user = userOf(res)!;
  const p = ChangeMyPasswordBody.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Enter your current and new password.' }); return; }
  const problem = accounts.passwordProblem(p.data.newPassword);
  if (problem) { res.status(400).json({ error: problem }); return; }
  const found = await accounts.findAthleteByName(user.name);
  const current = found?.passwordHash ? await accounts.verifyPassword(p.data.currentPassword, found.passwordHash)
    : user.isCoach && !!process.env.APP_PASSWORD && same(p.data.currentPassword, process.env.APP_PASSWORD);
  if (!current) { res.status(401).json({ error: "Your current password didn't match." }); return; }
  await accounts.setPassword(user.id, p.data.newPassword, tokenOf(req));
  res.json({ ok: true });
});

router.get('/fitness/athletes', async (_req, res) => {
  if (!userOf(res)!.isCoach) { res.status(403).json({ error: 'Coach only.' }); return; }
  res.json({ athletes: (await accounts.listAthletes()).map(({ id, name, sex, isCoach, hasPassword, loadProfile }) => ({ id, name, sex, isCoach, hasPassword, loadProfile })) });
});

router.post('/fitness/athletes/:athleteId/profile', async (req, res) => {
  if (!userOf(res)!.isCoach) { res.status(403).json({ error: 'Only the coach can change load settings.' }); return; }
  const params = SetLoadProfileParams.safeParse(req.params), body = SetLoadProfileBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Enter percentages.' }); return; }
  if (!(await accounts.getAthlete(params.data.athleteId))) { res.status(404).json({ error: 'Unknown family member.' }); return; }
  const profile: Record<string, number> = {};
  for (const [k, v] of Object.entries(body.data)) {
    if (v === undefined || v === null) continue;
    if (!Number.isFinite(v) || v < 10 || v > 150) { res.status(400).json({ error: 'Use percentages between 10 and 150.' }); return; }
    profile[k] = Math.round(v) / 100;
  }
  await accounts.setLoadProfile(params.data.athleteId, profile);
  res.json({ ok: true });
});

router.post('/fitness/athletes/:athleteId/password', async (req, res) => {
  const user = userOf(res)!;
  if (!user.isCoach) { res.status(403).json({ error: 'Only the coach can set passwords.' }); return; }
  const params = SetAthletePasswordParams.safeParse(req.params), body = SetAthletePasswordBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Enter a new password.' }); return; }
  const problem = accounts.passwordProblem(body.data.newPassword);
  if (problem) { res.status(400).json({ error: problem }); return; }
  if (!(await accounts.getAthlete(params.data.athleteId))) { res.status(404).json({ error: 'Unknown family member.' }); return; }
  await accounts.setPassword(params.data.athleteId, body.data.newPassword, params.data.athleteId === user.id ? tokenOf(req) : undefined);
  res.json({ ok: true });
});

// ---------- logging and history ----------

router.get('/fitness/today', wrap(async (req, res) => {
  const p = GetTodayQueryParams.safeParse(req.query);
  if (!p.success || !date(p.data.date)) throw new logging.InputError('Choose a valid date.');
  const who = await subject(res, p.data.athleteId), user = userOf(res)!;
  const t = await logging.getToday(p.data.date, who);
  // The old web page for members: no further ahead than in the app (decision 0054). Coaches see everything.
  const limit = await data.isCoaching(user) ? null : await ahead.visibleThrough(await data.programOfAthlete(who), ahead.personToday(undefined));
  return limit && p.data.date > limit ? { ...t, planned: [] } : t;
}));

router.get('/fitness/coaching-note', wrap(async (req, res) => {
  const p = GetCoachingNoteQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.dayId)) throw new logging.InputError('Select a program day.');
  return logging.getCoachingNote(p.data.dayId, await subject(res, p.data.athleteId));
}));

router.post('/fitness/plan-note', wrap(async (req, res) => {
  const user = userOf(res)!;
  const p = SetPlanNoteBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.dayId) || p.data.text.length > 4000) throw new logging.InputError('Select a day and keep the plan under 4000 characters.');
  if (!(await data.coachesAthlete(user, p.data.athleteId))) throw new logging.InputError('Only the coach can edit the plan.', 403);
  return logging.setPlanNote(p.data.dayId, p.data.athleteId, p.data.text);
}));

router.get('/fitness/warm-up-templates', wrap(async (_req, res) => {
  if (!userOf(res) || !(await data.isCoaching(userOf(res)!))) throw new logging.InputError('Only the coach can see saved warm-ups.', 403);
  return { templates: await warmups.listWarmUpTemplates() };
}));

router.get('/fitness/knowledge', wrap(async (_req, res) => {
  if (!userOf(res)?.isCoach) throw new logging.InputError("Only the coach can see Chalkboard's knowledge.", 403);
  return knowledge.getKnowledge();
}));

router.get('/fitness/picture', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  return picture.getAthletePicture(user, String(req.query.athleteId ?? ''));
}));
router.get('/fitness/measurements', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  return picture.getMeasurements(user, String(req.query.athleteId ?? ''));
}));
router.post('/fitness/measurements', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  const body = SaveMeasurementsBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Check the measurements form.');
  return picture.saveMeasurements(user, body.data);
}));

router.post('/fitness/measurements/import', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  const body = ImportWeightsBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Choose a BTWB export file.');
  return picture.importWeights(user, body.data);
}));

router.post('/fitness/checkin', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  const body = SaveCheckInBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Choose 1 to 5.');
  return picture.saveCheckIn(user, body.data);
}));
router.post('/fitness/conditioning-prior', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  const body = SetConditioningPriorBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Use a number from 0 to 1.');
  return picture.setConditioningPrior(user, body.data);
}));

router.post('/fitness/weaknesses', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user) throw new logging.InputError('Sign in first.', 401);
  const body = SetWeaknessesBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Choose movements from the list.');
  return picture.setWeaknesses(user, body.data);
}));

router.get('/fitness/knowledge/movements', wrap(async (_req, res) => {
  if (!userOf(res)?.isCoach) throw new logging.InputError('Coach only.', 403);
  return knowledge.getMovements();
}));
router.get('/fitness/knowledge/movement', wrap(async (req, res) => {
  if (!userOf(res)?.isCoach) throw new logging.InputError('Coach only.', 403);
  return knowledge.getMovement(String(req.query.key ?? ''));
}));

router.post('/fitness/knowledge/ask', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user?.isCoach) throw new logging.InputError('Only the coach can ask Chalkboard (for now).', 403);
  const body = AskKnowledgeBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Write a question.');
  const g = await data.programFor(user, req.get('x-program')).catch(() => data.GROUP_ID);
  const today = body.data.today && /^\d{4}-\d\d-\d\d$/.test(body.data.today) ? body.data.today : undefined;
  return knowledgeAsk.ask(body.data.question, user.id, g, today);
}));

router.post('/fitness/knowledge/teach', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user?.isCoach) throw new logging.InputError('Only the coach can teach Chalkboard.', 403);
  const body = TeachKnowledgeBody.safeParse(req.body);
  if (!body.success || (body.data.teachingId && !UUID.test(body.data.teachingId))) throw new logging.InputError('Explain what to teach.');
  return teaching.teach({ text: body.data.text ?? '', teachingId: body.data.teachingId, correction: body.data.correction }, user.id);
}));
router.post('/fitness/knowledge/teach/decide', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user?.isCoach) throw new logging.InputError('Only the coach can decide.', 403);
  const body = DecideTeachingBody.safeParse(req.body);
  if (!body.success || !UUID.test(body.data.teachingId)) throw new logging.InputError('Choose a teaching and an action.');
  const { teachingId: id, action } = body.data;
  return action === 'discard' ? teaching.discardTeaching(id) : action === 'undo' ? teaching.undoTeaching(id, user.id) : teaching.confirmTeaching(id, action === 'override' ? 'override' : 'agree', user.id);
}));

router.post('/fitness/knowledge/card', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user?.isCoach) throw new logging.InputError('Only the coach can change the knowledge.', 403);
  const body = SetKnowledgeCardBody.safeParse(req.body);
  if (!body.success) throw new logging.InputError('Choose a card and a valid status.');
  return knowledge.setKnowledgeCard(body.data, user.id);
}));

router.get('/fitness/library', wrap(async (req, res) => {
  if (!userOf(res)?.isCoach) throw new logging.InputError('Only the coach can see the workout library report.', 403);
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const [counts, flagged, [n]] = await Promise.all([libraryCounts(), flaggedWorkouts(100, offset), sql`SELECT count(*)::int AS c FROM workouts WHERE source = 'published'`]);
  return { ...counts, published: n!.c, bundled: readLibrary(libraryGz).entries.length, builtAt: readLibrary(libraryGz).builtAt, flagged, offset };
}));

router.post('/fitness/library/import', wrap(async (_req, res) => {
  if (!userOf(res)?.isCoach) throw new logging.InputError('Only the coach can import the workout library.', 403);
  return importLibrary(libraryGz);
}));

router.get('/fitness/history', wrap(async (req, res) => {
  const p = GetHistoryQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Invalid history filter.');
  return logging.getHistory(await subject(res, p.data.athleteId), { q: p.data.q?.slice(0, 80), offset: p.data.offset, limit: p.data.limit });
}));

router.get('/fitness/workout', wrap(async (req, res) => {
  const p = GetWorkoutDetailQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.workoutId)) throw new logging.InputError('Invalid workout.');
  return logging.getWorkoutDetail(p.data.workoutId, await subject(res, p.data.athleteId));
}));

router.get('/fitness/drafts', wrap(async (req, res) => {
  const user = userOf(res);
  if (!user || !(await data.isCoaching(user))) throw new logging.InputError('Coach only.', 403);
  const dayId = String(req.query.dayId ?? '');
  if (!UUID.test(dayId)) throw new logging.InputError('Invalid program day.');
  const g = await data.programFor(user, req.get('x-program')).catch(() => { throw new logging.InputError('You do not coach this program.', 403); });
  return designer.getDrafts(g, dayId);
}));

router.get('/fitness/workout-search', wrap(async (req) => {
  const p = SearchWorkoutsQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Type a workout name.');
  return logging.searchWorkouts(p.data.q.slice(0, 80), { kind: p.data.kind || undefined, domain: p.data.domain || undefined, modality: p.data.modality || undefined, done: p.data.done || undefined,
    benchmark: p.data.benchmark || undefined, movement: p.data.movement || undefined, sort: p.data.sort || undefined, offset: p.data.offset ?? 0 });
}));

router.post('/fitness/workouts', wrap(async (req, res) => {
  if (!userOf(res) || !(await data.isCoaching(userOf(res)!))) throw new logging.InputError('Only the coach can add workouts to the library.', 403);
  const p = CreateWorkoutBody.safeParse(req.body);
  if (!p.success || !p.data.text.trim()) throw new logging.InputError('Write the workout.');
  return logging.createWorkout(p.data.text.slice(0, 4000), p.data.name?.slice(0, 120));
}));

router.post('/fitness/results', wrap(async (req, res) => {
  const p = LogResultBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the result form.');
  const d = p.data;
  if (!date(d.date)) throw new logging.InputError('Choose a valid date.');
  if (d.date > new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)) throw new logging.InputError("You can't log a result in the future.");
  if (!UUID.test(d.workoutId) || (d.dayId && !UUID.test(d.dayId)) || (d.resultId && !UUID.test(d.resultId))) throw new logging.InputError('Invalid workout.');
  return logging.logResult(userOf(res)!, { ...d, scaling: d.scaling?.slice(0, 500), notes: d.notes?.slice(0, 1500) } as logging.LogInput);
}));

router.post('/fitness/versions', wrap(async (req, res) => {
  const p = SetAthleteVersionBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.dayId)) throw new logging.InputError('Choose a program day and a person.');
  return logging.setAthleteVersion(userOf(res)!, p.data);
}));

router.delete('/fitness/results/:resultId', wrap(async (req, res) => {
  const p = DeleteResultParams.safeParse(req.params);
  if (!p.success || !UUID.test(p.data.resultId)) throw new logging.InputError('Invalid result.');
  return logging.deleteResult(userOf(res)!, p.data.resultId);
}));

// ---------- phone app (typed shapes, see app-view.ts) ----------

router.get('/fitness/app/me', wrap(async (req, res) => { const me = await app.me(userOf(res)!); return GetAppMeResponse.parse({ ...me, membership: i18n.membershipIn(me.membership, langOf(req, res)) }); }));
router.get('/fitness/app/intake', wrap(async (req, res) => {
  const p = GetAppIntakeQueryParams.safeParse(req.query);
  const user = userOf(res)!;
  const id = (p.success && p.data.athleteId) || user.id;
  if (id !== user.id && !(user.isCoach || (await data.coachesAthlete(user, id)))) throw new logging.InputError('You can only see your own answers.', 403);
  return GetAppIntakeResponse.parse({ questions: await intake.questions(), answers: await intake.answersOf(id),
    fixed: Object.entries(intake.FIXED).flatMap(([k, ids]) => ids.map((x) => `${k}.${x}`)) });
}));
router.post('/fitness/app/intake', wrap(async (req, res) => {
  const p = SaveAppIntakeBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check your answers.');
  const user = userOf(res)!;
  return SaveAppIntakeResponse.parse(await intake.saveAnswers(user, p.data, (id) => data.coachesAthlete(user, id)));
}));
router.post('/fitness/coach-intake-questions', wrap(async (req, res) => {
  const p = SaveIntakeQuestionsBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the questions.');
  return SaveIntakeQuestionsResponse.parse(await intake.saveQuestions(userOf(res)!, p.data as intake.Questions));
}));
router.get('/fitness/coach-notes', wrap(async (req, res) => {
  const p = GetCoachNotesQueryParams.safeParse(req.query);
  if (!p.success || !/^\d{4}-\d\d-\d\d$/.test(p.data.week)) throw new logging.InputError('Choose a week.');
  if (!(await data.isCoaching(userOf(res)!))) throw new logging.InputError('For coaches only.', 403);
  return GetCoachNotesResponse.parse(await notes.weekNotes(p.data.week));
}));
router.post('/fitness/coach-notes', wrap(async (req, res) => {
  const p = SaveCoachNoteBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Write the note first.');
  const user = userOf(res)!;
  return SaveCoachNoteResponse.parse(await notes.saveNote(user, p.data, await data.isCoaching(user)));
}));
router.get('/fitness/app/invite', wrap(async (req, res) => GetAppInviteResponse.parse(await signin.myInvite(userOf(res)!, publicBase(req), req.query.pod !== '0'))));
router.get('/fitness/coach-invites', wrap(async (req, res) => {
  if (!(await data.isCoaching(userOf(res)!))) throw new logging.InputError('For coaches only.', 403);
  return GetCoachInvitesResponse.parse(await signin.coachInvites(publicBase(req)));
}));
router.post('/fitness/coach-invites', wrap(async (req, res) => {
  const p = CoachInviteActionBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the invite form.');
  const user = userOf(res)!;
  if (!(await data.isCoaching(user))) throw new logging.InputError('For coaches only.', 403);
  return CoachInviteActionResponse.parse(await signin.coachInviteAction(user, p.data, publicBase(req)));
}));
router.post('/fitness/coach-member-email', wrap(async (req, res) => {
  const p = SetMemberEmailBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the email address.');
  const user = userOf(res)!;
  if (!(user.isCoach || (await data.coachesAthlete(user, p.data.athleteId)))) throw new logging.InputError('You can only change people you coach.', 403);
  return SetMemberEmailResponse.parse(await signin.setEmail(p.data.athleteId, p.data.email ?? null));
}));
router.post('/fitness/coach-member-zip', wrap(async (req, res) => {
  const p = SetMemberZipBody.safeParse(req.body);
  if (!p.success || (p.data.zip ?? '').length > 20) throw new logging.InputError('Check the ZIP code.');
  const user = userOf(res)!;
  if (!(user.isCoach || (await data.coachesAthlete(user, p.data.athleteId)))) throw new logging.InputError('You can only change people you coach.', 403);
  return SetMemberZipResponse.parse(await nearbyPods.setZip(p.data.athleteId, p.data.zip));
}));
router.post('/fitness/coach-member-park', wrap(async (req, res) => {
  const p = SetMemberParkBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose yes or no.');
  const user = userOf(res)!;
  if (!(user.isCoach || (await data.coachesAthlete(user, p.data.athleteId)))) throw new logging.InputError('You can only change people you coach.', 403);
  return SetMemberParkResponse.parse(await challenges.setPark(p.data.athleteId, p.data.on));
}));
router.post('/fitness/app/park', wrap(async (req, res) => {
  const p = SetAppParkBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose yes or no.');
  return SetAppParkResponse.parse(await challenges.setPark(userOf(res)!.id, p.data.on));
}));
router.get('/fitness/app/membership', wrap(async (req, res) => GetAppMembershipResponse.parse(i18n.membershipIn(await billing.membershipOf(userOf(res)!.id), langOf(req, res)))));
router.post('/fitness/app/membership/checkout', wrap(async (req, res) => AppMembershipCheckoutResponse.parse(await billing.checkout(userOf(res)!, publicBase(req)))));
router.post('/fitness/app/membership/portal', wrap(async (req, res) => AppMembershipPortalResponse.parse(await billing.portal(userOf(res)!, publicBase(req)))));
router.post('/fitness/coach-membership', wrap(async (req, res) => {
  const p = SetMemberCompBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the form.');
  const user = userOf(res)!;
  if (!(user.isCoach || (await data.coachesAthlete(user, p.data.athleteId)))) throw new logging.InputError('You can only change people you coach.', 403);
  return SetMemberCompResponse.parse(await billing.setComp(p.data.athleteId, p.data.comped, p.data.note ?? null));
}));
const priceView = async () => { const plan = await billing.currentPlan(); return { plan, label: billing.PLANS[plan].label, billingEnabled: billing.billingEnabled(), required: process.env.BILLING_REQUIRED === '1' }; };
router.get('/fitness/coach-price', wrap(async (_req, res) => {
  if (!(await data.isCoaching(userOf(res)!))) throw new logging.InputError('For coaches only.', 403);
  return GetCoachPriceResponse.parse(await priceView());
}));
router.post('/fitness/coach-price', wrap(async (req, res) => {
  const p = SetCoachPriceBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose a price.');
  await billing.setPlan(userOf(res)!, p.data.plan);
  return SetCoachPriceResponse.parse(await priceView());
}));
const isDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
// The app's language (decision 0038).
router.post('/fitness/app/language', wrap(async (req, res) => {
  const p = SetAppLanguageBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose English or Russian.');
  return SetAppLanguageResponse.parse(await app.setLanguage(userOf(res)!, p.data.language));
}));
// The person's own first and last name (decision 0072).
router.post('/fitness/app/name', wrap(async (req, res) => {
  const p = SetAppNameBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Enter your first and last name.');
  return SetAppNameResponse.parse(await accounts.setName(userOf(res)!.id, p.data.firstName, p.data.lastName));
}));
// Nearby pods by ZIP (decision 0037).
router.get('/fitness/app/nearby-pods', wrap(async (_req, res) => {
  const user = userOf(res)!;
  return GetAppNearbyPodsResponse.parse(i18n.distancesIn(await nearbyPods.view(user, await pods.podOf(user.id)), langOf(_req, res)));
}));
router.post('/fitness/app/nearby-pods', wrap(async (req, res) => {
  const p = AppNearbyPodsActionBody.safeParse(req.body);
  if (!p.success || (p.data.podId && !UUID.test(p.data.podId)) || (p.data.zip ?? '').length > 20) throw new logging.InputError('Check the ZIP code.');
  const user = userOf(res)!;
  return AppNearbyPodsActionResponse.parse(i18n.distancesIn(await nearbyPods.act(user, p.data, await pods.podOf(user.id)), langOf(req, res)));
}));
// How much of the warm-up, stimulus and plan Today shows (decision 0045).
router.get('/fitness/app/details', wrap(async (_req, res) => GetAppDetailsResponse.parse(await details.detailView(userOf(res)!.id))));
router.post('/fitness/app/details', wrap(async (req, res) => {
  const p = SetAppDetailsBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose Full, Simple or Off.');
  return SetAppDetailsResponse.parse(await details.setPrefs(userOf(res)!.id, 'member', p.data.levels ?? null));
}));
router.get('/fitness/coach-details', wrap(async (_req, res) => {
  await coachOnly(res);
  return GetCoachDetailsResponse.parse(await details.programList());
}));
router.post('/fitness/coach-details', wrap(async (req, res) => {
  const p = SetCoachDetailsBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the program setting.');
  await coachOnly(res);
  if (p.data.daysAhead !== undefined) await ahead.setDaysAhead(p.data.programId, p.data.daysAhead);
  return SetCoachDetailsResponse.parse(p.data.levels ? await details.setProgramDefaults(p.data.programId, p.data.levels) : await details.programList());
}));
router.get('/fitness/coach-member-details', wrap(async (req, res) => {
  const p = GetCoachMemberDetailsQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Choose a person.');
  const user = userOf(res)!;
  if (!(user.isCoach || (await data.coachesAthlete(user, p.data.athleteId)))) throw new logging.InputError('You can only see people you coach.', 403);
  return GetCoachMemberDetailsResponse.parse(await details.detailView(p.data.athleteId));
}));
router.post('/fitness/coach-member-details', wrap(async (req, res) => {
  const p = SetCoachMemberDetailsBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose Full, Simple or Off.');
  const user = userOf(res)!;
  if (!(user.isCoach || (await data.coachesAthlete(user, p.data.athleteId)))) throw new logging.InputError('You can only change people you coach.', 403);
  return SetCoachMemberDetailsResponse.parse(await details.setPrefs(p.data.athleteId, 'coach', p.data.levels ?? null));
}));
router.get('/fitness/app/pause', wrap(async (req, res) => {
  const p = GetAppPauseQueryParams.safeParse(req.query);
  if (!p.success || !isDay(p.data.date)) throw new logging.InputError('Choose a date.');
  return GetAppPauseResponse.parse(await pause.status(userOf(res)!.id, p.data.date));
}));
router.post('/fitness/app/pause', wrap(async (req, res) => {
  const p = SetAppPauseBody.safeParse(req.body);
  if (!p.success || !isDay(p.data.date)) throw new logging.InputError('Choose how long.');
  return SetAppPauseResponse.parse(await pause.setPause(userOf(res)!, p.data, p.data.date));
}));
router.post('/fitness/app/delete-account', wrap(async (req, res) => {
  const p = DeleteAppAccountBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Type DELETE to confirm.');
  return DeleteAppAccountResponse.parse(await deleteMyAccount(userOf(res)!, p.data.confirm));
}));
router.post('/fitness/app/photo', wrap(async (req, res) => {
  const p = AppPhotoBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('That photo could not be read. Try another one (JPEG, up to 3 MB).');
  return AppPhotoResponse.parse(await app.setPhoto(userOf(res)!, p.data.photo ?? null));
}));

router.get('/fitness/app/today', wrap(async (req, res) => {
  const p = GetAppTodayQueryParams.safeParse(req.query);
  if (!p.success || !date(p.data.date)) throw new logging.InputError('Choose a valid date.');
  const who = await subject(res, p.data.athleteId);
  const t = await app.today(p.data.date, who, langOf(req, res), p.data.today);
  // Workouts switched off by their coach (decision 0055): an older copy of the app shows none either.
  const shown = (await companion.featuresOf(who)).workouts ? t : { ...t, workouts: [], week: t.week.map((d) => ({ ...d, planned: 0 })) };
  return GetAppTodayResponse.parse(i18n.todayIn(shown, langOf(req, res)));
}));

router.get('/fitness/app/history', wrap(async (req, res) => {
  const p = GetAppHistoryQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Invalid history filter.');
  return GetAppHistoryResponse.parse(i18n.historyIn(await app.history(await subject(res, p.data.athleteId), { q: p.data.q?.slice(0, 80), offset: p.data.offset, limit: p.data.limit }), langOf(req, res)));
}));

router.get('/fitness/app/progress', wrap(async (req, res) => {
  const p = GetAppProgressQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Invalid request.');
  if (p.data.date && !date(p.data.date)) throw new logging.InputError('Choose a valid date.');
  return GetAppProgressResponse.parse(i18n.progressIn(await app.progress(await subject(res, p.data.athleteId), p.data.date), langOf(req, res)));
}));

router.get('/fitness/app/pod', wrap(async (req, res) => {
  const p = GetAppPodQueryParams.safeParse(req.query);
  const today = p.success && p.data.date && date(p.data.date) ? p.data.date : new Date().toISOString().slice(0, 10);
  return GetAppPodResponse.parse(await pods.view(userOf(res)!, today));
}));
router.get('/fitness/app/pod/unread', wrap(async (_req, res) => {
  const u = userOf(res)!;
  const [pod, coach] = await Promise.all([pods.unread(u), askCoach.unreadAnswers(u.id)]);
  return GetAppPodUnreadResponse.parse({ ...pod, coach });
}));
router.post('/fitness/app/pod/notify', wrap(async (req, res) => {
  const p = SetAppPodNotifyBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the pod settings.');
  return SetAppPodNotifyResponse.parse(await pods.setSettings(userOf(res)!, p.data));
}));
router.post('/fitness/app/pod/pin', wrap(async (req, res) => {
  const p = AppPodPinBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.postId)) throw new logging.InputError('Post not found.');
  return AppPodPinResponse.parse(await pods.pin(userOf(res)!, p.data.postId, p.data.pinned));
}));
router.post('/fitness/app/pod/posts', wrap(async (req, res) => {
  const p = AppPodPostBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Write something first (up to 1,000 characters; photos up to 3 MB).');
  return AppPodPostResponse.parse(await pods.post(userOf(res)!, p.data.body, undefined, p.data.photo));
}));
router.post('/fitness/app/pod/cheer', wrap(async (req, res) => {
  const p = AppPodCheerBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.postId)) throw new logging.InputError('Post not found.');
  return AppPodCheerResponse.parse(await pods.cheer(userOf(res)!, p.data.postId));
}));
router.post('/fitness/app/pod/comments', wrap(async (req, res) => {
  const p = AppPodCommentBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.postId)) throw new logging.InputError('Write something first (up to 1,000 characters).');
  return AppPodCommentResponse.parse(await pods.comment(userOf(res)!, p.data.postId, p.data.body));
}));
router.post('/fitness/app/pod/delete', wrap(async (req, res) => {
  const p = AppPodDeleteBody.safeParse(req.body);
  if (!p.success || (p.data.postId && !UUID.test(p.data.postId)) || (p.data.commentId && !UUID.test(p.data.commentId))) throw new logging.InputError('Nothing to delete.');
  return AppPodDeleteResponse.parse(await pods.remove(userOf(res)!, p.data));
}));

router.get('/fitness/app/coach', wrap(async (_req, res) => GetAppCoachResponse.parse(await askCoach.mine(userOf(res)!))));
router.post('/fitness/app/coach', wrap(async (req, res) => {
  const p = AppAskCoachBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Write your question first (up to 2,000 characters).');
  return AppAskCoachResponse.parse(await askCoach.ask(userOf(res)!, p.data.body));
}));
router.get('/fitness/coach-overview', wrap(async (req, res) => {
  const p = GetCoachOverviewQueryParams.safeParse(req.query);
  if (!p.success || !/^\d{4}-\d\d-\d\d$/.test(p.data.date)) throw new logging.InputError('Choose a date.');
  const user = userOf(res)!;
  if (!(await data.isCoaching(user))) throw new logging.InputError('For coaches only.', 403);
  return GetCoachOverviewResponse.parse(await overview(user, p.data.date));
}));
// Console: who gets into the app (decision 0075).
router.get('/fitness/coach-app-use', wrap(async (_req, res) => {
  if (!userOf(res)!.isCoach) throw new logging.InputError('For head coaches only.', 403);
  return GetCoachAppUseResponse.parse(await appUse());
}));
// Console: emails (decision 0081).
const emailCoach = (res: any) => { const user = userOf(res)!; if (!user.isCoach) throw new logging.InputError('For head coaches only.', 403); return user; };
router.get('/fitness/coach-emails', wrap(async (_req, res) => { emailCoach(res); return GetCoachEmailsResponse.parse(await emails.list()); }));
router.get('/fitness/coach-emails/one', wrap(async (req, res) => {
  emailCoach(res);
  const p = GetCoachEmailQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.id)) throw new logging.InputError('Choose an email.');
  return GetCoachEmailResponse.parse(await emails.detail(p.data.id));
}));
router.post('/fitness/coach-emails/save', wrap(async (req, res) => {
  const user = emailCoach(res), p = SaveCoachEmailBody.safeParse(req.body);
  if (!p.success || (p.data.id && !UUID.test(p.data.id)) || [p.data.challengeId, p.data.peopleListId].some((x) => x && !UUID.test(x))) throw new logging.InputError('Check the email.');
  return SaveCoachEmailResponse.parse(await emails.save(user, p.data));
}));
router.post('/fitness/coach-emails/action', wrap(async (req, res) => {
  const user = emailCoach(res), p = CoachEmailActionBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.id)) throw new logging.InputError('Choose an email.');
  const { id, action, sendAt, people, lang, athleteId } = p.data;
  if (action === 'test') return CoachEmailActionResponse.parse({ message: `Sent to ${await emails.test(user, id, lang ?? 'en')}.`, detail: null });
  if (action === 'delete') { await emails.remove(id); return CoachEmailActionResponse.parse({ message: 'Deleted.', detail: null }); }
  if (action === 'stop') return CoachEmailActionResponse.parse({ message: `${await emails.stop(athleteId ?? '')} won't get these emails again.`, detail: await emails.detail(id) });
  if (action === 'unschedule') return CoachEmailActionResponse.parse({ message: 'Off the schedule. Nothing goes out.', detail: await emails.unschedule(id) });
  if (!sendAt || people === undefined) throw new logging.InputError('Choose a day and time.');
  return CoachEmailActionResponse.parse({ message: 'Scheduled.', detail: await emails.schedule(id, sendAt, people) });
}));
// Console: everyone we know (decision 0082).
router.get('/fitness/coach-people', wrap(async (req, res) => {
  emailCoach(res);
  const p = GetCoachPeopleQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Check the search.');
  return GetCoachPeopleResponse.parse(await known.people(p.data));
}));
router.get('/fitness/coach-people/one', wrap(async (req, res) => {
  emailCoach(res);
  const p = GetCoachPersonQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Choose a person.');
  return GetCoachPersonResponse.parse(await known.person(p.data.key));
}));
router.post('/fitness/coach-people/save', wrap(async (req, res) => {
  emailCoach(res);
  const p = SaveCoachPersonBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the form.');
  return SaveCoachPersonResponse.parse(await known.savePerson(p.data));
}));
router.post('/fitness/coach-people/action', wrap(async (req, res) => {
  const user = emailCoach(res), p = CoachPersonActionBody.safeParse(req.body);
  const d = p.success ? p.data : undefined;
  if (!d || (d.action === 'undoList' ? !UUID.test(d.id ?? '') : !d.key) || (d.action === 'removeNote' && !UUID.test(d.id ?? ''))) throw new logging.InputError('Choose a person.');
  const done = (message: string, detail: Awaited<ReturnType<typeof known.person>> | null = null) => CoachPersonActionResponse.parse({ message, detail });
  if (d.action === 'undoList') return done(await known.undoList(d.id!));
  if (d.action === 'remove') { await known.removePerson(d.key!); return done('Removed.'); }
  if (d.action === 'stop') return done('They won\'t get these emails again.', await known.stopEmails(d.key!));
  if (d.action === 'removeNote') return done('Note removed.', await known.removeNote(d.key!, d.id!));
  return done('Note saved.', await known.addNote(user, d.key!, d.note ?? ''));
}));
router.post('/fitness/coach-people/import', wrap(async (req, res) => {
  const user = emailCoach(res), p = ImportCoachPeopleBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('This list can\'t be read. A list can have 20,000 people at most.');
  return ImportCoachPeopleResponse.parse(await known.importPeople(user, p.data));
}));
router.get('/fitness/coach-follow-up', wrap(async (_req, res) => { emailCoach(res); return GetCoachFollowUpResponse.parse(await followUp.followUp()); }));
router.post('/fitness/coach-follow-up/action', wrap(async (req, res) => {
  const user = emailCoach(res), p = CoachFollowUpActionBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the form.');
  return CoachFollowUpActionResponse.parse(await followUp.followUpAction(user, p.data));
}));
router.get('/fitness/coach-results', wrap(async (req, res) => {
  emailCoach(res);
  const p = GetCoachGrowthQueryParams.safeParse(req.query);
  if (!p.success || (p.data.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(p.data.month))) throw new logging.InputError('Choose a month.');
  return GetCoachGrowthResponse.parse(await followUp.growth(p.data.month));
}));
// Console: pods (decision 0027).
const coachOnly = async (res: any) => { const user = userOf(res)!; if (!(await data.isCoaching(user))) throw new logging.InputError('For coaches only.', 403); return user; };
router.get('/fitness/coach-pods', wrap(async (req, res) => {
  const p = GetCoachPodsQueryParams.safeParse(req.query);
  if (!p.success || !/^\d{4}-\d\d-\d\d$/.test(p.data.date)) throw new logging.InputError('Choose a date.');
  const user = await coachOnly(res);
  return GetCoachPodsResponse.parse(await pods.coachPods(user, p.data.date, await data.visibleAthleteIds(user)));
}));
router.get('/fitness/coach-pods/posts', wrap(async (req, res) => {
  const p = GetCoachPodPostsQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.podId)) throw new logging.InputError('Pod not found.');
  return GetCoachPodPostsResponse.parse(await pods.coachPodPosts(await coachOnly(res), p.data.podId));
}));
router.post('/fitness/coach-pods/action', wrap(async (req, res) => {
  const p = CoachPodActionBody.safeParse(req.body);
  const d = p.success ? p.data : undefined;
  if (!d || [d.podId, d.postId, d.commentId].some((x) => x && !UUID.test(x)) || (d.body ?? '').length > 1000 || (d.zip ?? '').length > 20) throw new logging.InputError('Check the pod form.');
  const user = await coachOnly(res);
  return CoachPodActionResponse.parse(await pods.coachPodAction(user, d, (id) => data.coachesAthlete(user, id)));
}));
// Olga's demo clips (decision 0028): anyone coaching sees them; only the head coach changes them (they show for everyone).
router.get('/fitness/coach-demos', wrap(async (req, res) => {
  const p = GetCoachDemosQueryParams.safeParse(req.query);
  if (!p.success || !/^\d{4}-\d\d-\d\d$/.test(p.data.date)) throw new logging.InputError('Choose a date.');
  await coachOnly(res);
  return GetCoachDemosResponse.parse(await demos.coachDemos(p.data.date));
}));
const headCoach = (res: any) => { if (!userOf(res)!.isCoach) throw new logging.InputError('Only the head coach can change demo clips.', 403); };
router.post('/fitness/coach-demos/upload-link', wrap(async (req, res) => {
  const p = CoachDemoUploadLinkBody.safeParse(req.body);
  if (!p.success || !/^video\//.test(p.data.contentType)) throw new logging.InputError('Choose a video file.');
  headCoach(res);
  return CoachDemoUploadLinkResponse.parse(await demos.uploadLink(p.data.contentType));
}));
router.post('/fitness/coach-demos/action', wrap(async (req, res) => {
  const p = CoachDemoActionBody.safeParse(req.body);
  const d = p.success ? p.data : undefined;
  if (!d || (d.title ?? '').length > 80 || (d.key ?? '').length > 200 || (d.keys ?? []).length > 40 || (d.keys ?? []).some((k) => k.length > 200) || ((d.action === 'add' || d.action === 'replace') && !d.uploadId) || (d.action !== 'add' && !d.slug)) throw new logging.InputError('Check the clip form.');
  headCoach(res);
  return CoachDemoActionResponse.parse(await demos.coachDemoAction(d as demos.DemoAction));
}));
// Movements (decision 0050): the catalog for the web app's own reading; the console's list for coaches; changes by the head coach.
router.get('/fitness/movement-catalog', wrap(async () => movementAdmin.catalog()));
router.get('/fitness/coach-movements', wrap(async (req, res) => {
  const p = GetCoachMovementsQueryParams.safeParse(req.query);
  if (!p.success || !/^\d{4}-\d\d-\d\d$/.test(p.data.date)) throw new logging.InputError('Choose a date.');
  await coachOnly(res);
  return GetCoachMovementsResponse.parse(await movementAdmin.coachMovements(p.data.date));
}));
const movementCoach = (res: any) => { if (!userOf(res)!.isCoach) throw new logging.InputError('Only the head coach can change movements.', 403); return userOf(res)!.id; };
router.post('/fitness/coach-movements/save', wrap(async (req, res) => {
  const p = CoachMovementSaveBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the movement form.');
  return CoachMovementSaveResponse.parse(await movementAdmin.save(p.data, movementCoach(res)));
}));
router.post('/fitness/coach-movements/delete', wrap(async (req, res) => {
  const p = CoachMovementDeleteBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Movement not found.');
  return CoachMovementDeleteResponse.parse(await movementAdmin.remove(p.data.id, movementCoach(res)));
}));
// The Program screen (decision 0053). Each request is about the program of the X-Program header.
const plannerFor = async (req: any, res: any) => {
  const user = await coachOnly(res);
  return data.programFor(user, req.get('x-program')).catch(() => { throw new logging.InputError('You do not coach this program.', 403); });
};
router.get('/fitness/planner/board', wrap(async (req, res) => planner.board(await plannerFor(req, res))));
router.get('/fitness/planner/options', wrap(async (req, res) => {
  const p = GetPlannerOptionsQueryParams.safeParse(req.query);
  if (!p.success || !date(p.data.date) || (p.data.dayId && !UUID.test(p.data.dayId))) throw new logging.InputError('Choose a day.');
  return planner.options(await plannerFor(req, res), { ...p.data, q: p.data.q?.slice(0, 80), offset: Math.max(0, p.data.offset ?? 0) });
}));
/** The dates of a plan: whole days, from the coach's today on. */
const planDates = (d: { from: string; to: string; today: string } | undefined) => {
  if (!d || !date(d.from) || !date(d.to) || !date(d.today) || Date.parse(d.to) - Date.parse(d.from) > 70 * 86400000) throw new logging.InputError('Choose up to 10 weeks.');
  const from = d.from < d.today ? d.today : d.from;
  if (from > d.to) throw new logging.InputError('These weeks are in the past.');
  return { from, to: d.to };
};
router.post('/fitness/planner/preview', wrap(async (req, res) => {
  const p = PreviewPlanBody.safeParse(req.body), r = planDates(p.data);
  return planner.preview(await plannerFor(req, res), r.from, r.to, p.data);
}));
router.post('/fitness/planner/use', wrap(async (req, res) => {
  const p = UsePreviewedPlanBody.safeParse(req.body), r = planDates(p.data), g = await plannerFor(req, res), before = await planner.snapshot(g);
  const out = await planner.usePlan(g, r.from, r.to, p.data);
  return { ...out, undo: await planner.remember(g, before) };
}));
router.post('/fitness/planner/policy', wrap(async (req, res) => {
  const p = SavePlannerBoardBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Invalid targets.');
  await planner.saveBoard(await plannerFor(req, res), p.data);
  return { ok: true };
}));
router.post('/fitness/planner/undo', wrap(async (req, res) => { await planner.undo(await plannerFor(req, res)); return { ok: true }; }));
router.get('/fitness/planner/to-check', wrap(async (_req, res) => { await coachOnly(res); return planner.toCheck(); }));
router.post('/fitness/planner/settle', wrap(async (req, res) => {
  const p = SettleWorkoutLoadBody.safeParse(req.body);
  if (!p.success || !UUID.test(p.data.workoutId)) throw new logging.InputError('Choose a workout.');
  await coachOnly(res);
  await planner.settle(p.data.workoutId, p.data);
  return { ok: true };
}));
// Workout library review (decision 0040): anyone coaching reviews; the planner proposes only Reviewed workouts.
router.get('/fitness/coach-library', wrap(async (_req, res) => {
  await coachOnly(res);
  return GetCoachLibraryResponse.parse(await libraryReview.list());
}));
router.get('/fitness/coach-library/workout', wrap(async (req, res) => {
  const p = GetCoachLibraryWorkoutQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.id)) throw new logging.InputError('Invalid workout.');
  await coachOnly(res);
  return GetCoachLibraryWorkoutResponse.parse(await libraryReview.detail(p.data.id));
}));
router.post('/fitness/coach-library/read', wrap(async (req, res) => {
  const p = ReadCoachLibraryTextBody.safeParse(req.body);
  if (!p.success || !p.data.text.trim() || p.data.text.length > 4000) throw new logging.InputError('Write the workout (up to 4,000 characters).');
  await coachOnly(res);
  return ReadCoachLibraryTextResponse.parse(await libraryReview.read(p.data.text));
}));
router.post('/fitness/coach-library/save', wrap(async (req, res) => {
  const p = SaveCoachLibraryWorkoutBody.safeParse(req.body);
  const d = p.success ? p.data : undefined;
  if (!d || !d.text.trim() || d.text.length > 4000 || (d.name ?? '').length > 120 || (d.id && !UUID.test(d.id))) throw new logging.InputError('Write the workout (up to 4,000 characters).');
  await coachOnly(res);
  return SaveCoachLibraryWorkoutResponse.parse(await libraryReview.save(d));
}));
router.post('/fitness/coach-library/action', wrap(async (req, res) => {
  const p = CoachLibraryActionBody.safeParse(req.body);
  if (!p.success || !p.data.ids.length || p.data.ids.length > 5000 || !p.data.ids.every((id) => UUID.test(id))) throw new logging.InputError('Choose workouts.');
  await coachOnly(res);
  return CoachLibraryActionResponse.parse(await libraryReview.action(p.data.ids, p.data.action));
}));
// Challenges (decision 0041).
router.get('/fitness/app/challenge', wrap(async (req, res) => {
  const p = GetAppChallengeQueryParams.safeParse(req.query);
  const day = p.success && p.data.date && date(p.data.date) ? p.data.date : new Date().toISOString().slice(0, 10);
  return GetAppChallengeResponse.parse(await challenges.board(userOf(res)!.id, day, langOf(req, res)));
}));
router.get('/fitness/coach-challenges', wrap(async (_req, res) => {
  await coachOnly(res);
  return GetCoachChallengesResponse.parse(await challenges.list());
}));
router.get('/fitness/coach-challenges/detail', wrap(async (req, res) => {
  const p = GetCoachChallengeQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.id)) throw new logging.InputError('Challenge not found.');
  await coachOnly(res);
  return GetCoachChallengeResponse.parse(await challenges.detail(p.data.id, publicBase(req)));
}));
router.post('/fitness/coach-challenges/save', wrap(async (req, res) => {
  const p = SaveCoachChallengeBody.safeParse(req.body);
  if (!p.success || (p.data.id && !UUID.test(p.data.id)) || [p.data.reward, p.data.rewardRu].some((t) => (t ?? '').length > 300)) throw new logging.InputError('Check the challenge form.');
  const user = await coachOnly(res);
  const { id, ...input } = p.data;
  return SaveCoachChallengeResponse.parse(id ? await challenges.update(id, input as challenges.ChallengeInput) : await challenges.create(user.id, input as challenges.ChallengeInput));
}));
router.post('/fitness/coach-challenges/action', wrap(async (req, res) => {
  const p = CoachChallengeActionBody.safeParse(req.body);
  const d = p.success ? p.data : undefined;
  if (!d || !UUID.test(d.id)) throw new logging.InputError('Challenge not found.');
  const user = await coachOnly(res);
  if (d.action === 'setSunday') {
    if (!d.weekStart || !date(d.weekStart) || (d.from && !date(d.from))) throw new logging.InputError('Choose a week and a workout.');
    return CoachChallengeActionResponse.parse(await challenges.setSunday(d.id, d.weekStart, d.from ?? null, d.seq ?? 1));
  }
  if (d.action === 'addPeople') {
    const ids = (d.athleteIds ?? []).slice(0, 200);
    for (const a of ids) if (!(await data.coachesAthlete(user, a))) throw new logging.InputError('You can only add people you coach.', 403);
    return CoachChallengeActionResponse.parse(await challenges.addPeople(d.id, ids));
  }
  if (d.action === 'groupLink') return CoachChallengeActionResponse.parse(await challenges.setGroupLink(d.id, user.id, { expiresOn: d.expiresOn, on: d.on }));
  if (d.action === 'photo') return CoachChallengeActionResponse.parse(await challenges.setPhoto(d.id, d.photo ?? null));
  if (!d.athleteId) throw new logging.InputError('Choose a person.');
  return CoachChallengeActionResponse.parse(await challenges.removePerson(d.id, d.athleteId));
}));
router.get('/fitness/coach-inbox', wrap(async (_req, res) => GetCoachInboxResponse.parse(await askCoach.inbox(userOf(res)!))));
router.get('/fitness/coach-thread', wrap(async (req, res) => {
  const p = GetCoachThreadQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Choose a person.');
  return GetCoachThreadResponse.parse(await askCoach.threadFor(userOf(res)!, p.data.athleteId));
}));
router.post('/fitness/coach-reply', wrap(async (req, res) => {
  const p = CoachReplyBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Write your answer first (up to 4,000 characters).');
  return CoachReplyResponse.parse(await askCoach.reply(userOf(res)!, p.data.athleteId, p.data.body));
}));
router.post('/fitness/coach-draft', wrap(async (req, res) => {
  const p = CoachDraftActionBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Choose a person and what to do with the draft.');
  return CoachDraftActionResponse.parse(await askCoach.draftAction(userOf(res)!, p.data.athleteId, p.data.action));
}));

// ---------- Food Journal Companion (decision 0055) ----------
// Everything about "me": the signed-in person only, never someone they may log for.
const bad = 'Invalid request.';
router.get('/fitness/app/journal', wrap(async (req, res) => {
  const p = GetAppJournalQueryParams.safeParse({ ...req.query, opened: req.query.opened === 'true' });
  if (!p.success) throw new logging.InputError('Choose a date.');
  return GetAppJournalResponse.parse(await journal.view(userOf(res)!, p.data.date, p.data.opened));
}));
router.post('/fitness/app/journal/start', wrap(async (req, res) => {
  const p = StartAppJournalBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return StartAppJournalResponse.parse(await journal.start(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/entries', wrap(async (req, res) => {
  const p = AddAppJournalEntryBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return AddAppJournalEntryResponse.parse(await journal.add(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/think', wrap(async (req, res) => {
  const p = ThinkAppJournalEntryBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return ThinkAppJournalEntryResponse.parse(await journal.think(userOf(res)!, p.data.id));
}));
router.post('/fitness/app/journal/entry', wrap(async (req, res) => {
  const p = ChangeAppJournalEntryBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return ChangeAppJournalEntryResponse.parse({ entry: await journal.change(userOf(res)!, p.data) });
}));
router.post('/fitness/app/journal/wrap', wrap(async (req, res) => {
  const p = WrapAppJournalDayBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return WrapAppJournalDayResponse.parse(await journal.wrap(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/weight', wrap(async (req, res) => {
  const p = SetAppJournalWeightBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the number.');
  return SetAppJournalWeightResponse.parse(await journal.weigh(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/choice', wrap(async (req, res) => {
  const p = SetAppJournalChoiceBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return SetAppJournalChoiceResponse.parse(await journal.choose(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/note', wrap(async (req, res) => {
  const p = AnswerAppJournalNoteBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return AnswerAppJournalNoteResponse.parse(await journal.answerNote(userOf(res)!, p.data));
}));
router.get('/fitness/app/journal/photo', wrap(async (req, res) => {
  const p = GetAppJournalPhotoQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Photo not found.', 404);
  return GetAppJournalPhotoResponse.parse(await journal.photo(userOf(res)!, p.data.id, p.data.n));
}));
router.post('/fitness/app/journal/erase', wrap(async (req, res) => {
  const p = EraseAppJournalBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Type DELETE to confirm.');
  return EraseAppJournalResponse.parse(await journal.erase(userOf(res)!, p.data.date, p.data.confirm));
}));
// Food Assistant (decisions 0057 and 0063).
router.post('/fitness/app/journal/test', wrap(async (req, res) => {
  const p = StepAppFoodTestBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return StepAppFoodTestResponse.parse(await foodTest.step(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/test-start', wrap(async (req, res) => {
  const p = StartAppFoodTestBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return StartAppFoodTestResponse.parse(await foodTest.start(userOf(res)!, p.data));
}));
router.post('/fitness/app/journal/week', wrap(async (req, res) => {
  const p = AnswerAppWeekBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return AnswerAppWeekResponse.parse(await journal.answerMyWeek(userOf(res)!, p.data));
}));
// The console. The switches, use and cost: coaches of that person. The journal itself: only the designated coach.
const coaching = async (res: { locals: Record<string, unknown> }) => {
  const user = userOf(res)!;
  if (!(await data.isCoaching(user))) throw new logging.InputError('This page is for the coach.', 403);
  return user;
};
router.get('/fitness/coach-food-test', wrap(async (_req, res) => GetCoachFoodTestResponse.parse(await foodTest.page(await coaching(res)))));
router.post('/fitness/coach-food-test/limits', wrap(async (req, res) => {
  const user = await coaching(res), p = SetCoachFoodTestBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the numbers.');
  return SetCoachFoodTestResponse.parse(await foodTest.changeLimits(user, p.data));
}));
router.post('/fitness/coach-food-test/challenge', wrap(async (req, res) => {
  const user = await coaching(res), p = SetCoachFoodChallengeBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return SetCoachFoodChallengeResponse.parse(await foodTest.changeChallenge(user, p.data));
}));
router.post('/fitness/coach-food-test/idea', wrap(async (req, res) => {
  const user = await coaching(res), p = SetCoachFoodIdeaBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return SetCoachFoodIdeaResponse.parse(await foodTest.changeIdea(user, p.data));
}));
router.post('/fitness/coach-food-test/pattern', wrap(async (req, res) => {
  const user = await coaching(res), p = SetCoachFoodPatternBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return SetCoachFoodPatternResponse.parse(await foodTest.changePattern(user, p.data));
}));
router.post('/fitness/coach-food-test/person', wrap(async (req, res) => {
  const user = await coaching(res), p = SetCoachFoodTesterBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return SetCoachFoodTesterResponse.parse(await foodTest.changePerson(user, p.data));
}));
router.get('/fitness/coach-companion', wrap(async (req, res) => {
  const p = GetCoachCompanionQueryParams.safeParse(req.query);
  return GetCoachCompanionResponse.parse(await journalCoach.dashboard(await coaching(res), p.success ? p.data.days : undefined));
}));
router.post('/fitness/coach-companion/settings', wrap(async (req, res) => {
  const user = await coaching(res), p = SetCoachCompanionBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the settings.');
  await companion.change(user, p.data);
  const s = await companion.settingsOf(p.data.athleteId);
  if (!s) throw new logging.InputError('Nothing to save.');
  return SetCoachCompanionResponse.parse(await journalCoach.client(user, s, 30));
}));
router.post('/fitness/coach-companion/model', wrap(async (req, res) => {
  const p = SetCompanionModelBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the settings.');
  await companion.setAi(userOf(res)!, p.data);
  return SetCompanionModelResponse.parse(await journalCoach.aiState());
}));
router.get('/fitness/coach-journal', wrap(async (req, res) => {
  const p = GetCoachJournalQueryParams.safeParse(req.query);
  if (!p.success) throw new logging.InputError('Choose a client.');
  return GetCoachJournalResponse.parse(await journalCoach.journal(userOf(res)!, p.data.athleteId, p.data.days));
}));
router.get('/fitness/coach-journal/photo', wrap(async (req, res) => {
  const bytes = await journalCoach.photo(userOf(res)!, String(req.query.id ?? ''), Number(req.query.n ?? 0));
  res.type('image/jpeg').send(bytes);
  return undefined;
}));
router.post('/fitness/coach-journal/action', wrap(async (req, res) => {
  const p = CoachJournalActionBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError(bad);
  return CoachJournalActionResponse.parse(await journalCoach.action(userOf(res)!, p.data));
}));

router.get('/fitness/app/workout', wrap(async (req, res) => {
  const p = GetAppWorkoutQueryParams.safeParse(req.query);
  if (!p.success || !UUID.test(p.data.workoutId)) throw new logging.InputError('Invalid workout.');
  return GetAppWorkoutResponse.parse(i18n.workoutIn(await app.workout(p.data.workoutId, await subject(res, p.data.athleteId)), langOf(req, res)));
}));

router.post('/fitness/app/results', wrap(async (req, res) => {
  const p = AppLogResultBody.safeParse(req.body);
  if (!p.success) throw new logging.InputError('Check the result form.');
  const d = p.data;
  if (!date(d.date)) throw new logging.InputError('Choose a valid date.');
  if (d.date > new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)) throw new logging.InputError("You can't log a result in the future.");
  if (!UUID.test(d.workoutId) || (d.dayId && !UUID.test(d.dayId)) || (d.resultId && !UUID.test(d.resultId))) throw new logging.InputError('Invalid workout.');
  if (d.clientId !== undefined && !/^[A-Za-z0-9_-]{8,64}$/.test(d.clientId)) throw new logging.InputError('Invalid result id.');
  const { shareToPod, podMessage, ...input } = d;
  const user = userOf(res)!;
  input.date = await app.loggedOn(user.id, d);
  const out = await logging.logResult(user, { ...input, scaling: d.scaling?.slice(0, 500), notes: d.notes?.slice(0, 1500) } as logging.LogInput);
  // "Share with my pod": a new result of your own, once (a retried save is a duplicate and posts nothing). Never fails the save.
  if (shareToPod && !out.duplicate && !d.resultId && d.athleteId === user.id) await pods.post(user, podMessage ?? '', out.id).catch(() => undefined);
  // A new best (beating at least one earlier result) goes to their pod by itself, unless they turned that off.
  if (!out.duplicate && !d.resultId && out.comparison.isBest && out.comparison.count > 0) await pods.postBest(d.athleteId, out.id, out.comparison.vsBest).catch(() => undefined);
  const challenge = await challenges.afterLog(d.athleteId, input.date).catch(() => null);
  return AppLogResultResponse.parse({ ok: true, id: out.id, duplicate: out.duplicate, comparison: i18n.linesIn(app.comparisonLines(out.comparison), langOf(req, res)), challenge });
}));

router.use((err: any, req: any, res: any, _next: any) => {
  req.log.error({ code: err.code, detail: String(err?.stack ?? err).slice(0, 800) }, 'Fitness request failed');
  const missing = ['42P01', '42703'].includes(err.code);
  res.status(missing ? 503 : 500).json({ error: missing
    ? 'The fitness database is not initialized. Apply the original schema and restore the family database export.'
    : 'The fitness request could not be completed. Please retry; if it continues, check the server logs.' });
});
export default router;
