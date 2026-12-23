# 0052. Count and balance workouts the way the Level 2 guide does

- Date: 2026-12-23
- Status: Accepted
- Decided by: Vadim (the Level 2 Training Guide is "the foundation of our programming"; "we should definitely not count the workouts with barbell as bodyweight. We should mark those workouts to be reviewed manually and adjust accordingly"; one heavy day and at least one interval or cardio-only day a week is fine to start with)

## Decision

- **Counting** follows the guide's Programming Analysis Worksheet (pp. 63–65):
    - Total reps: low under 50, medium 50–200, high over 200, with every round of an AMRAP, timed stations and Tabatas counted. Running, rowing and machines are on the same scale: 800 m next to 50 reps, 3,200 m next to 200, so 16 m = 1 rep.
    - Time: heavy day, under 5 minutes, 5–10, 11–20, over 20.
    - Scheme: single, couplet, triplet, four or more.
    - Load: each barbell lift has its own scale. The guide marks a 225 lb deadlift (Diane) medium.
    - A heavy day has no task or time priority.
- **A barbell without a weight in the text waits for the coach.** It is not bodyweight and it is not planned until the coach sets how heavy it is.
- **Targets** cover the worksheet's sections, so total reps is new, and couplets and triplets are separate. The guide gives no percentages; the defaults are our reading of its text. "Use the published mix" still puts in what CrossFit.com did since 2005.
- **Rules**, all in Settings: heavy days a week (1), interval or cardio-only days a week (1), most working reps on a heavy day (30; the guide says 7–25 in total), share of couplets and triplets of 15 minutes or less (45%, "the bulk" of the programming), and bringing back a movement of the worksheet that has not come up for 28 days.

## Good to know

- Saved targets start over from the new defaults, because their buckets meant something else (other time bands, no total reps). Rules, ranking and schedule stay.
- AMRAP rounds are estimated from the time of one round, a little slower for the length of the piece. A logged result uses its own rounds.
- The load bands per lift are ours (`liftLb` in workouts/tags.ts), set so the guide's own examples come out right.
- The same movements still count for freshness and back-to-back days; the worksheet list (engine/worksheet.ts) only adds a nudge.
- A Tabata or every-minute workout is kept two weeks from the last one, and a text that reads as under 2 minutes of work is strongly avoided, because it was usually read only in part.
- The time bands are the same everywhere: the stimulus text, Individual Rx windows and the Fitness grid moved from 4/12/20 to 5/10/20 minutes.
