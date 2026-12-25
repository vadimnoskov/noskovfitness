# 0058. Workout clock v3: one big movement button, round badge, hold to pause, round times

- Date: 2026-12-25
- Status: Accepted; the start screen, pause, demo cards and video screen are changed by [0061](0061-workout-clock-v4.md)
- Decided by: Vadim, from the family's park workouts ("Round X of X is almost impossible to see … we accidentally press [Pause] in the middle of the workout … the middle screen should be one large button with the current movement … record the timestamp after each round and place those records into the Notes"), after two rounds of mockups ("Looks good. Build it.").

## Decision

- **Before the start** the clock screen shows the whole workout, the demo clips and one big Start clock button. Once the clock runs, the list is gone.
- **Round badge** under the clock, large and orange: "Round 3 of 5"; a rep scheme says "Round of 15" with 21 · 15 · 9 chips (done, now, next); an AMRAP says "Round 6" and "5 rounds done". Workouts done once (chippers, ladders) show no badge. Under it the last round's time ("Last round 2:30", "21 took 1:52"). No "Counts up" line: our clocks almost always count up; AMRAPs say the time left.
- **One big button** in the middle for the movement you're on (with the reps of the round for a rep scheme); tap it when done. Under it, smaller and not a button, what comes next, and "Undo last tap" for a mis-tap.
- **Now / Next demo cards** below, when Olga has a clip. Tapping one opens it full screen, looping and silent, with the clock and round badge pinned on top and still running; "Done with this one" (Now card only) ticks the movement and closes it, "Back to the workout" closes it.
- **Pause** is a small corner button you press and hold for a second (a ring fills); a tap only says how. Paused shows Resume, Start over, Finish and log.
- **Confetti** is bigger on each tick, and the end of a round shows "Round 3 done! 2:42" with a bigger burst for about a second.
- **Round times** go into the log's Notes, filled in and editable: "Round times:" then one line per round, its split and the clock in brackets. Nothing else is added.
- **Profile › Display › Workout clock: With videos | Simple timer.** With videos is the default for everyone; Simple timer is the same clock without any demo clips (no See how, no Now / Next cards, also on the Tabata clock). Kept on the phone, like night colors (Vadim: "The one with videos should be turned on by default for everyone new … they can individually decide that they don't need to see the videos").
- Tabata keeps its own interval clock (PR 62).

## Why

Mid-workout people missed the small movement rows and hit Pause by accident, and couldn't read the round. The advanced members want pacing (round splits) to plan the next attempt; the beginners want a quick reminder of a movement without losing the clock. Mockups: https://claude.ai/artifact/JJY7roEwjRJi7Q9CPsvJep (v2), https://claude.ai/artifact/7WfZTQhUkiJ8KrYb975kDF (v3, built).
