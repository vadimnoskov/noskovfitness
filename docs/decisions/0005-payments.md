# 0005. Sell on the website with Stripe

- Date: 2026-12-12
- Status: Accepted
- Decided by: Vadim
- Source: [decisions and build plan doc](https://claude.ai/artifact/XqFEup6kr8orxfTEsPBR9W)

## Decision

Members sign up and pay on the website with Stripe subscriptions and cancel themselves in Stripe's customer portal. The app is a free download where members log in.

## Why

Avoids the 15 to 30% in-app purchase cut in the US, where apps may link to web checkout. Recheck Apple's rules before store launch; outside the US in-app purchase may be needed later.
