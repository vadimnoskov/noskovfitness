# 0065: Food Assistant is for adults

Date: 2026-12-25. Adds to 0057 and 0063. Workouts and 1:1 coaching don't change.

## Decision

- Food Assistant is for people 18 and older.
- A birth date that says someone is under 18 decides: no Food tab, no card on Today, not with a whole challenge either, and a coach can't turn it on. On the 18th birthday it opens.
- When we don't know (no birth date, or only a birth year in the year someone turns 18), Food Assistant asks "Are you 18 or older?" before anything else. Nobody else sees the question.
- After a no, we keep only that no. The tab goes away after "Got it". "I answered by mistake" asks again, and so does a coach who turns Food Assistant on again.
- People who started earlier and whose age we don't know get that one question, then go on where they were. After a no, nothing is deleted.
- An 18-year-old starts like everyone else; before, everyone under 19 waited for a talk. In 1:1 coaching that talk stays.

## Why

It works with weight and eating, and it answers by itself. For someone growing, a person should lead. The Terms already say 18, but sign-up doesn't ask for the age, so the old check did nothing for most members.

## What we gave up

- It is an honest answer, not proof of age.
- One more tap for adults whose birth date we don't have.
