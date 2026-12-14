## What changes

<!-- In plain words: what someone using the app or the console will notice. -->

## Why

<!-- Link the decision behind it: docs/decisions/NNNN-....md, or the build plan step. -->

## Screenshots

<!-- Anything visible: phone app and/or console. Before and after if it changed. -->

## Checks

- [ ] `pnpm run typecheck`
- [ ] `pnpm --filter @workspace/fitness-core test` (count: )
- [ ] Schema change? Expected diff for `pnpm --filter @workspace/db run push`:
- [ ] `CHANGELOG.md` updated (and `docs/MANUAL.md` if a screen or rule changed)
- [ ] New decision? Added a file to `docs/decisions/`
