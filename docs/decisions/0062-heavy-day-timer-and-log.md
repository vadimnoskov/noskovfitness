# 0062. Heavy days: a rest clock, every set recorded, one number is enough

- Date: 2026-12-25
- Status: Accepted
- Decided by: Vadim, after he couldn't log a back squat max, and one round of mockups ("I like it. Build it.").

## Decision

- **Lifting is not timed.** The workout clock gives way to a rest clock on heavy days. Set done or Missed records the set and restarts the rest, which counts up with no limit. The total time runs small in the corner.
- **The plan comes from the server** (`liftPlan` in fitness-core, `log.lift` in the API):
  - *max*: set after set to the day's heaviest. A 5 rep max counts only sets of 5 or more.
  - *sets* (5-5-5-5-5, 10-8-6-4-2, or several lifts with their own sets): warm-ups, then the heavy sets. A missed heavy set is tried again. A prescribed rest counts down between heavy sets.
  - *clock* (one barbell lift, 5 reps or fewer, every minute or two): runs by itself; a set nobody taps counts as done with the weight shown.
- **What is saved:** `score.sets` holds every set in order (weight, reps, warm-up, missed, seconds since the set before). `score.loads` keeps its meaning, so records, comparisons and the pod are unchanged. No schema change.
- **One number is still enough** in the log. Sets are optional and can be typed ("45x10, 95x5, 255, 275 missed").
- **Comparison:** the workout page shows the last two recorded days side by side with rests, last jump and misses. It states numbers and gives no advice.
- The session is kept on the phone for four hours, because long rests are when people open other apps.

## Why

A heavy day takes as long as it takes; what is worth knowing is how many sets, what jumps and how much rest led to the top weight. Mockups: https://claude.ai/artifact/TMPmQtY1qSoqL5rHpv2UjW.

What we gave up: the rest is measured from tap to tap, so it includes doing the set. A max of several lifts (CrossFit Total), one scheme shared by several movements, and the slow home versions keep the ordinary clock.
