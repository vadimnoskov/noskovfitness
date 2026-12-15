# 0030. Indoor (no running) versions on the home track

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim (jump rope and running stay in the home base kit; people who can't go outside get mixed "hard breathing" moves, never 10 minutes of one movement; approved the swap rules "for now")
- Source: project thread, after the coach console was finished.

## Decision

On the home track (a member of a minimal-equipment program, or someone whose own track is minimal), every workout with a run gets an indoor version. On Today the phone shows **"Can't run outside? Do this instead"**. The member taps it to see the indoor version, start the clock and log it.

- **Sizing.** Each run takes as long as it would at an easy 6:00 per km (`INDOOR_PACE` in `fitness-core` `workouts/indoor.ts`).
  - Up to about 90 seconds: jumping jacks and mountain climbers.
  - Up to about 3½ minutes: jacks, toe-taps and climbers.
  - Longer: a five-move mix (jacks, toe-taps, climbers, 5 m shuttles, light dumbbell swings at 10/20 lb), once for every 5 minutes of running. Each pass starts with a different move.
- **Rules.** Reps are rounded to fives, and no move lasts much over a minute. The mix is written in reps, so a for-time workout stays for time.
- **A workout that is only a run** of 4 minutes or more becomes rounds for time of the mix. A timed run ("run 20 min") becomes an AMRAP of the same length.
- **Results.** A result logged indoors is saved as scaled. Its scaling note reads "Indoor version (no running)". What was done is stored with `indoor: true`.
- **Kept out of comparisons.** Indoor results are left out of comparisons with earlier results of that workout, and out of the workout's tag and stimulus refresh. They never post a "new best".
- **New catalog movement:** Toe-Tap (`toe-tap`). Shuttles use the existing Shuttle Run (`run`, variant `shuttle`).

API:
- `AppPlanned.indoor`: title, lines, changes, log form and demos, or null.
- `LogResultInput.indoor`: a boolean.
- No database change.

## Why

Most of Olga's audience can run. Some can't go outside (weather, safety, little ones at home), and a plain swap such as "10 minutes of jumping jacks" is unreasonable. A short mix keeps the same time and breathing, and the member decides each day.

## Later

- A "no running" answer in the first-run questions turns the indoor version on for that person by default.
- The coach can tune the moves and the pace in Settings.
