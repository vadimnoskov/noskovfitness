# 0028. Pod engagement basics: a badge, newest activity on top, comments open

- Date: 2026-12-14
- Status: Accepted (first set; more to follow after the family has used it)
- Decided by: Vadim asked for a notification badge on the Pod tab with a setting for what counts, newest activity on top like Facebook, and comments shown open instead of folded.
- Source: project thread "Build the phone app, Phase 1".

## Decision

- **Badge on the Pod tab.** It counts what others did since you last opened the Pod. The app checks it when it comes to the front, when you switch tabs, and every minute while it's open. Opening the Pod clears it (`pod_members.seen_at`).
- **Setting, in Profile → Pod** (`athletes.pod_notify`). What counts on the badge:
  - **Everything** (the default): new posts, comments, and 💪 on your posts.
  - **Replies to me**: comments on your posts or in conversations you commented in, plus 💪 on your posts.
  - **Off**.
- **Newest activity on top.** A new post or a new comment moves its post to the top. A 💪 doesn't.
- **Comments show open.** The latest 3 are shown, with "See N earlier comments" for the rest, and "Write a reply…" under them.
- **New since your last visit is marked in orange**, both posts and comments.
- **Who cheered**: "💪 from Olga and Sasha" under the post.

API:
- `GET /api/fitness/app/pod/unread`
- `POST /api/fitness/app/pod/notify`
- New fields on the pod payload: `notify`; `isNew`, `lastActivity` and `cheeredBy` on posts; `isNew` on comments.

## Not now, on purpose

- **Replies to a comment (nested threads).** One level of comments keeps a small group's chat easy to follow on a phone.
- **More reactions than 💪.**
- **Push notifications to the lock screen.** These need the TestFlight build (Expo push). They're next once the app is installed rather than opened in the browser.
- **Photos, @mentions, Olga's pinned weekly question, and automatic "new best" posts.** These are proposed as the next steps.

## Why

Big feeds failed for this community. Small pods work only if people notice that someone answered them and if the chat feels alive. A badge for replies, the newest conversation on top, and visible comments are the smallest set that does that.
