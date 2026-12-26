# 0067. The console at coach.noskovfitness.com

- Date: 2026-12-26
- Status: Accepted
- Decided by: Vadim ("Help me move the console from the current https://noskovfitness.replit.app/coach/ to coach.noskovfitness.com")

## Decision

- coach.noskovfitness.com is a second custom domain of the same published app. Its front page opens the console; elsewhere the front page opens Today, as before.
- Emails to coaches link to `COACH_APP_URL` when that Replit Secret is set, otherwise to `PUBLIC_APP_URL`.
- Invite and payment links stay on `PUBLIC_APP_URL` (app.noskovfitness.com), also when made from the console's address.
- The old addresses keep working. No forced redirect: if the new domain ever has a problem, the console still opens at the others.

## What we gave up

Each address keeps its own sign-in, so coaches sign in once more at the new one. The new address also serves the app's other pages.
