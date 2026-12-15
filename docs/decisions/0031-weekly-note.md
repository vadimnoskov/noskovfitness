# 0031. The coach's weekly note on Today

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim (plan item "Olga's note under the workout, above Explore/History", 2026-12-13)

## Decision

A coach writes a short note for a week in the console (Needs you → Note for the week). It shows on Today under the workout, Monday to Sunday, with the writer's name and picture. There is one note for everyone, and a program can have its own note that replaces it for that program's members. An empty note removes it. Notes are kept in `weekly_notes` (week_start, group_id '*' or a program).

## Why

Big feeds failed for us; a personal line from Olga each week is the community touch that costs her five minutes. It sits under the workout so it's read when people train, not lost in a feed. The pinned pod question (decision 0029) stays for conversation; the note is one-way.
