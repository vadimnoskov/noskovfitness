# 0034. Membership and Stripe subscriptions

- Date: 2026-12-15
- Status: Accepted (built in test mode)
- Decided by: Vadim (Stripe web subscriptions with self-serve cancel; founders $19 then $29; 7-day trial, longer for Olga's friends; coach can comp, 2026-12-12)

## Decision

- **Payments on the web:** Stripe Checkout to subscribe and Stripe's customer portal to cancel, change card or see invoices. The app opens those pages and comes back. No in-app purchase (US App Store rules allow linking out to web payment since 2025; re-check before store review).
- **Prices** are found by lookup key and created the first time they're needed: `noskov_founders_monthly` ($19) and `noskov_standard_monthly` ($29), on a product "Noskov Fitness membership". The head coach picks which one new subscriptions use (Settings → Membership price); people keep the price they signed up with. Stripe promotion codes are allowed at checkout.
- **Free days without a card:** a member's free days come from their invite (default 30 for a friend's link, set per coach link; 7 without an invite) and count from joining. Subscribing during free days keeps them as a Stripe trial.
- **Who pays:** the family and coaches never; comped people (coach's choice, with a note) never; people the coach added by hand before billing only if they subscribe. Everyone else after their free days.
- **Locking** happens only with `BILLING_REQUIRED=1`: then people whose free days are over see the Membership screen (Subscribe, Sign out). It's a screen lock in the app, not an API lock.
- **Pause** (decision 0032) pauses billing with `pause_collection` until the pause ends; "I'm back" resumes it.
- Our copy of the subscription (`memberships`) is kept in step by the webhook `POST /api/stripe/webhook` (checkout.session.completed, customer.subscription.created/updated/deleted/paused/resumed).

Replit Secrets: `STRIPE_SECRET_KEY` (sk_test_… until launch), `STRIPE_WEBHOOK_SECRET` (whsec_… from the webhook endpoint in the Stripe dashboard), optional `BILLING_REQUIRED=1`, optional `PUBLIC_APP_URL`.

## Why

Web billing keeps the full price (no 15–30% store cut) and gives a two-tap cancel, which builds trust with a low-ticket audience. Free days without a card lower the barrier for friends of members.
