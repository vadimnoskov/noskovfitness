# 0060. Food: patterns with two ideas, and messages that don't belong here

- Date: 2026-12-25
- Status: Accepted, to be tried by Vadim and Olga before anyone else gets it
- Decided by: Vadim, with Olga

## Decision

**"Your week" looks for patterns.** A coach keeps a list in Console, Food members. Each pattern has what we see (English, only for the assistant), why it matters (the person reads it, in English and Russian) and ideas in both languages. The order is the priority. On Monday the person reads what went well, what we noticed, why it matters, and chooses one of two ideas or neither.

- Claude returns numbers. Our code takes a pattern only from the list, and only that pattern's own ideas, two at most. Nothing a coach hasn't read can be suggested.
- Our code counts what it can: protein's share of the energy, and whether the balance is where the goal is.
- An idea rests for 3 weeks after it was shown, 8 when the person wanted neither.
- All patterns start switched off. "Write it now" in someone's journal makes the week at once, for testing.

**No question about how someone eats.** "Low-carb", "only meat" or "vegan" often doesn't match what people eat, so the journal decides. Three light ways to tell us what they never eat, all kept in one short text: saying it in the journal, the field after "Neither this week", and Food settings. The allergies field at the start is gone from the members' version.

**An optional goal weight, without a date.** Not one that is low for the height. When it is reached, the goal becomes staying there.

**Messages that don't belong here.** While reading an entry, Claude also says whether it is off topic, rude or inappropriate.

- The person gets fixed, polite words, never Claude's own. Someone who may be struggling is never told off: safety comes first.
- The two readers see the message in Console with three choices: it's fine, a warning (a draft in the person's language, which the coach changes and sends), or the assistant off. Rude and inappropriate messages also send an email, one a day about a person at most, without the words.
- With the assistant off, entries are still saved, words that mean danger still raise an alert, and only a coach can switch it on again. Starting over doesn't.
- Nobody is warned or switched off by the software: Claude can misread a message.
- The same works for private clients, whose own coach sees it.

**The name.** "Food test" is now "Food members": the same food journal, for members without a private coach.

## What we gave up

- With the allergies field gone, an allergy is known only once someone mentions it. Ideas are ordinary foods a coach wrote, and the person chooses; the agreement still says this is not medical advice.
- The earlier list of single ideas is no longer used. Its rows stay in the database.
