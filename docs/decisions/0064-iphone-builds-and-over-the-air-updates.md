# 0064. iPhone builds through Expo, screens updated over the air, web stays

- Date: 2026-12-25
- Status: Accepted
- Decided by: Vadim ("Family now, challenge stays on web")

## Decision

- **Builds:** Expo builds the iPhone app and sends it to TestFlight (`pnpm --filter @workspace/mobile run ios:build`, profile `production` in `eas.json`). Bundle ID `com.noskovfitness.app`.
- **Over-the-air updates:** changed screens, texts and images go to installed apps with `ios:update` (channel `production`). The app downloads one quietly and switches to it the next time the person comes back, never while they log or time a workout.
- **When a new build is needed:** a new native package, a new permission, an Expo upgrade, or an app icon or splash change. Raise `version` in `app.json` with each of these: updates only reach builds with the same version (`runtimeVersion` policy `appVersion`), so an older build never gets screens it can't run.
- **Expo's build Macs differ from Replit:** `eas.json` pins pnpm to 10.28.0, because their pnpm 11 stops the install on build scripts it doesn't know. `pnpm-workspace.yaml` leaves out other systems' files to save space, but must keep `darwin-arm64` for esbuild and lightningcss, or the app can't be bundled there.
- **One server for all:** the installed app uses https://app.noskovfitness.com. The API must keep working for older screens, because phones update at different times.
- **Who uses what:** the family tests in TestFlight now. January challenge members and Android stay on the web version; decided again after the challenge.

## Why

A TestFlight build takes up to about 45 minutes and lasts 90 days. Most of our changes are screens or server work, and those shouldn't wait for a build. On the App Store, Apple allows over-the-air fixes and small changes; a big new feature goes through review.
