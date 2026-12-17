# 0042. Challenge photo on the phone's challenge card

- Date: 2026-12-17
- Status: Accepted
- Decided by: Vadim (option C of the phone thread's preview: a photo strip about 120 px tall across the top of the Today challenge card)
- Source: "Phone app Build" thread asked the "Backend / Coaching Console" thread for the backend and console part. Builds on 0041.

## Decision

- A challenge can have one optional photo (`challenges.photo`, an R2 key). No photo means the card looks as it did before.
- The coach sets it in Console → Challenges, in the challenge's settings card, with **Upload photo** / **Replace photo** / **Remove**.
- The browser shrinks the picked image to at most 1200 px wide and sends it as a JPEG (quality 0.85, usually 100 to 300 KB). It goes through the existing action route (`action: 'photo'`). The server stores it the same way as pod photos and profile pictures: `challenges/<challenge id>-<random>.jpg`, cached for a year.
- Each new photo gets a new file name, and the old file is removed. `removeMedia` may now delete `challenges/` keys too, as well as `avatars/` and `pods/`.
- The phone gets the photo as `AppChallenge.photo` (a full URL or null) on Today, the challenge board and the log response. The console gets `CoachChallenge.photo` and `photosEnabled`.

## Why

Vadim wants a picture of the park group on the card, and wants to change it himself. Shrinking the image in the browser keeps the upload under the API's 2 MB JSON limit and the 3 MB JPEG check without any server-side image library. Removing the old file is safe because, unlike profile pictures, nothing else points at a replaced challenge photo.
