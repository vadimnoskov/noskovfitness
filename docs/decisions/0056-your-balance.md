# 0056. "Your balance": a food graph without numbers

- Date: 2026-12-24
- Status: Accepted, part of the Food Journal Beta (decision 0055)
- Decided by: Vadim (no numbers for the client; amber, green and blue with a cream middle as the client's choice; color from the first day, a line after about a week, because in 20 years of coaching almost nobody keeps logging for weeks without seeing anything; goal band set by the coach; shown to the client by default, with "only the coach" as an option; the tab is called Food / Еда)

## Decision

- **A picture instead of calories.** Warm = eating more than you use, middle = even, blue = less. The phone gets positions from -1 to 1, never calories. The coach sees the same graph with the calories.
- **What someone uses is measured in their own logged calories:** the average of their full days minus what the weight trend says was stored or used (7,700 kcal per kg), over the last six weeks. Someone who always writes down a fifth too little gets a lower number on both sides, so it cancels out.
- **Only full days count:** "That's everything I ate today" is ticked and every entry was read. Other days are gaps, never "ate less". A point of the line is the average of at least 3 full days in the last 7.
- **Color is earned by taking part.** Every full day and every weigh-in adds some, from the first one, and shows at once. Until there is a line, the dots mark days in the middle of the graph and the page says it's too early to tell a side. After 7 full days and 5 weigh-ins (`BALANCE_NEEDS`) the colors are clear and the line starts.
- **The line starts near "about even" and moves as the weigh-ins earn it.** The weight trend is believed only as far as it stands out from its own noise (shrunk toward zero, with 300 a day as the usual distance from even).
- **Three steps in words.** "Your pattern so far" (higher and lower than their usual, no side and no goal band), from about week three "probably", around week six plainly. The server doesn't send the side or the goal before the second step.
- **Missing days only fade it,** slowly and never to grey, and nothing starts over. About 4 full days and 3 weigh-ins a week keep it going.
- **"That's everything I ate today" is one tap on the Food screen,** not inside the evening questions.
- **The line goes up to yesterday only,** so it changes once a morning and never reacts to a meal.
- **The low side has a floor** (about 500 a day under). Eating less and less is never drawn as going further.
- **It rests** while a safety alert or hold is open, and is never shown when pregnant or breastfeeding, or with an eating disorder now or before. The coach still sees it, with the reason.
- **The first screen names the weight** as something Claude gets (it always went into the call sheet). `CONSENT_VERSION` is 2, so whoever agreed before reads it and agrees again.

## How sure is it

Tried on made-up people with ordinary water swings and a true difference of 300 a day. For someone who logs 9 days in 10 and weighs in 5 mornings a week:

| Day | Right zone | Opposite zone | What the words say |
| --- | --- | --- | --- |
| 10 | 23% | 10% | pattern only, no side |
| 14 | 40% | 9% | pattern only, no side |
| 21 | 59% | 6% | "probably" |
| 28 | 71% | 3% | "probably" |
| 42 | 84% | 1% | plainly |

With 4 full days and 3 weigh-ins a week it takes about a week longer (42 days: about 74% right, 3% opposite). The rest shows as "about even". The raw weight trend on day 8 would have named the wrong side about 3 times in 10, which is why the first weeks show no side. The coach's maintenance range held at least nine times in ten throughout. Real people log less evenly.

## What we gave up

- The first two or three weeks show a pattern, not an answer, and the screen says so.
- A client can't change the health answers later; the coach can set the graph to "only you".
