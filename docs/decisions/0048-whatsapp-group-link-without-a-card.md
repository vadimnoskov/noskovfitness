# 0048. WhatsApp group link: no card until February 1

- Date: 2026-12-21
- Status: Accepted (for the group link only; everyone else keeps decision 0041, card at sign-up)
- Decided by: Vadim ("a special link for the whatsapp group … We just need to know in the console that the person came through that link … both email and phone are collected mandatory … the ability to specify the date this link stops working, and we can start with Jan 3")

## Decision

- **One shared link per challenge**, made in the console (Challenges → WhatsApp group link). No cap and no approval. It works through the end of its last day, New York time. The coach can move that day at any time, also after it has passed, and the same link works again; or turn it off.
- **Sign-up** is the same as for everyone (email code), without Stripe. The person joins the challenge, its pod and its program.
- **Phone is required for every new account**, whichever link they used, next to the email. Only coaches see it. People who joined earlier aren't asked.
- **Free until the challenge's "Billing starts on" date** (February 1). Then the app locks until they subscribe, even while `BILLING_REQUIRED` is off. Account and history stay. Never locked while Stripe isn't set up, and a comp still wins.
- **Adding a card early** opens Stripe Checkout with the trial ending on that date, so the first charge is on February 1.
- **Reminders** by email 15, 8 and 3 days before (January 17, 24 and 29), from 9 AM New York time, in the person's app language; Today shows a card with the same button for those last two weeks. Nobody who has or had a subscription, or a comp, gets them.
- **Someone who already has an account** and opens the link gets the same terms, unless they already subscribe or never pay (family, coaches, added by a coach).
- **Friends** invited by a group member use the member's own link, which asks for a card as before.
- **Language:** a new account keeps the language the sign-up screens were shown in (the phone's), instead of always English.

## How

`invites.no_card` and `invites.expires_on`; `athletes.offer_code`, `offer_at` and `phone`; `offer_reminders` (one row per reminder sent). Reminders are checked every half hour and on requests (`fitness/offer-reminders.ts`), because Replit stops an idle server.

## Why

Asking for a card would put off people from a free park group. A shared link can be forwarded; Vadim accepts that for simplicity, and the console shows who came through it.
