# 0027. Pods are made and filled by the coach in the console

- Date: 2026-12-14
- Status: Accepted
- Decided by: Vadim (decision log 2026-12-13: coach-placed pods, no rotation, invited friends join the inviter's pod, no hard cap, flag quiet pods)
- Source: project thread. Vadim couldn't find pod management in the new console.

## Decision

The new console has a **Pods** screen (`/coach/pods`). The coach creates pods and places people, one pod per person. Placing someone moves them out of the pod they were in. There's no rotation and no size cap.

- **Family pod.** It is made automatically from the family program. Anyone in the family program who is in no pod goes back to it, but someone the coach placed in another pod stays there.
- **Quiet pods** are flagged when there has been no post, comment or cheer in 7 days, or fewer than half the people trained in the last 7 days.
- **Chat.** Each pod's chat can be read from the console, and the coach can post to it as themselves. Olga's weekly note can use this later.
- **Who can do what.** The head coach can rename and delete pods and delete posts and comments. Other coaches can create pods and place the people they coach.
- **Later.** Invites aren't built yet. When they are, an invited friend joins the inviter's pod.

API: `GET /api/fitness/coach-pods`, `GET /api/fitness/coach-pods/posts`, `POST /api/fitness/coach-pods/action`. There is no database change.

## Why

Big feeds didn't work for this community (Skool, Circle, Playbook). Small pods that the coach puts together are the plan. Until now the only pod was the family's, and nothing in the console could make or fill another.
