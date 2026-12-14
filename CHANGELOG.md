# Changelog

What changed, in plain words, newest first. Each phone release gets its own heading; these notes double as release notes for TestFlight and Google Play testers.

The engine and web app history before December 14, 2026 is in [docs/MANUAL.md §9](docs/MANUAL.md#9-change-log).

## Unreleased

### Phone app, Phase 1 (family alpha)

- API for the phone app (`/api/fitness/app/...`): sign in with your name and password and get a token; Today, History and a workout page in simple typed shapes (workout lines written BTWB style, scores as text, what the log form needs); logging a result. Each new result from the phone carries its own id, so a save that is retried (for example after being offline) never creates a duplicate. New column `results.client_id`.
- Repo docs: decision files in `docs/decisions/`, an architecture overview in `docs/ARCHITECTURE.md`, this changelog and a pull request template.
