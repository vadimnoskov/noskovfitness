# 0029. Pod: pinned weekly question, automatic new bests, photos, @mentions

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim chose all four "next" items from decision 0028. Push notifications wait for TestFlight.
- Source: project thread "Build the phone app, Phase 1".

## Decision

- **Pinned question.** A coach of someone in the pod can pin a post to the top of the chat, from the phone (Pin on any post) or from the console (a "Pin to the top" checkbox when posting, and Pin/Unpin on posts). It's meant for Olga's question of the week, and the answers are its comments, all shown. Each pod has one pinned post; pinning another replaces it (`pod_posts.pinned`).
- **New bests post by themselves.** When someone logs a result that beats at least one earlier result on the same workout (the same rule as the "New personal best" line after logging), it's posted to their pod: "New best: 0:13 faster!" with the score, marked 🎉 NEW BEST (`pod_posts.kind = 'best'`). If they shared the result themselves, that post becomes the new-best post instead of a second one. Profile → Pod → "Share my new bests" turns this off (`athletes.pod_share_bests`, on by default). Edits and retried saves don't post; a result logged for someone (by a coach) posts in their name.
- **Photos.** "📷 Add a photo" picks one from the library. The phone shrinks it to 1280 px on the long side (JPEG) before sending, and the server keeps it in Cloudflare R2 under `pods/<id>.jpg` with the same secrets as the demo clips (decision 0024), served from `MEDIA_BASE_URL`. The button shows only when that's set up. Locally, `MEDIA_LOCAL_DIR` writes to a folder instead.
- **@mentions.** Typing "@" offers the pod's first names, and a tap completes one. A name that matches a pod member is shown in bold teal. A mention counts on the badge in "Replies to me" mode.

API:
- `POST /api/fitness/app/pod/pin`
- `photo` on `POST /api/fitness/app/pod/posts`
- `shareBests` on `POST /api/fitness/app/pod/notify`
- Pod payload: `canPin`, `photos`, `shareBests`; on posts: `kind`, `pinned`, `photo`
- Console pod actions `pin`/`unpin` and `pinned` on `post`

## Not now

- Push notifications to the lock screen. They need the TestFlight build.
- Photos in comments, several photos per post, and the camera (library only for now).

## Why

These are the four cheapest things that give people a reason to open the Pod and post:
- a question to answer
- a win to cheer without anyone having to brag
- a picture
- a way to call someone in
