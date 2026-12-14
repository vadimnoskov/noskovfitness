# 0024. Olga's demo clips as small MP4s on Cloudflare R2

- Date: 2026-12-14
- Status: Accepted
- Decided by: Vadim
- Source: project thread (hosting choice for the 87+ demo clips)

## Decision

Olga's movement demos (92 short clips in the Drive folder "demo videos", about 1.6 GB of iPhone .mov) are shrunk to small silent MP4s (H.264, longest side 960 px, 30 fps, about 0.3–1 MB each) plus a JPEG still, and served from a Cloudflare R2 bucket (`noskov-media`, keys `demos/<slug>.mp4` and `demos/<slug>.jpg`).

`scripts/src/demo-clips.ts` downloads, converts and uploads them; `lib/fitness-core/src/media/demos.ts` lists each clip and the catalog movement it shows. The API adds `demos` to each workout on Today and on workout pages when `MEDIA_BASE_URL` is set; the phone app shows them as "See how" stills that open a looping player.

## Why

Demo clips are short loops, so they don't need adaptive streaming. R2's free tier (10 GB stored, no charge for viewing) covers them, against about $5–10 a month for Cloudflare Stream. Plain MP4s also play on every phone and in the web build.

## What we gave up

Adaptive quality on slow connections, and view analytics. Long follow-along videos (later) should go to Cloudflare Stream, which does both.

## Matching clips to workouts

Each clip has one catalog movement key, or none (second takes, and movements the catalog doesn't have yet: bird dog, dead bug, glute bridge, high knees, butt kicks, flutter kicks, clean and press). A workout movement uses the clip with the same key. If there isn't one, it tries the same movement without single-arm or double-arm, then the nearest implement (a dumbbell clip for a kettlebell or barbell version, Olga's own clip for a dumbbell version). Position and variant never change, so a goblet lunge clip never shows for a front-rack lunge, and a deadlift clip never shows for an RDL. To pick a different take, the coach changes its key in `demos.ts`.
