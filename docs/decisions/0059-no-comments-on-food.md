# 0059. Food: no comments on what people eat

- Date: 2026-12-25
- Status: Accepted
- Decided by: Vadim ("All of these need to be removed and the guardrails put in place to not make any comments like these going forward. Only confirmation that may lead to more accurate determination of the total energy quantity.")

## Decision

- **Under an entry with food, the assistant says only what it understood**: the foods and amounts. No remarks about protein, fiber, vitamins, taste or anything else, no praise, no advice.
- **At most one question, and only for the energy estimate**: how much, cooking fat, which kind, what was in a drink, extras. Claude also says what the question is about and how many calories apart the two likely answers are; under 50, or about anything else, our code drops it. Any sentence around the question is dropped too.
- **The code holds the line, not only the prompt.** A reply is kept only when the entry has no food in it and the person asked something ("what can I eat before my workout?"). Everything else Claude writes there is never saved.
- **Older comments are hidden**, for the client and in the console. They stay in the database.
- **An amount someone wrote wins** over what a photo seems to show.
- Fixed safety messages are unchanged.

## Also fixed

From PR 83 (several photos) on, a mistake in one line sent Claude "(only the photo)" instead of what the person wrote. The words were saved, and the check for words that mean danger still ran on them. Entries read in that time are marked once, at the first start with the fix, and read again.

## What we gave up

- A question written together with food in one entry isn't answered.
- "Your week" for the WhatsApp group keeps its short summary; it is about the week, once, not about each meal.
