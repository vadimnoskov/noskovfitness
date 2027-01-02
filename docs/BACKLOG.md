# Backlog

What's left, in plain words. Updated in every PR. Decisions live in [decisions/](decisions/); what shipped is in [CHANGELOG.md](../CHANGELOG.md).

## Needs Vadim

- **People, Follow up and Results (decision 0082)**, after the PR is published:
  - Merge the website's privacy page change first.
  - Bring in the lists in this order: never email, Olga's clients, GoHighLevel, gym software. Then write to a small group first, not everyone at once.
  - When Amazon is open: the notices topic (docs/MANUAL.md, "Amazon notices").

- **Emails (decision 0081)**, after the PR is published:
  - Console → Emails: read the January welcome emails, send yourself a test, schedule the two for Monday, January 4, 9 AM.
  - Open the Amazon Web Services account, then the sending setup (domain records, four Replit Secrets). Needed only for lists over 200.

- **App activity (decision 0074)**, before January 3:
  - Merge the website's privacy page first, then publish the app.
  - Tell members in one line, for example in Olga's note for the week on Today (the privacy page promises to tell them).
  - Before the App Store listing: its privacy answers must include product interaction and other diagnostic data.
  - Around January 6, look at Console → App use (decision 0075) and decide whether to invite the iPhone people who struggle to TestFlight.
  - Then comment on the plan for the feedback questions and the rest of the dashboard; neither is built.

- **Food Assistant (decision 0063)**, after the PR is published:
  - Console → Food → Settings: choose Olga (talks with people) and Vadim (backup). Both need an email in Members.
  - Members → your test account → Workouts and Food → Food Assistant. The Food tab is in that app at once.
  - Food → Suggestions: read the patterns, change what you like, switch on the ones you approve.
  - When you are happy with it: Food → Settings → Give Food Assistant to everyone in the January challenge.

- **Your balance (decision 0056)**, after the PR is published:
  - Open Food in the app and agree once more (the first screen now names the weight). Olga's client does the same if they already started.
  - As Olga: Food → the client → Settings → Goal band on the graph.
- **Food journal Beta (decision 0055)**, after the PR is published:
  - Get a free USDA key at fdc.nal.usda.gov/api-key-signup and add it to Replit Secrets as `USDA_API_KEY`. Without it all estimates are Claude's own guess.
  - In the Claude console, check the monthly spending limit covers it (the app stops itself at $75 a month; change that in Console → Food → Settings).
  - Check that Olga has her email in Members: her safety alerts go there.
  - Members → the client → Workouts and Food: 1:1 coaching, choose Olga. Do it for yourself and for Olga's client, nobody in the January challenge.
  - Add the food journal, and that Claude by Anthropic reads it, to the website's privacy page before anyone beyond the test group gets it.
  - After about a month: pricing, features, and Opus or Sonnet.

- **WhatsApp group link (decision 0048)**, after the PR is published: Console → Challenges → WhatsApp group link → keep January 3 → Make the group link → Olga posts it in the group. Needs live Stripe, email and `PUBLIC_APP_URL` (all used by the reminders). To extend: change "Last day it works" and save.

- **Owner emails:** add Replit Secret `NOTIFY_EMAIL` = vadim@noskovfitness.com and republish (sign-ups, cards on file, cancellations).
- **Challenge program (decision 0047)**, after PR publish: mark park people in Members → "Sunday park" (or they turn it on in Profile); write each Sunday's park workout with "+ Add" on a Sunday of the challenge program (Program, choose the challenge); for testing make a separate "Test challenge" (New challenge) and add test people; remove test people from the January challenge before Olga shares the link.

- **Challenge finale on January 31 (decision 0080)**, after this PR is published: Console → Challenges → January challenge → Edit → Last day: January 31 → Save. Keep "Billing starts on" at February 1. Write the January 31 park workout (repeat of January 3) with "+ Add" on that Sunday of the challenge program.
- **January challenge setup** (after the challenge PR is published):
  - Console → Challenges → New challenge (the defaults are the January settings).
  - Plan the family's weeks through Jan 30, so the "Sunday + 2" weeks fill in.
  - Pick each week's Sunday workout.
  - In Stripe → Settings → Billing → Subscriptions and emails, turn on the reminder before a trial ends (Stripe sends it 7 days ahead).
  - Try the challenge link yourself once on a phone in a private browser tab: landing, email code, Stripe test card 4242 4242 4242 4242, "You're in!", Today's card and the board.
  - Optional: upload a challenge photo in Console → Challenges (shown across the top of the phone's challenge card).
  - Then share the challenge link.
- **Review the workout library** (Workouts → Library, filter Needs review): about 600 plannable workouts need a look. Until then the planner draws only from the ones already Reviewed. Proposed days planned before this change may show "Not reviewed".
- **Coaching-client features:** talk with Olga about what coaching clients get (client-type switch like Trainerize, one "Olga" tab, check-ins, pricing). Nothing is built until then.
- **Russian wording with Olga:** the word for a pod («команда» now) and «ты» or «Вы». Both are quick changes in `artifacts/mobile/src/lib/i18n/ru.ts`. Olga (or someone fluent) should also read the server's Russian sentences in `lib/fitness-core/src/i18n/ru.ts` once, and decide who writes the Russian weekly note each week.
- **Follow-along videos:** decide which videos and when to film; then we add a "Follow along" option on Today.
- **First TestFlight build:** Apple approved the account on 2026-12-25. The App ID and the app in App Store Connect are made. Next: run the Replit steps (decision 0064).
- **Email sign-in secrets** (Replit Secrets, never in chat): `SMTP_USER`, `SMTP_PASS` (Google app password; turn on 2-Step Verification first), optional `MAIL_FROM`. Then add emails for the family and test members in Members.
- **Stripe (test mode first):** add `STRIPE_SECRET_KEY` (sk_test_…) to Replit Secrets; in Stripe → Developers → Webhooks add endpoint `<published app>/api/stripe/webhook` with events checkout.session.completed and customer.subscription.* and put its signing secret in `STRIPE_WEBHOOK_SECRET`; turn on the customer portal (Settings → Billing → Customer portal: allow cancel, update card). When ready to charge: switch to live keys (live secret key + a NEW live webhook endpoint and its signing secret + live customer portal + live trial-reminder email; the server forgets test-mode Stripe ids on its own the first time it sees the live key), then `BILLING_REQUIRED=1`.
- **Ask Coach drafts:** add `ANTHROPIC_API_KEY` to Replit Secrets (console.anthropic.com → API keys; set a monthly spend limit there, $20 is plenty). Without it the console simply shows no drafts.

## Waiting on something

- **Lock-screen push notifications** (pod activity, coach replies): needs a real build (TestFlight / Play testing).
- **Store listings** (App Store, Google Play): text drafted in https://claude.ai/artifact/EyDBkfR6Yj3t4WuGHcNPLG (Vadim to review). Before submitting: support + privacy pages on noskovfitness.com, a reviewer account with a password, US only at first, real screenshots from the TestFlight build.

## In progress / next (phone app plan, Phase 2)

- Plan Minimal Equipment on its own (per-program switch, decision 0026).
- Light food and weight tracking in the app (no MyFitnessPal link). Waiting for Vadim's talk with Olga.

- A living page that shows, with a diagram, how the engine builds a program; updated with every engine change, then questions to Vadim with real examples.

## Later / ideas

- **Volume advice from results:** once members have enough logged workouts, suggest more or fewer reps and rounds from what they did before, in plain words. It replaces the "Build up gradually" box, taken off the phone app on 2026-12-28 (it showed for everyone without history). To decide then: how many results are enough. Already there: "Your version" adjusts reps and rounds to a person's own pace and conditioning level.
- **Your balance:** the goal band from the questionnaire, moving to "stay" at the goal weight; a way for the client to change the health answers later (until then the coach sets the graph to "Only you" for a new pregnancy).
- **Food:** after the January challenge, choose a price for Food Assistant, then let the purchase turn it on by itself (decision 0063); health answers people can change later; lock-screen reminders with the store app; a private store for photos before many clients.

- Show a movement's instructions in the phone app (kept in Console → Movements, not shown yet).
- The warm-up's double-under practice line never shows (it looks at the wrong field).
- Bring back "How do you feel today?" as an option (per member or for everyone), if it proves useful. Off since 2026-12-17; the code stays (ASK_CHECK_IN in the Today screen).
- After a challenge: move finishers to a regular program and pod; more things to count (food check-ins, weigh-ins, points), team challenges (decision 0041).
- Reading fixes for what the library text check finds most often: box heights, "Snatch, 30 reps", movements split in two (decision 0040).
- A weekly look at the plan before approving: the mix against targets and why each day was picked.
- Bring chosen pre-2005 crossfit.com days into the library (today reference only, in the bundled file).
- First-run answers shaping the plan by themselves (days, goals, careful-with); today the coach uses them.
- Per-modality pace (Sasha slower on machines than running).
- Nested replies and more reactions in the Pod (deliberately not now).
- Move ex-Trainerize clients; retire Playbook and Skool.
