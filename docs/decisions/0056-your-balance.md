# 0056. "Your balance": a food graph without numbers

- Date: 2026-12-24
- Status: Accepted, part of the Food Journal Beta (decision 0055)
- Decided by: Vadim (no numbers for the client; amber, green and blue with a cream middle as the client's choice; grey until there is enough data; goal band set by the coach; shown to the client by default, with "only the coach" as an option; the tab is called Food / Еда)

## Decision

- **A picture instead of calories.** Warm = eating more than you use, middle = even, blue = less. The phone gets positions from -1 to 1, never calories. The coach sees the same graph with the calories.
- **What someone uses is measured in their own logged calories:** the average of their full days minus what the weight trend says was stored or used (7,700 kcal per kg), over the last six weeks. Someone who always writes down a fifth too little gets a lower number on both sides, so it cancels out.
- **Only full days count:** "That's everything I ate today" is ticked and every entry was read. Other days are gaps, never "ate less". A point of the line is the average of at least 4 full days in the last 7.
- **Grey first.** Colors start at 18 full days and 12 weigh-ins over 3 weeks, and grow to full at about 6 weeks. They fade when full days or weigh-ins stop.
- **Up to yesterday only,** so it changes once a morning and never reacts to a meal.
- **The low side has a floor** (about 500 a day under). Eating less and less is never drawn as going further.
- **It rests** while a safety alert or hold is open, and is never shown when pregnant or breastfeeding, or with an eating disorder now or before. The coach still sees it, with the reason.
- **The first screen names the weight** as something Claude gets (it always went into the call sheet). `CONSENT_VERSION` is 2, so whoever agreed before reads it and agrees again.

## How sure is it

Tried on made-up people with ordinary water swings, 85% full days and five weigh-ins a week. With a real difference of 300 a day, the zone was right about 3 times in 4 at three weeks and 5 in 6 at six; the opposite zone came up 3 to 5% of the time at three weeks (about 10% with monthly swings) and about 1% at six. The range for maintenance held about nine times in ten at six weeks. Real people log less evenly, so the words say "probably" until the colors are nearly full.

## What we gave up

- No answer in the first three weeks, on purpose.
- A client can't change the health answers later; the coach can set the graph to "only you".
