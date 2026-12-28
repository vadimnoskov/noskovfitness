# 0074. App activity

- Date: 2026-12-28
- Status: Accepted
- Decided by: Vadim (asked for as much as possible about how people use the app during the January challenge; approved recording first, dashboard and feedback forms later)

## Decision

- The app records how it is used, on the web and in the installed apps, in our own database (`app_visits`, `app_events`). No analytics company is involved.
- What is recorded is one fixed list, `lib/fitness-core/src/members/activity.ts`. The server runs every event through it and drops anything else, whatever an app sends.
  - Visits: when, device, browser, language, hours from UTC, opened from the Home Screen icon or not, the invite link.
  - Screens and how long each was in use. A screen left open stops counting 5 minutes after the last touch, except the workout clock.
  - Workouts: seen, opened, clock started, each round, finished, finished early or left; the log sheet opened, saved or left.
  - Demos: which movement, how long.
  - Cards and popups on Today: shown, opened, closed.
  - Sign-in, sign-up and the first questions: the step someone reached.
  - Buttons, by the app's own English words.
  - Problems: refused requests, no connection, waits over 4 seconds, crashes, three quick taps on one button.
- Never recorded: what people type, eat or weigh, their answers to questions, photos, location or IP address. On the Food and first-question screens no taps are recorded at all. A button's words are sent only when they are a line of the app itself, so a name or a coach's text can't slip in.
- Before sign-in, a visit belongs to a random id in that browser. When someone signs in there, their earlier visits get their name. A visit that already has a person never changes hands.
- People under 18 are not recorded, and what their browser sent before they signed in is removed.
- Kept 365 days; visits of people who never signed in, 90 days. Deleting an account deletes its activity.
- Recording is silent. It never waits, never shows an error, and a failure changes nothing for the person.

## Why

Behavior that isn't recorded during the challenge can't be recovered later. The website's privacy page lists this and must be live before the app is published with it.

What we gave up: a ready-made product (session replays, funnels) in exchange for no third party and no typed text. A workout abandoned by closing the page has a clock start and no finish. Events waiting in memory are lost if someone closes the page with no connection. The installed iPhone app records no crashes yet, and takes buttons only from the app's standard button.

## Later

The dashboard and the feedback questions (plan of 2026-12-28). Coaches, family and test accounts are recorded and must be left out there.
