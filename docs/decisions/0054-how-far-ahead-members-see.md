# 0054. How far ahead people see their workouts, per program

- Date: 2026-12-23
- Status: Accepted
- Decided by: Vadim ("limit the January Challenge program to only be able to see 7 days forward at any point. And I should be able to change that setting from the console.")

## Decision

- Each program has a number of days that people see ahead in the app: today and the next N days. It moves one day every day.
- **A challenge starts at 7 days.** Every other program stays as it was (this week and the next two) until the coach sets a number.
- It is set in the console: Settings, "How far ahead people can look", and on the Program screen. Only the head coach changes it.
- **The server leaves later workouts out.** An older copy of the app cannot show them either. A later day says "Not open yet" with the date it opens.
- It applies to everyone training in the program, coaches included, in the app. The console always shows the whole plan.

## Why

Hiding days only on the phone would leave them in older copies of the app. The day comes from the phone, because "today" is the member's own, but only when that date can be true somewhere in the world right now; otherwise New York's date counts.

## What we gave up

A different limit for one person. Everyone in a program sees the same number of days.
