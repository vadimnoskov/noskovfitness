# 0053. One Program screen: plan, balance, and what to check

- Date: 2026-12-23
- Status: Accepted
- Decided by: Vadim ("I like it. Let's build it.", after the mockup; he asked for a visual of how well the program follows the Level 2 guide, control over every aspect, short day cards, and no more old full planners)

## Decision

- The console's Program screen has three tabs: **Plan** (the weeks, and how they fit the targets), **Balance** (targets, rules, the guide's worksheet) and **To check** (barbell workouts with no weight).
- **A re-plan is shown before it is saved**, next to the current plan. "Use this plan" saves it, with any targets and rules that were tried.
- **The coach's own picks stay on a re-plan**: days swapped, moved or planned again, also while they are only proposed. They used to be replaced. "Pick another one", "Never propose it" and a place without the equipment still replace that one day.
- **Undo** for the last change of a program.
- The old planner page is removed. `/program` and `/coach/program/full` open the new screen.

## Why

The guide's worksheet is how a coach checks a program. The old planner showed days but not the balance, and a re-plan could only be judged after it had replaced the plan.

## Good to know

- What a card shows is worked out on the server (`workoutFacts` in engine/board.ts); the console adds up the weeks with the same file, so numbers follow a dragged card at once.
- Swap choices are ranked by the planner itself (`rankDay`), then spread out so the list is not four versions of one workout.
- Undo is kept in memory for 15 minutes: a server restart clears it, and it refuses when something else has changed since.
- Home programs (Minimal, challenge) follow another program, so their heavy days, which are slow sets of light dumbbells, are not held to the heavy-rep limit.
- A weight written in To check is lost if the workout's text is later changed and read again; the workout then comes back to the list.
