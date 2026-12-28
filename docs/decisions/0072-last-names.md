# 0072. Last names

- Date: 2026-12-27
- Status: Accepted
- Decided by: Vadim ("we need to add Last name for the members, everywhere where appropriate")

## Decision

- First and last name are asked in two fields and kept as one name, "First Last", in the existing column. The first word is the first name.
- Sign-up in the app requires both. The server still accepts one name, so phones with an older version can sign up.
- People who gave only a first name are asked once on Today ("Not now" closes it on that phone). Not the family.
- Coaches see and change names in Members. Members change their own in Profile.
- The whole name shows in the console, the pod and the challenge board. Greetings, emails and mentions keep to the first name.
- Password sign-in takes the full name, or the first name when only one person with a password has it.
