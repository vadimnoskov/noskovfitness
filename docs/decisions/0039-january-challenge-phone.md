# 0039. January challenge in the phone app

- Date: 2026-12-17
- Status: Accepted, built (part 1: invite and web speed, PR 43; part 2: challenge screens and sign-up, against the console thread's challenge API, decision 0041)
- Decided by: Vadim and Olga (2026-12-16; spec /mnt/project-files/challenge/january-challenge-spec.md, mockups https://claude.ai/artifact/Ft6kFU98xqinPZYAsPMgPQ)

## Decision

- **Invite a friend** is prominent, with the copy Vadim and Olga chose: "Training is more fun together. You both get a month free." (RU «Вместе веселее! Позови друзей — вам обоим месяц бесплатно», which works for any friend, not only women). It shows as a card once, right after someone new joins with an invite link (until they open it or tap Later), as an orange "+ Invite" button at the top right of Pod, and as a card at the top of Profile. It doesn't stay on Today.
- The invite screen sends the link on **WhatsApp** first (wa.me, which opens the app on a phone and WhatsApp Web in a browser). After logging a result, "Share to WhatsApp" tells friends.
- **The web version refreshes by itself:** each tab reloads when it comes into view, when the browser tab or app comes back to the front, and every 4 minutes while open. If it's left open overnight, Today moves to the new day. Today shows the last answer at once while the new one loads. A tab left open also picks up a newly published version (added 2026-12-17): on coming back to the front and every 10 minutes it compares the main script's file name with the server's app page and reloads, but not on the log, workout clock, sign-up or sign-in screens.
- **Faster web start:** the web server sends text files and fonts gzipped (the main script drops from 1.1 MB to 0.3 MB), and the web version draws at once and swaps the fonts in when they arrive.
- Part 2: the Today challenge card (X of 12, 4 Sunday-first weeks of 3 dots, a countdown before Jan 3), the next challenge workout instead of the date's, "Done for the week! Want an extra workout?", the challenge board in Pod, the count after logging, and the web sign-up pages (landing, "$0 today", Stripe Checkout, "You're in" with install choices). The welcome page shows "Add to Home Screen" steps until EXPO_PUBLIC_IOS_APP_URL / EXPO_PUBLIC_ANDROID_APP_URL are set, then store buttons. Pod puts the board first and folds the chat, because during the challenge the count is what people come for.

## Why

The challenge grows through friends inviting friends, and the group lives on WhatsApp. Many people will use the web version first, before the store apps are approved.
