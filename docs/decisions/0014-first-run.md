# 0014. Four first-run questions, no tests in setup

- Date: 2026-12-13
- Status: Accepted
- Decided by: Vadim
- Source: [decisions and build plan doc](https://claude.ai/artifact/XqFEup6kr8orxfTEsPBR9W)

## Decision

First run asks four questions: equipment (multi-select), days per week, goals (up to 3), anything to be careful with. The questions are editable in the coach console. There are no fitness tests during setup; benchmark tests are built into the first weeks of the program.

## Why

Short setup gets people to their first workout; tests mean more once they know the movements.

## Built (2026-12-15)

- The app asks the four questions on first open, one per screen, with "Skip for now"; Profile → Your answers changes them. Answers are kept in `athletes.intake`.
- The head coach edits the wording and options in the console (Settings → First-run questions, stored in `app_meta` 'intake_questions'). Options the app depends on can be renamed, not removed.
- Not picking "A safe place to run or walk fast outside", or picking "No running or jumping", opens the indoor version of runs on Today (decision 0030).
- Coaches see the answers in the member's panel on Members. Days, goals and careful-with don't change the plan by themselves yet: the coach uses them.
