# 0076. One clip can show several movements

- Date: 2026-12-28
- Status: Accepted
- Decided by: Vadim (Dumbbell Power Snatch is the DB Snatch clip; Kettlebell Snatch is not)

## Decision

- A clip can show several movements (`demo_clips.also_keys`, next to `movement_key`). A movement still has one clip: linking it to another clip moves it there.
- Movements: any clip can be picked for a movement, not only clips without one. A clip's own panel lists every movement it shows.
- A kettlebell movement never borrows a dumbbell clip. It shows a clip only when the coach links one.
- Unchanged: a barbell movement without a clip borrows the dumbbell one (changed by 0077), and a dumbbell movement borrows the usual version's (Dumbbell Thruster shows Thruster).
- A version's panel (Dumbbell Snatch) shows its own equipment and clip first. The settings it shares with its base movement (Snatch) are folded below, named as shared.
