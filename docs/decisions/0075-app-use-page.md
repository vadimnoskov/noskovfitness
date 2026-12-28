# 0075. App use: who gets into the app

- Date: 2026-12-27
- Status: Accepted
- Decided by: Vadim (worried that people get stuck signing in through the browser and skip the Home Screen icon; asked for it in the console, before the rest of the dashboard)

## Decision

- Console, Data, **App use**, for head coaches: every member with when they last opened the app, from the icon or only the browser, their phone, sign-ins again, failed tries and workouts. Coaches, family and archived people are left out.
- People who may need a hand come first (`lib/fitness-core/src/members/getting-in.ts`):
  - 3 or more failed tries, or 3 or more sign-ins again, in 14 days. An iPhone's icon needs one sign-in of its own, so one or two is normal.
  - Signed up, no workout, and not opened for 3 days.
  - Not opened for 5 days.
- Days before recording began (0074) don't count against anyone.
- Phones where someone asked for a code and nobody got in are listed apart, without a name: it is only known who someone is once they sign in.

## Why

It answers whether the web app is good enough for the January challenge, or whether to invite the iPhone people to TestFlight. The rest of the dashboard waits for Vadim's comments on the plan and joins this page.
