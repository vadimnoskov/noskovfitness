/** What the log sheet is for: handed over from Today or a workout page when "Log result" is tapped. */
import type { AppDemo, AppLogForm, AppResult, AppResultEdit, LiftSet } from '@workspace/api-zod';

export type LogTarget = { athleteId: string;
  /** The day it is saved on: today for a workout done now, whichever day it was planned for (decision 0078). */
  date: string;
  /** "Already done?" on a past day: the form asks whether it was done today or on this day. */
  askDate?: string; workoutId: string; dayId?: string; title: string; lines: string[]; log: AppLogForm; units: 'lb' | 'kg';
  /** From the workout clock: the time, rounds and round times (Notes) to fill in. */
  prefill?: { timeSec?: number; rounds?: number; notes?: string; loads?: number[]; sets?: LiftSet[] };
  /** Heavy days: the last time they did it ("Last time: 265 lb"), and an empty bar's weight goes by sex. */
  last?: AppResult;
  female?: boolean;
  /** Minutes on a countdown clock (AMRAP, EMOM); none = the clock counts up. */
  countdownMin?: number | null;
  /** Olga's demo clips for the movements ("See how" on the workout clock). */
  demos?: AppDemo[];
  /** The indoor (no running) version of a home-track workout: saved as scaled, not compared with runs. */
  indoor?: boolean;
  /** Editing a saved result (Edit on Today's Done box): the form opens filled in and saves over it. */
  edit?: AppResultEdit & { resultId: string; rx: boolean; completed: boolean } };
let current: LogTarget | null = null;
export const setLogTarget = (t: LogTarget) => { current = t; };
export const logTarget = () => current;

/** The day a result was just saved on, so Today opens there and shows it done. Read once. */
let savedOn: string | null = null;
export const noteSavedOn = (date: string) => { savedOn = date; };
export const takeSavedOn = () => { const d = savedOn; savedOn = null; return d; };
