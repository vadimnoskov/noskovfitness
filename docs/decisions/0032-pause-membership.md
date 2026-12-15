# 0032. Pause membership

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim ("pause up to 3 mo/12", 2026-12-13)

## Decision

A member can pause from Profile for 2 weeks, 1 month, 2 months or 3 months, starting today, up to 90 days counted from pauses started in the last 12 months. "I'm back" ends it early (ending on the first day removes it, so it costs nothing). While paused, Today says so with an "I'm back" button, the workouts stay visible, and the console's Members shows "Paused until …" and leaves them out of "Gone quiet". Kept in `membership_pauses`.

When Stripe subscriptions arrive, a pause also pauses billing (Stripe `pause_collection`), and the end date resumes it.

## Why

People leave for travel, injury or busy seasons; a pause keeps them (and their pod and history) instead of a cancel.
