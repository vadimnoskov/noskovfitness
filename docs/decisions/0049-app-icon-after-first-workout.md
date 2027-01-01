# 0049. App icon offered after the first workout, not at sign-up

- Date: 2026-12-22
- Status: Accepted; the offer after the first workout is replaced by the banner of decision 0079
- Decided by: Vadim ("simply remove this 'You're in' screen … whenever they are done with their first workout, present them with the screen 'Nice work! Want an app icon on your phone's home screen?' … Build it just the way it looks in this mockup"), after Olga got stuck on "You're in" testing the group link.

## Decision

- **No "You're in" step in sign-up.** Email code → first-run questions → Today. Stripe Checkout still returns to /app/welcome, which now goes straight on into the app when signed in (signed out it says "You're in" with Sign in).
- **After the first workout someone logs** in a phone's browser, Today shows a sheet: "Nice work! Want an app icon on your phone's Home Screen?" with **Show me how** and **Not now**. Not now hides it for a week; Show me how (or opening the how-to screen any way) ends it for good. Kept on the phone (browser storage), not on the server.
- **How-to screen** (/home-icon): iPhone | Android switch, picked from the phone; 2 steps with a picture of each button ("No Share button? Tap these three lines next to the web address first" for the newer Safari layout); step 2 shows the real Home Screen icon and says they sign in once more with a code (the icon keeps its own sign-in on iPhone); Close top and bottom.
- **Profile** has an "App icon on your phone" card with Show me how, for anyone who tapped Not now.
- **Never shown** in the app opened from the icon, on a computer, or in the store builds.

## Why

Sign-up asked for the hardest step before anyone had trained once, and its text was written for the older Safari layout (Share in the bottom bar). The link alone works fine for the challenge; the icon is a nice-to-have that's easier to say yes to after a good first workout. Mockups: https://claude.ai/artifact/2ZdLFi7hbzMtsmC7ZvVZW8
