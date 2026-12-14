# 0007. Client type is a per-person switch

- Date: 2026-12-12
- Status: Accepted
- Decided by: Vadim
- Source: [decisions and build plan doc](https://claude.ai/artifact/XqFEup6kr8orxfTEsPBR9W)

## Decision

Each person has a client type, separate from their Stripe plan: Member, Coaching (later release), Family and staff. What a person sees follows their client type, plan and any comp.

## Why

Like Trainerize client types: the same app opens more or less depending on the person, without separate apps or plans for every case.
