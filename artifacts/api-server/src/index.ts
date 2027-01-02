import app from "./app";
import { logger } from "./lib/logger";
import { seedDemoClips } from "./fitness/demos";
import { parkForGroupLink } from "./fitness/signin";
import { tick as offerRemindersTick } from "./fitness/offer-reminders";
import { tick as emailsTick } from "./fitness/emails";
import { addWelcomeSeries } from "./fitness/welcome-series";
import { tidy as tidyActivity } from "./fitness/activity";
import { rereadLostWords } from "./fitness/journal-ai";
import { tick as journalTick } from "./fitness/journal-tick";
import { tagsAreStale, refreshDerivedTags, rereadIntervalWorkouts, rereadRepeatedEfforts, rereadUnbrokenAndPace, rereadRoundsWithRest, rereadRestTimes, rereadLiftSets, ensureMinimalProgram, seedLibraryReview, loadMovementCatalog, oneNamePerMovement } from "@workspace/fitness-db";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// The movement catalog comes from the database (decision 0050), before the first request reads or plans a workout. If it
// can't be read (e.g. the table isn't there yet), the server still starts, with the built-in list.
await loadMovementCatalog()
  .then((r) => logger.info(r, "Movement catalog loaded from the database"))
  .catch((e) => logger.error({ err: e }, "Movement catalog could not load; using the built-in list"));
await oneNamePerMovement()
  .then((r) => { if (r.merged || r.workouts || r.clips) logger.info(r, "Movements with two names brought together"); })
  .catch((e) => logger.error({ err: e }, "Movement names could not be brought together"));

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Olga's demo clips: the console's list, seeded from the built-in one (decision 0028).
  seedDemoClips()
    .then((n) => { if (n) logger.info({ added: n }, "Added built-in demo clips"); })
    .catch((e) => logger.error({ err: e }, "Demo clips could not load"));

  // People from the park group's link see the Sunday park workout (once, for those who joined before that was the default).
  parkForGroupLink()
    .then((n) => { if (n) logger.info({ people: n }, "Sunday park workout turned on for the group link's people"); })
    .catch((e) => logger.error({ err: e }, "Sunday park could not be turned on"));

  // Reminders to add a card (decision 0048): also checked on requests, because an idle server is stopped.
  offerRemindersTick();
  setInterval(offerRemindersTick, 30 * 60 * 1000).unref();
  // Emails written in the console (decision 0081). The January welcome series is added once, as drafts.
  addWelcomeSeries()
    .then((n) => { if (n) logger.info({ emails: n }, "Added the January welcome emails as drafts"); })
    .catch((e) => logger.error({ err: e }, "The January welcome emails could not be added"))
    .finally(emailsTick);
  setInterval(emailsTick, 5 * 60 * 1000).unref();
  // App activity (decision 0074): old details go.
  void tidyActivity();
  setInterval(tidyActivity, 24 * 3600 * 1000).unref();
  // Food journal (decision 0055): the evening email, alert emails that failed, entries to read again.
  rereadLostWords()
    .then((n) => { if (n) logger.info({ entries: n }, "Food entries to read again, with their words"); })
    .catch((e) => logger.error({ err: e }, "Food entries could not be marked to read again"))
    .finally(journalTick);
  setInterval(journalTick, 10 * 60 * 1000).unref();

  // Stored tags are derived data; recompute them once when the derivation has changed (e.g. heavy days as their own category).
  rereadIntervalWorkouts()
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read interval workouts"); })
    .then(() => rereadRepeatedEfforts())
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read repeated-effort workouts"); })
    .then(() => rereadUnbrokenAndPace())
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read unbroken sets and pace targets"); })
    .then(() => rereadRoundsWithRest())
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read rounds with rest"); })
    .then(() => rereadRestTimes())
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read rest times between rounds"); })
    .then(() => rereadLiftSets())
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read lifts with their own sets"); })
    // Library review (decision 0040): starting marks once, then text checks for workouts added since.
    .then(() => seedLibraryReview())
    .then((n) => { if (n !== null) logger.info({ reviewed: n }, "Library review: starting marks set"); })
    .then(() => ensureMinimalProgram("family"))
    .then((made) => { if (made) logger.info("Created the Minimal Equipment program (follows the family)"); })
    .then(() => tagsAreStale())
    .then(async (stale) => { if (stale) logger.info({ changed: await refreshDerivedTags() }, "Refreshed derived tags"); })
    .catch((e) => logger.error({ err: e }, "Tag refresh failed"));
});
