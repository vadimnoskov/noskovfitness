# 0044. Invite links: with or without the inviter's pod

- Date: 2026-12-19
- Status: Accepted
- Decided by: Vadim (note on item 6 of "Workout clock: family feedback, Dec 18")
- Source: "Phone app Build" thread. Changes 0033 (a member's link always put the friend in the inviter's pod, except the family pod).

## Decision

- Every member has two invite links. `invites.to_pod` (default true) says which one: true puts the friend in the inviter's pod, false joins them with no pod, and the coach places them from Console → Pods.
- **Pod → + Invite** always uses the pod link. It now shows in every pod, the family pod included, and works the same for everyone: the friend joins that pod.
- **Profile → Invite a friend** (and the same card on Today right after joining) has an **Also add them to my Pod** check box, off by default. Off = the link without the pod.
- `GET /fitness/app/invite?pod=0|1` (default 1) returns the matching link with `toPod`. "Joined with your link" lists friends from both links.
- Challenge links are unchanged: a friend invited by someone in an open challenge joins the challenge and its pod either way. Coach links keep their own pod setting.
- Links made before this change keep working as pod links.

## Why

Vadim wants friends to land in a pod only when the inviter means it, so the coach can place people otherwise. Two fixed links (instead of a flag in the URL) keep the choice on the server, so a shared link can't be edited to join a pod.
