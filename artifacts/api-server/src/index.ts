import app from "./app";
import { logger } from "./lib/logger";
import { tagsAreStale, refreshDerivedTags, rereadIntervalWorkouts } from "@workspace/fitness-db";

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

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Stored tags are derived data; recompute them once when the derivation has changed (e.g. heavy days as their own category).
  rereadIntervalWorkouts()
    .then((n) => { if (n) logger.info({ changed: n }, "Re-read interval workouts"); })
    .then(() => tagsAreStale())
    .then(async (stale) => { if (stale) logger.info({ changed: await refreshDerivedTags() }, "Refreshed derived tags"); })
    .catch((e) => logger.error({ err: e }, "Tag refresh failed"));
});
