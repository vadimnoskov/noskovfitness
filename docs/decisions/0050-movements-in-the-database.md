# 0050. Every movement is managed in the database

- Date: 2026-12-23
- Status: Accepted
- Decided by: Vadim ("why not keep all the movements in the database? I think I would prefer to manage them this way"; "The plan does make sense")

## Decision

- **Facts about a movement live in the database**, one record per base movement: names, spellings, type, how it is counted, equipment, and later its planner facts (seconds per rep, effort, warm-up, swaps), instructions and clip.
- **Programming rules stay in code** (balance, heavy days, recovery), and read the movement's record instead of its name.
- **Two dumbbells is the default:** DB, Dumbbell and Double Dumbbell are one movement; the one-dumbbell version is "Single-arm". Movements done with one dumbbell anyway are the other way round: a Dumbbell Snatch or Turkish Get-up means one, and a pair is written "Double Dumbbell Snatch". Kettlebells keep what is written.
- **Moving an external load makes it Weightlifting** (Plank Pull-through).

## Steps

1. The list moves to table `movement_families`; the server loads it into the engine at start. No visible change.
2. Proof: `verify:catalog` reads every library workout and plans eight weeks with the built-in list and with the database, and must find no difference.
3. The planner's facts move onto each movement, with the same proof.
4. The Movements screen (List and Grid, add, edit), with Demo clips inside it; then the Double Dumbbell clean-up.

## Good to know

- A movement's facts (`PlannerFacts` in catalog.ts, column `facts`): main stress, skill, impact, easier and harder versions, seconds per rep, metre and calorie, warm-up drill, extra equipment, home version, one or two dumbbells, and marks such as "goes overhead" or "about once a month".
- Still in code, because they are rules or formulas rather than facts of one movement: the skill blocks, the indoor mix for runs, strength standards, the work and power formulas, and the two movements the L1 names for eccentric soreness.
- `lib/fitness-core/src/movements/seed.ts` is the list the table starts from. It is also what tests use; the console loads the database's list when it opens. A movement added there later is inserted into the table; a change to one that is already there is not, because the table wins.
- **Spellings the coach adds win** over the built-in text patterns; a new spelling, or a new movement's name, shows which library workouts would read differently before saving. Workouts where only that movement changes are read again; the rest are left for the coach to open. Logged results are never changed.
- A movement keeps its key when it is renamed, so clips, workouts and results stay attached. Four names are put together by the engine (jump rope, carry, clean and jerk, skill drill) and can't be renamed.
- Built-in movements can't be deleted; an added one can, while no workout, result or home version uses it. There is no merge button: one-at-a-time clean-up is enough (Vadim).
- Usual equipment and equipment that workouts already use can't be taken off a movement.
- Only the head coach changes movements; everyone coaching can look. Every change is kept with who, when, before and after (`movement_changes`).
- `usualCount` and `canonical` (resolver.ts) hold the one-name rule; `oneNamePerMovement` brings stored keys in line at start. Stored workouts and results are not rewritten.
- If the table can't be read at start, the server runs on the built-in list and logs an error.
- Mockup: https://claude.ai/artifact/4rAwRAvoFFgvPUjBP7MurM
