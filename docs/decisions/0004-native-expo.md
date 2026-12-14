# 0004. Native app with Expo

- Date: 2026-12-12
- Status: Accepted
- Decided by: Vadim
- Source: [decisions and build plan doc](https://claude.ai/artifact/XqFEup6kr8orxfTEsPBR9W)

## Decision

The phone app is a native app built with Expo (React Native), not a website in a wrapper. Beta goes through TestFlight and Google Play internal testing before any store listing.

## Why

Native feels right on the phone (timer, screen kept on, offline logging, notifications later) and Expo lets one codebase ship to iPhone and Android with over-the-air updates.

## Notes

See 0019 for how we develop before the Apple account is ready.
