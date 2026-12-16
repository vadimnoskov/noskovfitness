# 0033. Email sign-in codes and invite-only sign-up

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim (email through the Google Workspace mailbox with an app password, 2026-12-15; email codes in Phase 2 per decision 0021; refer-a-friend joins your pod, 2026-12-13)

## Decision

- **Sign-in:** enter an email, get a 6-digit code by email (10 minutes, 5 tries, 5 codes an hour per address), and the phone gets a session token like the password sign-in. Only a hash of the code is kept (`login_codes`). Name and password stays for the family and coaches.
- **Email sending:** Google Workspace SMTP with an app password. Replit Secrets: `SMTP_USER` (the Workspace account), `SMTP_PASS` (its app password; needs 2-Step Verification on), optional `MAIL_FROM` (e.g. `Noskov Fitness <hello@noskovfitness.com>`, an alias of that account). Without them, development shows the code on screen; production says email sign-in isn't on yet. Google's limit (about 2,000 a day) is far above our needs; switch to a sending service only at scale.
- **Sign-up is invite-only** until subscriptions exist. Each member has one link (Profile → Invite a friend, also on the Pod tab); a friend who joins lands on Minimal Equipment (or the inviter's program if that's the home track) and in the inviter's pod (not the private family pod). Coaches make links in the console (Members → Invite links) with a label, program, pod, free days and a number of uses, and can turn links off. New members choose women's or men's standard weights and then get the first-run questions.
- Coaches add or change anyone's email in the member's panel. `athletes.email` is unique and lowercase; `athletes.invited_by` and `joined_at` record the invite.
- Invite links point at `PUBLIC_APP_URL` when set, else the host the request came to: `<host>/app/join?i=CODE`.

## Why

No passwords for members to forget, no new vendor account, and growth through friends into small pods, which is what the community plan is built on. Invite-only keeps the app closed until billing is ready; the invite's free days become the Stripe trial then.
