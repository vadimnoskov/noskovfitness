# 0055. Food Journal Companion, Beta

- Date: 2026-12-24
- Status: Accepted (Beta for about a month, then pricing and features are decided)
- Decided by: Vadim (coach-led first; no numbers in the first week, then the client's choice; no calorie target; weight; plain on/off switches; alerts to the client's own coach; "make sure this doesn't affect our existing January challenge Beta clients")

## Decision

- **A premium feature a coach switches on per client.** Nothing exists for a person until then: no row in `companion_settings` means the app is exactly as before. Workouts can be switched off for a client the same way.
- **One designated coach reads a journal, nobody else.** The client agrees to that coach by name. A new coach reads nothing until the client agrees again. A head coach sees switches, counts and cost for everyone, never words, alerts or that a journal is on hold.
- **The entry is saved first; Claude reads it after.** Nothing someone writes waits for AI or is lost with it.
- **Claude reads, our code decides.** Claude names the foods, a portion range, one optional question and a short reply (since decision 0059: no remarks about food). Code looks up food values (their label or usual food, USDA, then Claude's guess, marked as such), adds the ranges, decides what the client may see, checks every reply, and limits questions (one per entry, three a day) and requests (40 per client a day).
- **Numbers:** none for the client in the first week, then they choose protein and fiber; the coach can change it. Calories only if the coach shows them. The coach always sees every estimate, as a range.
- **Safety:** words that mean danger are found by code before Claude, in English and Russian, and Claude flags what the words miss. The client gets a fixed message, the designated coach an email (who and how soon, not why) and a card in Needs you. Self-harm, eating disorder, restriction and very low intake also quiet the Companion until the coach has looked and starts it again. An eating disorder now or before, or under 19: the coach talks with them before the journal opens.
- **Coach-led:** the call sheet (patterns with evidence, ideas, questions) goes to the coach only. Nothing in it reaches the client until the coach sends it.
- **Evening email** only on days with nothing written, never after the third one without an answer, and the client can turn it off.
- **Everything is logged**, with the tokens and price of each request. A monthly spending limit (default $75) stops Claude, not the journal.
- **Claude Opus 5.6** to start; Sonnet 5.6 is one setting away, and any entry can be read by both for comparison.

## Why

People stop food journals because of the work and the judgment. A line or a photo is enough here, and what changes someone is the talk with their coach, so the AI prepares that talk instead of replacing it. Calorie totals from descriptions are too rough to show as a fact, and people fix on them; the weight trend and the conversation matter more.

## What we gave up

- Lock-screen reminders (they need the store app); email for now.
- Weights in the journal are kept apart from the older measurements, which other coaches can see.
- Photos are stored in the database, not in the public media store. Good for a Beta; a private store is needed before many clients.
- Alerts are not watched around the clock, and the app says so.
- Anthropic keeps requests to these models for up to 30 days. The first screen says that Claude reads entries and photos; names and emails are not sent.
