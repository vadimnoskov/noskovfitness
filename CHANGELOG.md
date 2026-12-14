# Changelog

What changed, in plain words, newest first. Each phone release gets its own heading; these notes double as release notes for TestFlight and Google Play testers.

The engine and web app history before December 14, 2026 is in [docs/MANUAL.md §9](docs/MANUAL.md#9-change-log).

## Unreleased

### Phone app, Phase 1 (family alpha)

- Tabs: Today, Pod, Progress and Profile now have line icons, and their names are no longer cut off at the bottom of the screen. **Progress** shows days trained in the last 30, weeks in a row with 3 or more training days (rest days never break the run), the last six weeks as dots, "Getting better" (workouts done more than once: the first time, then your best, with dates) and your benchmarks; tap one to open the workout. **Profile** is laid out like the prototype: your initial and name, night colors (Evening, Always, Off), program and units, History, Sign out. API: `GET /api/fitness/app/progress` (no database change).
- Today now looks like the prototype: the date and a greeting with your initial (opens Profile), the week from Monday to Sunday (tap a day; a check means you logged, "rest" means nothing planned), the check-in, then the workout card with chips for how it should feel, about how long with the warm-up, and what equipment it needs; the workout in the big serif font, your version and the stimulus in tinted boxes, plan and earlier results folded inside. **Let's go** opens the workout screen: a big clock (counts up, or down for an AMRAP or EMOM, and stops at zero), movements you tap off as you go, a rounds counter when the workout has rounds, and **Finish and log**, which opens the log with the time or rounds already filled in. Night colors follow the prototype. API: Today also returns the week and a summary for each workout (no database change).
- First version of the phone app (`artifacts/mobile`): sign in with your name and password; Today with your own version of the workout, a 1–5 check-in, warm-up, plan and stimulus; log a result (time or capped reps, rounds and reps, loads per set, Rx or scaled with the weights used, notes), saved on the phone first so it works offline; History with search; workout pages with your best; Profile with night colors (evening by default, or always night or day) and sign out. The screen stays on while today's workout is open. Pod and Progress are placeholders for now.
- API for the phone app (`/api/fitness/app/...`): sign in with your name and password and get a token; Today, History and a workout page in simple typed shapes (workout lines written BTWB style, scores as text, what the log form needs); logging a result. Each new result from the phone carries its own id, so a save that is retried (for example after being offline) never creates a duplicate. New column `results.client_id`.
- Repo docs: decision files in `docs/decisions/`, an architecture overview in `docs/ARCHITECTURE.md`, this changelog and a pull request template.
