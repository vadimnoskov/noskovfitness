# 0037. Nearby pods by ZIP code

- Date: 2026-12-16
- Status: Accepted
- Decided by: Vadim (asked for nearby pods by ZIP, 2026-12-16; liked Bolder's ZIP discovery, 2026-12-13). Claude chose "ask to join, coach says yes" to keep decision 0015 (coach-placed pods).

## Decision

- Members can add a US ZIP code (Pod tab when they're in no pod, or Profile → Pods near you). Only coaches see it.
- "Pods near you" lists pods within 50 miles, nearest first: name, how many people ("new pod" when empty), about how far ("about 6 miles", fives past 10), and the pod's town when the coach set a home ZIP. The family pod is never listed; a coach can hide any pod.
- A member asks to join one pod at a time. The coach answers in the console (Pods → Asking to join, also counted on Needs you): Yes places them (out of any other pod, one pod per person), No removes the ask. Any placement answers an open ask.
- A pod's place is its home ZIP if the coach set one, else the middle of its members' ZIPs. People in no pod show their town and the 2 nearest pods in the console, to help hand placement.
- ZIP centers are bundled with the server (`artifacts/api-server/data/us-zips.tsv.gz`, about 42,500 ZIPs from the `zipcodes` npm package, BSD). No map service, no location permission.

## Why

Pods work best when people have something in common, and living near each other is the easiest one: they can meet up. Asking (not joining straight away) keeps Olga and Vadim in charge of who is in each pod, as decision 0015 says. A ZIP code is enough for "about 6 miles" and is far less personal than a phone's location.
