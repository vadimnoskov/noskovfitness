# 0040. Workout library review: the planner proposes only Reviewed workouts

- Date: 2026-12-16
- Status: Accepted
- Decided by: Vadim (asked for a fast review and edit view of the whole library, crossfit.com text as close to the original as possible, color coded, bulk Reviewed marks; approved the mockup, the "Reviewed" label, Hide versus Delete, pre-2005 days kept for reference only, and an "Add a workout" popup where the planner reads the text first)
- Source: project thread "Backend / Coaching Console". Mockup: https://claude.ai/artifact/K7MRGptdyXodeszGdL22mf

## Decision

Every workout gets a review status: **Needs review**, **Reviewed**, **Hidden**, or deleted. The planner proposes and offers as alternatives **only Reviewed workouts** (plus any the coach set to repeat). Hidden workouts are kept but never proposed.

New `workouts` columns:
- `review_status`: `todo`, `reviewed`, `hidden` or `deleted`.
- `reviewed_at`.
- `published_text`: the crossfit.com text as imported.
- `text_check`: `match` or `differs`.
- `text_missing`: the numbers that were lost.

**Text check** (`fitness-core` `workouts/text-check.ts`). Every number in the prescription lines of the written text should appear in what the planner reads. That covers reps, loads for men and women, distances, heights, times and rounds. Prose lines are skipped. Conversions are accepted: meters/km, miles, yards, pood, feet to inches, minutes to seconds.

**Starting marks.** Set once on the first start (`app_meta` `library_review_v1`), and on workouts added by a later library import. These become Reviewed if they are programmable:
- Lifts and max efforts.
- Named benchmarks (Girls, Heroes, Open, tests).
- crossfit.com workouts whose text check matches.
- The coach's own workouts.
- History workouts done on two or more days.

Everything else needs review. Planner drafts start as Needs review. Workouts the coach had excluded become Hidden.

**Editing.** Saving a new text re-reads the workout: movements, structure, score type and tags. Results stay linked. The crossfit.com text stays in `published_text` for comparison.

**The library import never touches the coach's work.** It never replaces or refreshes a workout that is Reviewed, Hidden, deleted or edited. A deleted crossfit.com workout stays as a `deleted` row, so the import never brings it back.

**Delete** works only for workouts nobody has done or planned. Anything else can be hidden.

**Written text on Program, Calendar and Today.** A day shows the text as written when one of these is true:
- the reading can't show all of it (amounts not read, or the text check differs);
- the coach wrote the text;
- the coach edited the text.

Otherwise it shows the rebuilt BTWB-style lines. Those carry every number and keep the agreed display format.

**Console:** Workouts → Library.
- Every workout loads at once (windowed list, no "load more").
- Filters: search, source (crossfit.com / my history / coach and drafts), status, text check, kind, plannable versus reference only, and sort.
- Bulk Mark reviewed / Needs review / Hide / Show again / Delete unused, plus "Select all matching".
- Review panel: the original next to what the planner reads (men's and women's), the text check, an edit box with "Read it again", and Save and mark reviewed / Hide / Delete. Keys: J, K, R, H, E.
- "Add a workout": write it, "Have the planner read it" (reading, buckets, text check), then save as Reviewed or review later.
- Program marks a day whose workout isn't Reviewed ("New draft · not reviewed" or "Not reviewed") and opens the same review panel there.

**Pre-2005 crossfit.com days** stay in the bundled file for reference only, as before. They are not in the library list.

API:
- `GET /fitness/coach-library`
- `GET /fitness/coach-library/workout`
- `POST /fitness/coach-library/read`
- `POST /fitness/coach-library/save`
- `POST /fitness/coach-library/action`

All of them are for coaches only.

## Why

Programming is the core problem, and the planner was proposing workouts whose reading didn't match the original: lost reps, loads or heights. Some history workouts were badly described or not worth repeating. One review pass, with most of the library pre-marked by safe rules, lets the coach fix or hide the rest quickly. After that, the planner only works from workouts the coach trusts.

What we gave up: a proposed day planned before this change can hold a workout that is not Reviewed. It is marked on Program, so the coach can review it or swap it. Reviewing a reference-only workout makes it programmable, because it is the coach's call.

## Later

- Reading fixes for what the text check finds most: box heights, reps written after a comma ("Snatch, 30 reps"), movements split in two.
- A weekly look at the plan before approving it.
- Bringing chosen pre-2005 days into the library.
