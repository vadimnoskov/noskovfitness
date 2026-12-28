# 0069. Archive and delete people in the console

- Date: 2026-12-27
- Status: Accepted
- Decided by: Vadim (asked for it on Dec 22 and again on Dec 27: clear test accounts now, archive people who stop paying)

## Decision

- Members → a person → **Archive** (undoable) and **Delete for good** (type DELETE). Head coaches only; never a coach or someone in the family program.
- Archiving takes the person out of their program, pod and challenges and remembers where they were (`athletes.archived_from`). Lists, boards and counts read those tables, so the person leaves them all at once. Results, messages and pod posts stay. Members → Archived lists them.
- In the app an archived person sees "Your membership has ended" with Subscribe, and the server refuses everything else. A payment that goes through, or a coach, puts them back where they were. So does a link to a challenge they were not in yet.
- Archiving never touches Stripe. Someone whose subscription still runs can't be archived: it would keep charging a person who is locked out. Someone whose card fails can; if Stripe's retry works, they come back.
- Deleting is the app's own delete (decision 0036), and also removes the person's own program of one.
- No emails go to archived people (card reminders, food check-ins), and their food journal costs nothing.

## Not now

Archiving by itself when a subscription ends, a CSV of members, and "OK to email me news" at sign-up: with the CRM work.
