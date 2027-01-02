# 0084. Sign-in codes forgive more

- Date: 2027-01-02
- Status: Accepted (changes the codes of decision 0033 and the "needs a hand" rule of 0075)
- Decided by: Vadim, after a new member showed four failed tries while signing up.

## Decision

- **Every code works for its 10 minutes.** Asking for another one no longer stops the earlier one. All are gone once the person is in.
- **Only a wrong code is a try.** Five per code asked for, as before. A name or phone number to correct is answered first and counts toward no limit.
- **"We sent a new code. Check your email."** shows after asking for another one.
- **Console, App use:** failed tries ask for a hand only until the person gets in. The two-week count stays in its column.

## Why

Two codes a minute apart arrive late or out of order, and people type the first one they see. A mistyped phone number could use up the tries, so the right code was refused.

What we gave up: with several codes alive, a guess has a few more chances (at most 5 in a million instead of 1). The limits on tries, codes per hour and attempts per email stay.
