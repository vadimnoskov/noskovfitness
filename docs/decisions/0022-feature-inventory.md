# 0022. Web app feature inventory signed off

- Date: 2026-12-14
- Status: Accepted
- Decided by: Vadim
- Source: [Web app feature inventory](https://claude.ai/artifact/LHKp9FAG6YGd33kYXMrjCy)

## Decision

Vadim agreed to every keep, merge, drop and later proposal in the inventory. The phone app takes the everyday screens (Today, log, History, Explore, own Progress, Profile); the web app becomes the coach console with everything else. Only three things leave the code: the ☰ top menu, the hard-coded family group in the API, and the `.migration-backup` folder.

Answers to the open questions:

- **Logging for others:** stays in the console. The phone shows only your own day in Phase 1.
- **Full Fitness page:** console only, also for family. The phone's Progress tab shows recent wins and your benchmarks.
- **Dumbbell track:** the Minimal Equipment track is the one home track. The separate dumbbell track (50/35 lb per hand) is not offered in the phone app or the console's track choices; anyone on it moves to Minimal Equipment. A test member on Minimal Equipment lets Vadim see that version of the app.
- **Weakness work for members:** maybe later; decide after the family and test member have used the app.

## Why

These may be revisited once the family (full equipment, all features) and the test member (Minimal Equipment, the version most buyers get) use the real app.
