# 0023. Coach tab instead of Profile; Ask Coach answered by people first

- Date: 2026-12-14
- Status: Accepted (changes the tab list in [0013](0013-layout-a.md))
- Decided by: Vadim
- Source: project thread, after seeing the first real build

## Decision

The phone app's tabs are Today, Pod, Progress and **Coach**, as in the prototype. Profile and settings open from your initial at the top of Today.

Ask Coach starts in Phase 1 with people answering: members ask in the Coach tab, Olga or Vadim answer from the console's Messages page, and the answer appears in the member's Coach tab. AI-drafted answers that Olga or Vadim approve before sending come later, on the same screen (messages with status `draft`).

## Why

The prototype had a Coach tab and Vadim expected it. Starting with human answers lets the family use it now without an AI key or per-question cost; the screens stay the same when drafts are added.

## What it replaces

The tab list in 0013 (Today, Pod, Progress, Profile). The rest of 0013 stands.
