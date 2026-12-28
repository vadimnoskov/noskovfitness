# 0073. Where members came from

- Date: 2026-12-27
- Status: Accepted
- Decided by: Vadim (asked to tell website sign-ups from the WhatsApp group's, and for totals that follow the filter)

## Decision

- Members shows how each person came in, read from the invite they joined with. Nothing new is stored, so it covers people who joined earlier.
  - "WhatsApp group": the challenge's no-card link.
  - "Website": the challenge's own link, which the website's buttons use. Someone who got that same link another way counts as Website too.
  - "Invited by ...": a member's own invite.
  - "Link: ...": another link made in Invite links, by its label.
  - Nothing: added by a coach.
- The totals at the top of Members count the people the chosen filter shows.
- The server refuses a sign-up without a last name (0072 let older apps through).

If the website stops using a challenge's link, give its new link a label and point this rule at it.
