# 0065. Security and speed check before the first iPhone build

- Date: 2026-12-25
- Status: Proposed
- Decided by: Vadim asked for the check; the choices below are Claude's

## Decision

- **Failed sign-ins** are counted per account (10 in 15 minutes) and per address (200). Before, 10 in 15 minutes per address; behind Replit's proxy many people can look like one address, so a few people's typos could lock everyone out.
- **Email codes:** a try is counted before the code is compared, so guesses sent at the same moment can't get past five.
- **Photos** (profile, pod, challenge) are stored without the location and camera details a phone writes into them, like food photos already were.
- **Ask Coach:** at most 30 questions a day per person, because each one also asks Claude for a draft.
- **API answers** are compressed, and carry headers against framing and content guessing.
- **Fonts** are imported one weight at a time. The app needs 7 files, not 37.
- **Packages:** nodemailer 11, and fixed versions of cross-spawn and semver.

## Checked, nothing to change

Sessions and passwords (stored only as hashes), who may see and change whose data, Stripe webhook signatures, SQL (always with parameters), secrets in the code and its history, database indexes. With 41,000 results in a test database every phone screen's request took under 30 ms on the server.

## Left as it is

- `pnpm audit` still names css-what, domutils and minimatch. They come with react-native-svg's CSS part, which the app doesn't use, and with Expo's build tools. They go away with those packages' own updates; forcing a new major version could break the build.
- Photos in the pod are at long random addresses that anyone with the exact link can open. Food photos are not: they need a sign-in.
- The counts are kept in memory per server, so a restart clears them.
