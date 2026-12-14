# 0019. Develop with Expo Go and a web build while Apple is pending

- Date: 2026-12-14
- Status: Accepted
- Decided by: Vadim
- Source: [decisions and build plan doc](https://claude.ai/artifact/XqFEup6kr8orxfTEsPBR9W)

## Decision

Until the Apple account is ready, the app runs on our iPhones through Expo Go, and the same code runs as an Expo web build hosted on Replit for review in a browser. There is no separate web app. Claude writes the code through pull requests; Replit runs and hosts it.

## Why

Expo Go needs no Apple Developer account, so nothing waits on enrollment.
