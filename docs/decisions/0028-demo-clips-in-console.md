# 0028. Demo clips are managed in the console

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim ("this is where we can add new videos as well or replace/update existing ones; the console backend will make it the appropriate size and upload to R2")
- Source: project thread, while building the console's Workouts screen.

## Decision

The console's **Workouts** screen has a **Demo clips** tab. The live list of clips moves from code to the database (`demo_clips`). It is seeded once from the built-in 92 (`fitness-core` `media/demos.ts`). After that, the console's changes win, and the seed never undoes a re-link or a hide.

- **Adding or replacing a clip (head coach).** The browser uploads the original video straight to R2 (`uploads/<id>`) through a signed link that is valid for 15 minutes. The server then fetches it, shrinks it with the ffmpeg that ships with the app (`@ffmpeg-installer/ffmpeg`) using the same settings as `scripts/src/demo-clips.ts`, and writes `demos/<name>.mp4` and `.jpg`. It then deletes the original.
- **New name for a new take.** A replaced take gets a new file name. Phones and browsers keep clip files for a year, so reusing the old name would keep showing the old take.
- **One clip per movement.** Linking a clip to a movement takes that movement off whichever clip showed it before.
- **Hiding** takes a clip off every workout. The file stays in storage.
- **Missing clips.** The tab lists movements in the next two weeks' plans, across every program, that have no clip. Run, row, bike, ski and swim are left out.
- **Phones** read the list from memory. It refreshes every minute, and right after each change.

API: `GET /api/fitness/coach-demos`, `POST /api/fitness/coach-demos/upload-link`, `POST /api/fitness/coach-demos/action`. New table: `demo_clips`.

Setup:
- The R2 bucket needs a CORS rule that allows `PUT` from the app's sites.
- The API needs the same R2 secrets and `MEDIA_BASE_URL` as the clip script.
- `R2_ENDPOINT` and `FFMPEG_PATH` are optional overrides, for testing only.

## Why

Vadim wants to add and swap Olga's clips without asking for a code change.

The published app on Replit (autoscale) accepts requests of about 32 MB at most, and phone videos are often bigger. Sending the video from the browser straight to R2 avoids that limit.

The Replit workspace has ffmpeg, but the published app may not, so ffmpeg ships as an npm package.

Conversion runs inside the request so the server keeps its CPU while it works. It takes up to about a minute.
