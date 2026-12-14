# 0021. Family signs in to the phone app with their current passwords

- Date: 2026-12-14
- Status: Accepted
- Decided by: Vadim
- Source: Phase 1 build thread

## Decision

During Phase 1 (family alpha) the phone app signs in with the same first name and password as the web app, and gets a bearer token (valid 90 days) instead of a browser cookie. Email sign-in with a one-time code comes in Phase 2, before members join.

## Why

The family already has passwords, so nothing needs setting up and the app reaches our phones sooner. Email codes only matter once people outside the family sign up; they need an email sending service, which we add then.
