# 0081. Our own emails, written and sent from the console

- Date: 2027-01-01
- Status: Accepted
- Decided by: Vadim ("I want to build it all asap"; the plan: our own system instead of GoHighLevel, simple over complete, Amazon for sending, the welcome series in the first release).

## Decision

- **A new group "Grow" in the console**, starting with Emails. People, Follow up and Results come next. Head coaches only.
- **An email goes to one list on one day.** The list is all members or one challenge, and everyone on it or only those who have been in the app, haven't got in yet, have a card on file, or don't. Who is on it is worked out when it goes out, so people who join later get the emails still to come. Coaches, the family, anyone under 18, archived people and anyone who unsubscribed are never on it. A deleted challenge is an empty list, never everybody.
- **Nothing goes out by itself.** A coach schedules each email and confirms the number of people. If the list changed meanwhile, the console asks again. A scheduled email can't be edited until it is taken off the schedule.
- **Never twice, never late.** Each person's row is written before their email leaves. An email that is more than six hours late isn't sent and says so. A refused one is tried three times.
- **The welcome series for January** (eight emails, English and Russian) is added once, as drafts for 9 AM Eastern on their days.
- **The footer** always has our postal address and Unsubscribe. Unsubscribing takes one button, also Gmail's own, and lasts. It doesn't stop sign-in codes or notices about the membership, which are not marketing.
- **Results are what people did:** clicked, opened the app within three days, trained within three days. No hidden picture that reports opens: mail programs open it by themselves, so the number would be wrong, and we don't need to watch people read.
- **Sending:** Amazon SES once its four `MARKETING_…` secrets are set. Until then the app's own mailbox sends, to 200 people at most, so a big list can't hurt the mailbox that sends sign-in codes. Answers go to Olga.

## Why

GoHighLevel costs more, is hard to learn, and doesn't know who logged in or trained. We do. The cost is that we look after delivery ourselves, which is why bigger lists wait for Amazon and for handling its bounce and complaint notices.
