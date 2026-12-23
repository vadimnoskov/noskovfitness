# 0051. Muscles on back-to-back days, short days, and benchmarks a week

- Date: 2026-12-23
- Status: Accepted
- Decided by: Vadim ("using the same movers (joints and muscle groups) back to back is not a good idea, especially going heavy after a day of high volume"; Fran "definitely could benefit from additional skill work, some practice (at least in the Full program) or some mobility"; "1 is good, though it is ok to [be] without a benchmark some week occasionally, just like it's ok occasionally [to] have more than 1")

## Decision

- **Never heavy the day after a lot of volume for the same muscles.** No heavy bench press after a day of push-ups, no heavy squat after a day of lunges. There is no exception and no setting. It also holds the other way round, when the heavy day is already planned.
- **The same muscles two days in a row are avoided** when one of the days has a lot of volume for them (0.15 per muscle group, two at most). Two heavy days in a row keep their own rule.
- **A day with 8 minutes of work or less gets something with it:** a 10–15 minute skill practice in the Full program, or about 10 minutes of mobility for the muscles used when the workout already works both practised skills. Minimal and the challenge get the mobility.
- **About one benchmark a week.** One more is allowed once in 28 days (a setting). A week without one is fine; after two weeks without, the planner leans towards one.

## Good to know

- Muscles are five groups: legs, hips and back, pressing, pulling, midline. They come from each movement's facts (main stress counts fully, "also works" half; the midline only where it is the main point). A movement added in the console has no facts yet, so its kind decides.
- A lot of volume is 75 seconds of work or more for a group in one day: about 45 push-ups or pull-ups, 58 air squats, 38 lunges or 27 thrusters. The number is ours (`HIGH_VOLUME_SEC` in engine/stress.ts), to be tuned on real weeks.
- Running and the machines are left out: a run the day before a lift is normal programming.
- The day before the week's heavy day, a workout that loads legs, hips and pressing all at once costs 0.2. If a heavy day can't be filled, the week's next open day becomes the heavy day.
- The week's benchmark is kept for a different weekday each week. Before, it nearly always landed on the first open day.
- Days already planned that break the new rule show "Breaks a rule here" with Re-plan this day.
- Minimal and the challenge follow the Family program, so most of the rule reaches them through it, but not all: a home version can load other muscles, and the challenge puts its days on Monday to Friday, so days that were apart can end up next to each other. Their heavy days are slow sets with light dumbbells, so these are not flagged.
