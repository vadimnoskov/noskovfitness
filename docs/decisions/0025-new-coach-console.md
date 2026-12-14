# 0025. A new coach console at /coach, next to the old one

- Date: 2026-12-14
- Status: Accepted (screen map awaiting Vadim's OK: https://claude.ai/artifact/L4BEYDRPEzRnf54tANZtvo)
- Decided by: Vadim
- Source: project thread, after the phone app caught up with the console

## Decision

Build the redesigned coach console at **/coach** on the same site and in the same web app (`artifacts/noskov-fitness/src/coach`). The old console stays exactly where it is (/today, /program …) so Vadim can compare the two, until he retires it. Each console links to the other.

The new console follows the coach admin prototype: a sidebar grouped by job (Needs you; Coaching; Programming; Data; Business), brand colors and fonts, and night colors in the evening by default. Screens that aren't redesigned yet show the old page inside the new layout, marked "old page" in the sidebar, so the whole console works from the first step. Links inside them stay in /coach.

## Step 1 (this change)

- **Needs you**: questions waiting for an answer, proposed days to approve, rule checks, and people with no logged result in 4+ days. API `GET /api/fitness/coach-overview`.
- **Members**: everyone you coach in one table (program, track, pod, last trained, sign-in), with filters, **Add member**, and a side panel with set password, track, and links to History, Log a result, Fitness and Messages.

## Why

The old console grew page by page and can't show at a glance what needs a person. Keeping it running beside the new one lets Vadim compare and decide what to drop, with nothing deleted along the way.
