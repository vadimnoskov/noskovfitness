# Changelog

What changed, in plain words, newest first. Each phone release gets its own heading; these notes double as release notes for TestFlight and Google Play testers.

The engine and web app history before December 14, 2026 is in [docs/MANUAL.md §9](docs/MANUAL.md#9-change-log).

## Unreleased

### Phone app, Phase 1 (family alpha)

- First version of the phone app (`artifacts/mobile`): sign in with your name and password; Today with your own version of the workout, a 1–5 check-in, warm-up, plan and stimulus; log a result (time or capped reps, rounds and reps, loads per set, Rx or scaled with the weights used, notes), saved on the phone first so it works offline; History with search; workout pages with your best; Profile with night colors (evening by default, or always night or day) and sign out. The screen stays on while today's workout is open. Pod and Progress are placeholders for now.
- API for the phone app (`/api/fitness/app/...`): sign in with your name and password and get a token; Today, History and a workout page in simple typed shapes (workout lines written BTWB style, scores as text, what the log form needs); logging a result. Each new result from the phone carries its own id, so a save that is retried (for example after being offline) never creates a duplicate. New column `results.client_id`.
- Repo docs: decision files in `docs/decisions/`, an architecture overview in `docs/ARCHITECTURE.md`, this changelog and a pull request template.
