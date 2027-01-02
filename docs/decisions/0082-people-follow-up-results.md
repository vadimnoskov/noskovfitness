# 0082. People, Follow up and Results

- Date: 2027-01-02
- Status: Accepted
- Decided by: Vadim (the plan: four screens under Grow; bring in the fuller GoHighLevel list without unsubscribed, bounced, spam complaints, invalid and duplicates; gym software spreadsheets too).

## Decision

- **One person, one record.** The same email is the same person. Someone from an old list who joins becomes that member by themselves, with the history from before. Where a person is (Trying it, Paying, Left) comes from what they did, never from a label.
- **Bringing in a list** reads a CSV file in the browser and shows a summary before anything is saved. Only rows with an email come in. Left out: anyone who said no to emails or whose address stopped working, addresses that can't be real, and mail companies that don't exist. A list can be undone; people who already got an email from us or have a note stay.
- **"Never email them"** is a kind of list too: unsubscribed, bounced and spam exports go in first. No later list can bring those addresses back. Removing a person keeps only their address, for the same reason.
- **Olga's current clients** are their own kind, and are not in emails to everyone.
- **Amazon's notices** about dead addresses and spam complaints end our emails to them for good. Only signed notices from our own topic count.
- **Follow up** has one place per person with one reason: planned by a coach, hasn't got in, hasn't trained, went quiet (5 days), clicked an email but hasn't joined, left. They leave it by themselves when that changes. Done hides them for two weeks, Later for three days. A message starts from a draft in their language and goes out only when a coach presses Send.
- **Results** counts people by the month they signed up in and where they are now, by source and by email. An email gets a sign-up when the person joined within two weeks of it.
- People without an email are not brought in: we don't send texts yet.

## Why

The app knows who got in, trained and pays, so nobody has to keep a list up to date. Deleting an account also deletes what an old list said about that person.
