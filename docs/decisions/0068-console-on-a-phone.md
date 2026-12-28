# 0068. The console on a phone

- Date: 2026-12-27
- Status: Accepted
- Decided by: Vadim ("How hard is it to make our console mobile friendly?", then "Yes" to the proposed plan)

## Decision

- Same console, same address: the layout changes below 860 px (menu) and 640 px (the rest). The desktop layout stays as it is.
- The menu folds into a top bar. A number there says how many messages wait and opens them.
- Tables become one card per row (`.cards`; `.end` is the top right corner, `data-l` names a value). Details left out of a card (`.wide-only`) are on the person's or the program's own screen.
- Program starts at today, with the earlier days of this week behind a button. Calendar opens on the week; the month is a list.
- Added to the Home Screen it is an app of its own, "NF Coach", that opens on the console.

## What we gave up

Dragging a card to another day is for a computer; on a phone, tap the card, then Move and repeat. The old pages (Chalkboard, Account, "old page" links) keep their layout.
