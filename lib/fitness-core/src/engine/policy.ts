/**
 * Programming policy: every number the engine uses, in one editable object (stored per group in the database).
 * The sections are the ones of the Level 2 guide's analysis worksheet (decision 0052). The guide gives no percentages, so
 * the default targets are our reading of its text: mostly couplets and triplets of 15 minutes or less for time, a heavy
 * day a week, and some of everything else. The coach adjusts them, or takes the measured mix of the published
 * programming (see styleProfile).
 * Heavy lifting days are their own time-domain bucket (one in five days, i.e. weekly on a 5-day week).
 */
export interface ProgrammingPolicy {
  version: number;
  /** How far back (days) the variety picture looks when choosing the next workout. */
  windowDays: number;
  targets: {
    /** Single, couplet, triplet, four or more. */
    movementCount: Record<'1' | '2' | '3' | '4+', number>;
    /** Total work: low under 50 reps or 800 m, high over 200 reps or 3,200 m. */
    volume: Record<'low' | 'medium' | 'high', number>;
    /** 'heavy' = heavy lifting days (sets of 1–5 or a max), counted apart from the metcon time domains. */
    timeDomain: Record<'heavy' | 'short' | 'medium' | 'long' | 'endurance', number>;
    priority: Record<'task' | 'time', number>;
    load: Record<'bodyweight' | 'light' | 'medium' | 'heavy', number>;
    /** Share of movements by modality across the window. */
    modality: Record<'G' | 'W' | 'M', number>;
  };
  weights: { variety: number; freshness: number; weakness: number; benchmark: number; outline: number };
  rules: {
    /** Do not repeat the same workout within this many days (a due benchmark is the exception). */
    noRepeatWorkoutDays: number;
    /** Avoid the same movement family on consecutive days. Not absolute: allowed once per movementExceptionDays. */
    noSameMovementConsecutiveDays: boolean;
    /** Avoid heavy days back to back (L2: "on occasion may be entirely appropriate"): allowed once per heavyExceptionDays. */
    noConsecutiveHeavyDays: boolean;
    /** How often heavy days may fall back to back (days between exceptions). */
    heavyExceptionDays: number;
    /** How often the same movement family may appear on consecutive days (days between exceptions). */
    movementExceptionDays: number;
    /** Minimum days between lift tests (1RM, 3RM…), so most heavy days stay regular heavy work, not max attempts. */
    minDaysBetweenLiftTests: number;
    /** Volume-jump warning: more than this × a person's most reps of a movement in one workout in 12 months. */
    volumeJumpFactor: number;
    /** …and only from this many reps up (half for jumping pull-ups and GHD sit-ups). */
    volumeJumpMinReps: number;
    /** Days without a logged result after which a person is warned to scale volume for two weeks. */
    returnAfterDays: number;
    /** Named benchmarks in a usual week (a week without one is fine)… */
    maxBenchmarksPerWeek: number;
    /** …and how often a week may have one more (days between such weeks; 0 = never). */
    benchmarkExceptionDays: number;
    /** Heavy days the engine looks for each week, and days of only cardio (intervals or one piece). */
    heavyPerWeek: number;
    cardioPerWeek: number;
    /** Most working reps on a heavy day (L2: 7–25 in total; 30 and more near a max is too much). */
    heavyRepsMax: number;
    /** Share (%) of workouts that should be couplets or triplets of 15 minutes or less: the bulk of the programming (L2). */
    shortMixShare: number;
    /** A movement of the guide's worksheet that has not come up for this many days is favoured (0 = off). */
    movementGapDays: number;
    /** Longest workout the engine proposes on a normal day, minutes. */
    maxMinutes: number;
    /** Workouts longer than this (minutes) are rare… */
    longMinutes: number;
    /** …at most one in this many days. */
    longEveryDays: number;
    /** Movements on a fixed-equipment station (e.g. 1 rower) shared by more people than this count as a warning. */
    groupSize: number;
  };
}

export const DEFAULT_POLICY: ProgrammingPolicy = {
  version: 1,
  windowDays: 42,
  targets: {
    movementCount: { '1': 35, '2': 32, '3': 25, '4+': 8 },
    volume: { low: 25, medium: 45, high: 30 },
    timeDomain: { heavy: 20, short: 10, medium: 30, long: 28, endurance: 12 },
    priority: { task: 70, time: 30 },
    load: { bodyweight: 38, light: 17, medium: 20, heavy: 25 },
    modality: { G: 42, W: 38, M: 20 },
  },
  weights: { variety: 50, freshness: 20, weakness: 15, benchmark: 15, outline: 20 },
  rules: { noRepeatWorkoutDays: 180, noSameMovementConsecutiveDays: true, noConsecutiveHeavyDays: true, maxBenchmarksPerWeek: 1, benchmarkExceptionDays: 28, heavyPerWeek: 1, cardioPerWeek: 1, heavyRepsMax: 30, shortMixShare: 45, movementGapDays: 28, maxMinutes: 60, longMinutes: 40, longEveryDays: 90, groupSize: 4, heavyExceptionDays: 28, movementExceptionDays: 28, minDaysBetweenLiftTests: 14, volumeJumpFactor: 2, volumeJumpMinReps: 30, returnAfterDays: 30 },
};

/** Fill any missing fields from the defaults (older saved policies keep working when new settings are added). */
export function withDefaults(p: Partial<ProgrammingPolicy> | null | undefined): ProgrammingPolicy {
  const d = DEFAULT_POLICY;
  if (!p) return structuredClone(d);
  return {
    version: p.version ?? d.version,
    windowDays: p.windowDays ?? d.windowDays,
    targets: migrateTargets(d.targets, p.targets),
    weights: { ...d.weights, ...p.weights },
    rules: migrateRules(d.rules, p.rules),
  };
}

/**
 * Targets saved before decision 0052 counted differently: other time bands, couplets and triplets in one bucket, no
 * volume. Their numbers mean something else now, so such a policy starts from the default targets; its rules stay.
 */
function migrateTargets(d: ProgrammingPolicy['targets'], saved?: Partial<ProgrammingPolicy['targets']>): ProgrammingPolicy['targets'] {
  const t = saved && 'volume' in saved ? saved : {};
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { ...v, ...t[k as keyof typeof t] }])) as unknown as ProgrammingPolicy['targets'];
}

/** Saved policies from before the split had one rareExceptionDays for both rules: it becomes both new settings. */
function migrateRules(d: ProgrammingPolicy['rules'], saved?: Partial<ProgrammingPolicy['rules']> & { rareExceptionDays?: number }) {
  if (!saved) return { ...d };
  const { rareExceptionDays: old, ...rest } = saved;
  return { ...d, ...rest, ...(old !== undefined ? { heavyExceptionDays: rest.heavyExceptionDays ?? old, movementExceptionDays: rest.movementExceptionDays ?? old } : {}) };
}
