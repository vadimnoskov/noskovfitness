# 0079. A banner on Today to put the app on the phone's screen

- Date: 2026-12-31
- Status: Accepted (replaces the sheet after the first workout of decision 0049; sign-up still has no step for it). Changed by 0083: the banner has no "I've already done it", and stays until the app is opened from the icon
- Decided by: Vadim ("perhaps we do need to add a simple button-banner at the top that would lead to steps describing how to do it, and the button "I've already done it" … to get rid of that banner"), after a new member asked where to download the app.

## Decision

- **Banner on top of Today** from the first visit, in a phone's browser: "Put the app on your phone's screen", **Show me how** and **I've already done it**. Looking at the steps doesn't remove it; "I've already done it" does, for good, in that browser. Never in the app opened from the icon, on a computer, or in the store builds.
- **The sheet after the first workout is gone**, so nobody is asked twice. People who answered that sheet see the banner once more: looking at the steps then counted as done.
- **Only the steps for this phone and browser**, one tap per step. Safari keeps Share behind three lines (iOS 27), three dots (iOS 26) or in its bar (before). Button names follow the phone's language, not the app's: many read the app in Russian on a phone set to English.
- **Inside Instagram, Facebook and other apps** the icon can't be added, so the steps first lead to Safari or Chrome. The steps page opens signed out too, so the browser needs no sign-in of its own, only the icon.
- **On Android**, when the browser offers it, one button adds the icon.
- The console's App use page also shows "Says the icon is on their phone".

## Why

Without the icon people lose the link and can't find the way back. Waiting for the first workout was too late: some never get that far.
