# 0046. Workout details on the phone: Profile choice and hiding

- Date: 2026-12-19
- Status: Accepted
- Decided by: Vadim (Dec 19 feedback: warm-up, stimulus and plan are too much for most people; members may choose in Profile, defaults set by the coach)
- Source: "Phone app Build" thread. The server side (levels, program defaults, coach override, trimming) is decision 0045.

## Decision

- Profile → **Workout details** has three rows, Warm-up, Stimulus and Plan for today, each with **Default · Full · Simple · Off**. Default means the coach's choice for that person, else the program's; the line under each row says which ("Default for you: Simple").
- A choice saves at once (`POST /fitness/app/details`, one section at a time; Default sends null for that section).
- Today hides the warm-up when it comes back empty (Off); the stimulus and plan already disappear when the server sends none. A Simple stimulus shows only its one line, without the "Aim to finish in…" and rounds sentences.

## Why

Most members need only the workout. Defaults per program do the work for them; the Profile choice lets the few who want more (or less) change it without asking the coach.
