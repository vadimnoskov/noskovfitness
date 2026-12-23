/**
 * The movements the Level 2 Training Guide's Programming Analysis Worksheet lists by name (p. 64). The planner leans
 * towards the ones that have not come up for a while, and the Balance screen counts them (decision 0052).
 */
import { refOfKey, type MovementRef } from '../movements/resolver';

export interface WorksheetRow { id: string; name: string; group: 'G' | 'W' | 'M'; family: string; implement?: string; variant?: string }
const row = (group: WorksheetRow['group'], id: string, name: string, family = id, more: Partial<WorksheetRow> = {}): WorksheetRow => ({ id, name, group, family, ...more });

export const WORKSHEET: WorksheetRow[] = [
  row('G', 'air-squat', 'Air Squat'), row('G', 'box-jump', 'Box Jump'), row('G', 'burpee', 'Burpee'), row('G', 'ring-dip', 'Ring Dip', 'dip', { implement: 'rings' }),
  row('G', 'ghd-sit-up', 'GHD Sit-up', 'sit-up', { variant: 'ghd' }), row('G', 'hip-extension', 'Back Extension'), row('G', 'hspu', 'Handstand Push-up'),
  row('G', 'toes-to-bar', 'Toes-to-bar'), row('G', 'muscle-up', 'Muscle-up'), row('G', 'pull-up', 'Pull-up'), row('G', 'push-up', 'Push-up'), row('G', 'sit-up', 'Sit-up'),
  row('G', 'rope-climb', 'Rope Climb'), row('G', 'pistol', 'Pistol'),
  row('W', 'back-squat', 'Back Squat'), row('W', 'clean', 'Clean'), row('W', 'deadlift', 'Deadlift'), row('W', 'front-squat', 'Front Squat'), row('W', 'kb-swing', 'Kettlebell Swing'),
  row('W', 'overhead-squat', 'Overhead Squat'), row('W', 'press', 'Strict Press'), row('W', 'jerk', 'Jerk'), row('W', 'push-press', 'Push Press'), row('W', 'sdhp', 'Sumo Deadlift High Pull'),
  row('W', 'snatch', 'Snatch'), row('W', 'thruster', 'Thruster'), row('W', 'wall-ball', 'Wall Ball'), row('W', 'lunge', 'Lunge'),
  row('M', 'double-under', 'Double-under', 'jump-rope', { variant: 'double-under' }), row('M', 'row', 'Row'), row('M', 'run', 'Run'),
];

/** What a movement gives when the reference leaves its usual implement out. */
const USUAL: Record<string, string> = { dip: 'rings' };

/** The worksheet rows a movement ticks. A clean and jerk ticks both; a GHD sit-up is not a sit-up. */
export function worksheetRows(m: MovementRef): WorksheetRow[] {
  const families = m.family === 'clean-and-jerk' ? ['clean', 'jerk'] : [m.family];
  const fits = (r: WorksheetRow) => families.includes(r.family) && (!r.implement || (m.implement ?? USUAL[m.family]) === r.implement) && (!r.variant || m.variant === r.variant);
  const hits = WORKSHEET.filter(fits), special = hits.filter((r) => r.implement || r.variant);
  return special.length ? special : hits;
}

/** The same from a movement key ("sit-up|implement=ghd"). */
export const worksheetRowsOfKey = (key: string): WorksheetRow[] => worksheetRows(refOfKey(key));
