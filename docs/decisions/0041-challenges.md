# 0041. Challenges: the January challenge (backend and console)

- Date: 2026-12-17
- Status: Accepted
- Decided by: Vadim and Olga (spec: project file challenge/january-challenge-spec.md; mockups https://claude.ai/artifact/Ft6kFU98xqinPZYAsPMgPQ)
- Source: "Backend / Coaching Console" thread. The phone screens are in the "Phone app Build" thread (decision 0039).

## Decision

A **challenge** has these settings:
- name, first and last day, and weeks that start on Sunday (`week_start` 0);
- workouts a week (`per_week`, 3) and a goal (12);
- a reward line in English and Russian;
- one pod, one program, the program it is built from, and a trial date.

`counts` is `logged_workouts`, the only kind for now. `rules` (jsonb) is kept for later formats: food check-ins, weigh-ins, steps, points, pods as teams, 6-week challenges.

New tables: `challenges`, `challenge_members` and `challenge_weeks` (the coach's Sunday pick). There is also a new column, `invites.challenge_id`.

**Counting.** A day on which the member logged any result counts as one workout. A test and its part B on the same day count once. Each Sunday-to-Saturday week counts up to `per_week`. Extras are shown, but they don't add to the goal. There is no attendance marking: members log their own workouts, the park workout included.

**"Sunday + 2" program** (group track `challenge`). It is kept in step whenever it is read, the same way a following program is:
- Each challenge week takes three of that week's training days from the source program (Minimal Equipment), with all of each day's parts.
- Sunday gets the coach's pick, or the week's first training day.
- The next two training days are the home workouts. They are put on Tuesday and Thursday, but members do them on any day.
- Days already done are never touched.
- Nothing is planned outside the challenge dates. Sign-ups open before the start, and the workouts show from the first day.
- The planner never plans a challenge program itself.
- Its members count as home track, so they get the indoor no-run versions.

**Pod.** There is one pod per challenge. Joining puts the person in it and takes them out of any other pod, because each person has one pod.

**Program.** Joining also moves the person to the challenge program, unless they are in the family program. The family stays family, and their logged workouts still count.

**Joining.**
- The challenge's own link (made with the challenge) and any challenge member's own link both join the challenge, its pod and its program. This holds as long as the challenge isn't over.
- Someone who already has an account and opens such a link joins too.
- Joining through a challenge is free until the trial date: membership shows "Free until January 31".
- Stripe Checkout gets `trial_end` set to that date, with the card up front. Stripe needs that date at least 2 days ahead; otherwise the free days carry over as before.
- The email-login response returns `checkoutUrl` for these new members, so the web sign-up goes straight to Checkout.

**API.**
- `AppToday.challenge` gives the count, the weeks, this week's workouts, the next one to do and the week's status.
- `GET /fitness/app/challenge` gives the board, highest first, with the group total.
- `AppLogResultOutput.challenge` gives the new count and whether this result counted.
- `InviteInfo.challenge`, `MyInvite.freeDays` and `MyInvite.challenge`.
- Console, coach only: `GET /fitness/coach-challenges`, `/detail`, `POST /save` and `POST /action` (setSunday, addPeople, remove).

**Console: Coaching → Challenges.**
- A New challenge form, which makes the pod, the program and the link.
- The overview: invite link, people with dots for each week, total, extras and how they joined, plus Add people and Remove.
- Each week's training days, with a picker for Sunday's workout.

## Why

Olga's park group is the first real audience. The challenge gives them a reason to install, log and invite friends, and it brings people in on a card-up-front trial that ends on the same day for everyone.

What we gave up:
- No attendance marking.
- The home days are the source program's next two training days, not a separate plan.
- After the challenge, people stay in its pod and program until the coach moves them.

## Later

- Moving finishers to a regular program and pod after the challenge.
- Other things to count (food check-ins, weigh-ins, steps, points) and team challenges.
- A reminder email of our own before billing, if Stripe's trial reminder isn't enough.
