# 0045. Workout details on Today: Full, Simple or Off per section

- Date: 2026-12-19
- Status: Accepted
- Decided by: Vadim ("Warm-up, Stimulus and Plan for today … are too extensive and complicated for super majority of people … we need the ability to hide/modify them either per person on the backend console or per program/challenge … let them chose … in the Profile … while defaulting to some options I chose on the backend")
- Source: "Backend / Coaching Console" thread builds the server side and the console. The phone Profile rows and hiding are the "Phone app Build" thread's (decision 0046).

## Decision

Three sections, each at **full**, **simple** or **off**:

| Section | Full | Simple | Off |
|---|---|---|---|
| Warm-up | General, Skill, Specific (plus Complex, Primer, Skill practice when there) | General and Specific only, about 8 minutes at most | not shown |
| Stimulus | intent, checkpoints, when to scale | one line: effort and about how long ("Hard and fast, about 8 to 12 minutes.") | not shown |
| Plan for today (coach notes) | every note | only today's goal: the Target, Aim or Working sets note, else the first note | not shown |

The first match wins:
1. The member's own choice (app Profile, `athletes.detail_prefs.member`).
2. The coach's choice for that person (console Members, `athletes.detail_prefs.coach`).
3. The program's default (console Settings, `groups.detail_defaults`). A challenge has its own program, so it gets its own default.
4. The track's default: Full for the full program. Simple warm-up, Simple stimulus and no plan for Minimal Equipment and challenges.

Each layer can set one section and leave the others to the next layer.

The server trims before sending (`artifacts/api-server/src/fitness/details.ts`). `AppToday.details` and `AppWorkout.details` carry the levels that apply, and the phone hides a section that is off.

API:
- `GET/POST /fitness/app/details`: the member's own choice.
- `GET/POST /fitness/coach-details`: program defaults.
- `GET/POST /fitness/coach-member-details`: the coach's choice for one person.

The Russian version of the one-line stimulus is in fitness-core's `i18n/ru.ts`.

## Why

Most of Olga's audience needs a short warm-up and a plain idea of the effort, not the family's L1/L2 detail. Defaults by program let Vadim set this once for the challenge and Minimal Equipment. The person-level choices keep the detail for the few who want it, or hide more for someone who finds it too much. Trimming on the server keeps the phone simple and keeps both platforms the same.
