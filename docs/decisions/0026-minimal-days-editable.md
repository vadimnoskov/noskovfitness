# 0026. Minimal Equipment days are editable; a switch to plan it alone comes later

- Date: 2026-12-14
- Status: Accepted
- Decided by: Vadim
- Source: project thread. Minimal Equipment will be the main track for the women we test and sell to, so the coach needs the same control there as on the family's program.

## Decision

The Minimal Equipment program still follows the family's program day by day (decision for PR #4), but **every day on it can be changed there**: approve or unapprove, swap to one of the family day's alternatives (in their home versions), pick any library workout (it goes in as its home version), move, skip, time cap, warm-up, location, and "+ Add" on a rest day.

A date the coach changes on Minimal is **held** (table `follow_holds`): the family's re-plans, swaps and approvals no longer reach it. "Use the family's version again" (under More…) removes the hold and takes the family's day again. Propose and Re-plan stay family-only for now.

Later: a per-program switch to stop following and let the engine plan Minimal on its own (the planner can already plan from home versions of the library).

## Also

A home version is named after what it is when the family's name names a movement that was swapped away: "Row 2 km TT" becomes "Run 1.6 km TT", not "Row 2 km TT (minimal equipment)". Other names keep "(minimal equipment)".

## Open

The home base kit is pairs of 5, 10 and 15 lb dumbbells, a jump rope and a running route. No rower, bike or ski erg is assumed. Vadim to confirm the jump rope and running.
