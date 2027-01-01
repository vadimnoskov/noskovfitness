# Decisions

One short file per decision: what we decided, why, and when. Numbered in order.
When a decision changes, add a new file that says which one it replaces, and mark the old one "Replaced by". Don't rewrite old files.

The readable hub for people is the [decisions and build plan doc](https://claude.ai/artifact/XqFEup6kr8orxfTEsPBR9W); these files keep the same facts next to the code.

| # | Decision | Date |
|---|---|---|
| [0001](0001-programming-style.md) | Program like Glassman-era CrossFit.com | 2026-12-09 |
| [0002](0002-one-app.md) | One app for everyone, Chalkboard behind it | 2026-12-11 |
| [0003](0003-name.md) | The app is called Noskov Fitness | 2026-12-12 |
| [0004](0004-native-expo.md) | Native app with Expo | 2026-12-12 |
| [0005](0005-payments.md) | Sell on the website with Stripe | 2026-12-12 |
| [0006](0006-pricing.md) | Founders $19, then $29 | 2026-12-12 |
| [0007](0007-client-types.md) | Client type is a per-person switch | 2026-12-12 |
| [0008](0008-retire-tools.md) | Retire Playbook and Skool | 2026-12-12 |
| [0009](0009-phases.md) | Phases 0 to 4 | 2026-12-12 |
| [0010](0010-library-tab.md) | No Library tab | 2026-12-12 |
| [0011](0011-ask-coach.md) | Ask Coach with human review first | 2026-12-12 |
| [0012](0012-pods.md) | Small accountability pods, not a big feed | 2026-12-12 |
| [0013](0013-layout-a.md) | Main layout A: today first | 2026-12-13 |
| [0014](0014-first-run.md) | Four first-run questions, no tests in setup | 2026-12-13 |
| [0015](0015-pod-rules.md) | How pods work | 2026-12-13 |
| [0016](0016-app-details.md) | Night colors, progress, pause, screen on | 2026-12-13 |
| [0017](0017-later.md) | Decided for later | 2026-12-13 |
| [0018](0018-apple-org.md) | Apple and Google accounts under Hot Savages LLC | 2026-12-13 |
| [0019](0019-dev-before-apple.md) | Develop with Expo Go and a web build while Apple is pending | 2026-12-14 |
| [0020](0020-console.md) | The current web app becomes the coach console | 2026-12-14 |
| [0021](0021-phase1-sign-in.md) | Family signs in to the phone app with their current passwords | 2026-12-14 |
| [0022](0022-feature-inventory.md) | Web app feature inventory signed off | 2026-12-14 |
| [0023](0023-coach-tab.md) | Coach tab instead of Profile; Ask Coach answered by people first | 2026-12-14 |
| [0024](0024-demo-clips-r2.md) | Olga's demo clips as small MP4s on Cloudflare R2 | 2026-12-14 |
| [0025](0025-new-coach-console.md) | A new coach console at /coach, next to the old one | 2026-12-14 |
| [0026](0026-minimal-days-editable.md) | Minimal Equipment days are editable; a switch to plan it alone comes later | 2026-12-14 |
| [0027](0027-pods-coach-placed.md) | Pods are made and filled by the coach in the console | 2026-12-14 |
| [0028](0028-demo-clips-in-console.md) | Demo clips are managed in the console | 2026-12-15 |
| [0030](0030-indoor-no-run-versions.md) | Indoor (no running) versions on the home track | 2026-12-15 |
| [0031](0031-weekly-note.md) | The coach's weekly note on Today | 2026-12-15 |
| [0032](0032-pause-membership.md) | Pause membership (up to 90 days in 12 months) | 2026-12-15 |
| [0033](0033-email-codes-and-invites.md) | Email sign-in codes and invite-only sign-up | 2026-12-15 |
| [0034](0034-stripe-subscriptions.md) | Membership and Stripe subscriptions | 2026-12-15 |
| [0035](0035-ask-coach-ai-drafts.md) | AI drafts for Ask Coach, reviewed by a coach | 2026-12-15 |
| [0036](0036-delete-account.md) | Delete my account, in the app | 2026-12-16 |
| [0037](0037-nearby-pods.md) | Nearby pods by ZIP code: members ask, the coach says yes | 2026-12-16 |
| [0038](0038-russian-language.md) | Russian language in the app (movement names stay English) | 2026-12-16 |
| [0039](0039-january-challenge-phone.md) | January challenge in the phone app: invite, WhatsApp, web refresh | 2026-12-17 |
| [0040](0040-workout-library-review.md) | Workout library review: the planner proposes only Reviewed workouts | 2026-12-16 |
| [0041](0041-challenges.md) | Challenges: the January challenge (backend and console) | 2026-12-17 |
| [0042](0042-challenge-photo.md) | Challenge photo on the phone's challenge card | 2026-12-17 |
| [0043](0043-coaches-family-in-pods-and-challenges.md) | Coaches belong to the family pod; coaches and family join challenges without moving | 2026-12-18 |
| [0044](0044-invite-to-pod-choice.md) | Invite links with or without the inviter's pod ("Also add them to my Pod") | 2026-12-19 |
| [0045](0045-workout-details-levels.md) | Workout details on Today: Full, Simple or Off per section | 2026-12-19 |
| [0046](0046-workout-details-on-the-phone.md) | Workout details on the phone: Profile choice (Default/Full/Simple/Off) and hiding on Today | 2026-12-19 |
| [0047](0047-challenge-program-mon-fri-and-sunday-park.md) | Challenge program: Minimal Mon–Fri from sign-up, Sunday park, weekend make-ups | 2026-12-19 |
| [0048](0048-whatsapp-group-link-without-a-card.md) | WhatsApp group link: no card until February 1, phone required at sign-up | 2026-12-21 |
| [0049](0049-app-icon-after-first-workout.md) | App icon offered after the first workout, not at sign-up | 2026-12-22 |
| [0050](0050-movements-in-the-database.md) | Every movement is managed in the database | 2026-12-23 |
| [0051](0051-muscles-short-days-benchmarks.md) | Muscles on back-to-back days, short days, and benchmarks a week | 2026-12-23 |
| [0052](0052-count-like-the-level-2-guide.md) | Count and balance workouts the way the Level 2 guide does | 2026-12-23 |
| [0053](0053-program-control-board.md) | One Program screen: plan, balance, and what to check | 2026-12-23 |
| [0054](0054-how-far-ahead-members-see.md) | How far ahead people see their workouts, per program | 2026-12-23 |
| [0055](0055-food-journal-companion.md) | Food Journal Companion, Beta | 2026-12-24 |
| [0056](0056-your-balance.md) | "Your balance": a food graph without numbers | 2026-12-24 |
| [0057](0057-food-for-the-whatsapp-group.md) | Food for the WhatsApp group | 2026-12-24 |
| [0058](0058-workout-clock-v3.md) | Workout clock v3: one big movement button, round badge, hold to pause, round times | 2026-12-25 |
| [0059](0059-no-comments-on-food.md) | Food: no comments on what people eat, only questions that improve the energy estimate | 2026-12-25 |
| [0060](0060-food-patterns-and-messages-that-dont-belong.md) | Food: patterns with two ideas, and messages that don't belong here | 2026-12-25 |
| [0061](0061-workout-clock-v4.md) | Workout clock v4: ready from the first second, no pause, one demo card, the clip inside the page | 2026-12-25 |
| [0062](0062-heavy-day-timer-and-log.md) | Heavy days: a rest clock, every set recorded, one number is enough | 2026-12-25 |
| [0063](0063-food-assistant-one-choice.md) | Food Assistant: one Food choice per person, whole challenges, AI money forecast | 2026-12-25 |
| [0064](0064-iphone-builds-and-over-the-air-updates.md) | iPhone builds through Expo, screens updated over the air, web stays | 2026-12-25 |
| [0065](0065-food-assistant-adults-only.md) | Food Assistant is for adults: one age question when we don't know | 2026-12-25 |
| [0066](0066-security-and-speed-check.md) | Security and speed check before the first iPhone build | 2026-12-25 |
| [0067](0067-console-at-its-own-address.md) | The console at coach.noskovfitness.com | 2026-12-26 |
| [0068](0068-console-on-a-phone.md) | The console on a phone | 2026-12-27 |
| [0069](0069-macros-calories-fiber.md) | Macros, calories and fiber in Food, for who wants them | 2026-12-27 |
| [0070](0070-archive-and-delete-people.md) | Archive and delete people in the console | 2026-12-27 |
| [0071](0071-second-head-coach.md) | More than one head coach | 2026-12-27 |
| [0072](0072-last-names.md) | Last names | 2026-12-27 |
| [0073](0073-where-members-came-from.md) | Where members came from | 2026-12-27 |
| [0074](0074-app-activity.md) | App activity | 2026-12-28 |
| [0075](0075-app-use-page.md) | App use: who gets into the app | 2026-12-27 |
| [0076](0076-clips-show-several-movements.md) | One clip can show several movements | 2026-12-28 |
| [0077](0077-barbell-clips.md) | Barbell movements don't borrow dumbbell clips | 2026-12-28 |
| [0078](0078-do-any-workout-any-day.md) | Any workout you can see can be done today, and it moves to the day it was done | 2026-12-29 |
| [0079](0079-app-icon-banner.md) | A banner on Today to put the app on the phone's screen | 2026-12-31 |

## Template

```markdown
# NNNN. Title

- Date: YYYY-MM-DD
- Status: Accepted (or Replaced by NNNN)
- Decided by: name
- Replaces: NNNN (if any)

## Decision

What we decided, in plain words.

## Why

The reason, and what we gave up.
```
