# 0036. Delete my account, in the app

- Date: 2026-12-16
- Status: Accepted
- Decided by: required by Apple App Review (guideline 5.1.1(v)) for any app with sign-up; found while drafting the store listing

## Decision

- Profile has a small "Delete my account" link at the bottom (not shown to coaches). It opens a screen that offers Pause instead, explains what goes, and needs DELETE typed before the button works.
- Deleting cancels any Stripe subscription at once (no more charges; no refund of the current month). If Stripe can't be reached, nothing is deleted and the person can try again.
- Then the athlete row is deleted, which removes results, check-ins, pod posts and comments, cheers, coach messages and drafts, intake answers, pauses, membership, invites they made and sessions. Results they entered for someone else stay with that person. Their pending email codes go too.
- Their profile picture and pod photos are removed from storage (R2 `avatars/` and `pods/` keys only; demo clips are never touched).
- Coaches can't delete themselves in the app: it would orphan programs. The other coach removes them in the console.

## Why

Apple rejects apps that let people sign up but not delete their account in the app. Pause is offered first because most people who want to leave only need a break.
