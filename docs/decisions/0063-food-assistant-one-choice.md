# 0063: Food Assistant, one Food choice per person

Date: 2026-12-25. Changes the console and the invitation of 0057 and 0060.

## Decision

- Everyone has one Food choice: off, **Food Assistant** (the app answers, two coaches read) or **1:1 coaching** (one coach leads and reads). It is in Members and decides whether the Food tab is there. No separate list of invited people and no limit on places.
- A change of version keeps the entries and removes the old OK, the last coach's goal and notes, and special number settings. New readers see nothing until the person agrees; the start screen says that they will also see the old entries. A safety hold, or an assistant a coach switched off, stays.
- One Food page: People, Suggestions, Settings.
- A challenge can have Food Assistant as a whole. The switch starts off. On, everyone in it gets the tab and a card on Today, and so does whoever joins later, the first time they open the app. Nothing is collected or spent before they agree. Coaches, 1:1 clients and people turned off by hand are left alone.
- AI spending is forecast from the last seven days, with warnings a week ahead, at 80% and at the limit, for both versions, and a warning about anyone at 80% of the limit per person.

## Why

- Two pages and two switches for one feature were confusing, and someone who once had the private version could never get the members' version.
- A tab that is already there gets tried more than a card that can be dismissed, and January is the time to learn.
- An assistant that stops in the middle of the month costs more than the AI does, so the coach has to know early.

## What we gave up

- People no longer choose whether the tab is there; a coach can turn it off for one person.
- The forecast is only a pace. When many people start at once it runs low for the first days.
- Selling Food Assistant is not in here. A purchase can set the same choice later.
