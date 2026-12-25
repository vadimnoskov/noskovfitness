# 0061. Workout clock v4: ready from the first second, no pause, one demo card, the clip inside the page

- Date: 2026-12-25
- Status: Accepted
- Decided by: Vadim, after using v3 (decision 0058) on his phone and one round of mockups ("Great. Build it.").

## Decision

- **No screen before the clock.** "Let's go" opens the working layout: 0:00 (or the time an AMRAP counts down from), the round badge, and a large orange Start clock button ("10 seconds to get ready") in the place of the movement button. The countdown runs inside that button; a tap cancels it. FIRST UP says what comes first.
- **No pause at all**, and no Start over while the clock runs. Finish early and log stays.
- **The movement button** has no circle in front of "Tap when done"; NEXT is larger.
- **With videos:** one card, for the movement you're on. It opens a screen with the clock and round on top (still running), the clip looping silently in the middle, the movement's name and one button, Back to the timer. No Done button and no X. The clip plays inside the page (`playsInline`): without it an iPhone opens its own full-screen player over the clock.
- **Simple timer:** the whole workout under NEXT, the current movement highlighted, scrolling on its own when it's long. A workout with no clip for any movement shows the same list, so the space isn't empty.
- The rest of 0058 stays: round badge and chips, last round's time, confetti, round times in Notes, the Profile setting, Tabata's own clock.

## Why

The start screen repeated what Today had just shown. Nobody wants to pause a workout, and the button was still in the way. Mockups: https://claude.ai/artifact/H1F5ows5WNnrKNjPN7W8iJ.
