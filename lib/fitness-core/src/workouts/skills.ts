/**
 * The ten general physical skills (L1, What Is Fitness? Part 1; card def-ten-skills), re-tested quarterly (assess-
 * quarterly). Coach decisions, 2026-11-29:
 *  - each skill has a list of tests in the coach's order of preference; each person gets the first one their location
 *    and ability allow (no rower → the run; no pull-ups yet → Tabata squats …), and the page says why;
 *  - strength is a group: squat, hinge, press and pull, each its own line;
 *  - endurance, stamina, speed, power and strength also show what the results already say (an estimate);
 *  - coordination, agility, balance, accuracy and flexibility (learned by practice, or not visible in results) are the
 *    coach's rating, 1–5, with an optional note of any test.
 * The curve reading's duration bands are the app's choice (the sources give none): 1–2 min (the
 * glycolytic range, L1 Table 3) for speed, stamina 4–12 min, endurance 20–60 min; shown as a share of the person's own best.
 * Power has no curve reading: it is the lift or the jump.
 */
import type { Workout, EquipmentProfile } from '../model/types';
import { checkEquipment } from '../engine/equipment';
import type { PowerPoint } from './work';

export type SkillKey = 'endurance' | 'stamina' | 'strength' | 'flexibility' | 'power' | 'speed' | 'coordination' | 'agility' | 'balance' | 'accuracy';
export interface SkillTest { name: string; /** Movement families the person must already do as prescribed (ability). */ needs?: string[] }
export interface SkillDef { key: SkillKey; name: string; by: 'training' | 'practice' | 'both'; tests: { line?: string; options: SkillTest[] }[]; rated: boolean; band?: [number, number] }

export const SKILLS: SkillDef[] = [
  { key: 'endurance', name: 'Cardiorespiratory endurance', by: 'training', rated: false, band: [20, 60], tests: [{ options: [{ name: 'Row 2 km TT' }, { name: 'Run 1 mi TT' }] }] },
  { key: 'stamina', name: 'Stamina', by: 'training', rated: false, band: [4, 12], tests: [{ options: [{ name: 'Cindy', needs: ['pull-up', 'push-up'] }, { name: 'Tabata Squat' }] }] },
  { key: 'strength', name: 'Strength', by: 'training', rated: false, tests: [
    { line: 'Squat', options: [{ name: 'Back Squat : 5 Rep Max' }] },
    { line: 'Hinge', options: [{ name: 'Deadlift : 1 Rep Max' }] },
    { line: 'Press', options: [{ name: 'Shoulder Press : 1 Rep Max' }, { name: 'Bench Press : 1 Rep Max' }, { name: 'Push-ups : Max Set' }] },
    { line: 'Pull', options: [{ name: 'Strict Pull-ups : Max Set', needs: ['pull-up'] }] },
  ] },
  { key: 'flexibility', name: 'Flexibility', by: 'training', rated: true, tests: [] },
  // Power: the lift or the jump itself (the curve's shortest band is speed's).
  { key: 'power', name: 'Power', by: 'both', rated: false, tests: [{ options: [{ name: 'Power Clean : 1 Rep Max' }, { name: 'Broad Jump : Max Distance' }] }] },
  { key: 'speed', name: 'Speed', by: 'both', rated: false, band: [1, 2], tests: [{ options: [{ name: 'Row 500 m TT' }, { name: 'Run 400 m TT' }] }] },
  { key: 'coordination', name: 'Coordination', by: 'practice', rated: true, tests: [{ options: [{ name: 'Double Unders : Max Set', needs: ['jump-rope'] }] }] },
  { key: 'agility', name: 'Agility', by: 'practice', rated: true, tests: [] },
  { key: 'balance', name: 'Balance', by: 'practice', rated: true, tests: [] },
  { key: 'accuracy', name: 'Accuracy', by: 'practice', rated: true, tests: [] },
];
export const SKILL_RETEST_DAYS = 91;

export interface SkillRating { rating: number; date: string; note?: string }
export interface SkillInput {
  today: string;
  profile?: EquipmentProfile;
  /** Library workouts by name (to check equipment). */
  workouts: Map<string, Workout>;
  /** Last result per workout name: date and score text. */
  last: Map<string, { date: string; text: string }>;
  /** Movement families the person has done as prescribed in the last 2 years. */
  rxFamilies: Set<string>;
  points: PowerPoint[];
  ratings: Partial<Record<SkillKey, SkillRating>>;
  /** The movement check's overhead squat mark, if any (flexibility evidence). */
  screen?: { mark: string; date: string };
}
export interface SkillLine { line?: string; test?: string; why?: string; last?: { date: string; text: string }; due: boolean; dueOn?: string }
export interface SkillRow { key: SkillKey; name: string; by: SkillDef['by']; lines: SkillLine[]; reading?: { recent: number; best: number; pct: number; band: [number, number] }; rating?: SkillRating; rated: boolean; evidence?: string }

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** The first test this person can do here: the equipment exists and they already do the movements it needs. */
function chooseTest(options: SkillTest[], inp: SkillInput): { test?: SkillTest; why?: string } {
  const skipped: string[] = [];
  for (const t of options) {
    const w = inp.workouts.get(t.name);
    if (!w) { skipped.push(`${t.name}: not in the library`); continue; }
    if (inp.profile && !checkEquipment(w, inp.profile, 1).ok) { skipped.push(`${t.name}: not possible at ${inp.profile.name}`); continue; }
    const missing = (t.needs ?? []).filter((f) => !inp.rxFamilies.has(f));
    // Someone who has done the test itself before can repeat it.
    if (missing.length && !inp.last.has(t.name)) { skipped.push(`${t.name}: no prescribed ${missing.join(', ')} in the last 2 years`); continue; }
    return { test: t, ...(skipped.length ? { why: skipped.join('; ') } : {}) };
  }
  return { why: skipped.join('; ') || 'no test' };
}

/** Best power in a duration band: in the last year and ever. */
function bandReading(points: PowerPoint[], band: [number, number], today: string) {
  const inBand = points.filter((p) => p.minutes >= band[0] * 0.9 && p.minutes <= band[1] * 1.1);
  if (!inBand.length) return undefined;
  const from = addDays(today, -365);
  const best = Math.max(...inBand.map((p) => p.power));
  const recentPts = inBand.filter((p) => p.date >= from);
  if (!recentPts.length) return undefined;
  const recent = Math.max(...recentPts.map((p) => p.power));
  return { recent: Math.round(recent), best: Math.round(best), pct: Math.round((recent / best) * 100), band };
}

export function skillRows(inp: SkillInput): SkillRow[] {
  return SKILLS.map((s) => {
    const lines: SkillLine[] = s.tests.map((g) => {
      const { test, why } = chooseTest(g.options, inp);
      const last = test ? inp.last.get(test.name) : undefined;
      const dueOn = last ? addDays(last.date, SKILL_RETEST_DAYS) : undefined;
      return { ...(g.line ? { line: g.line } : {}), ...(test ? { test: test.name } : {}), ...(why ? { why } : {}), ...(last ? { last } : {}),
        due: !!test && (!last || dueOn! <= inp.today), ...(dueOn ? { dueOn } : {}) };
    });
    const reading = s.band ? bandReading(inp.points, s.band, inp.today) : undefined;
    const evidence = s.key === 'flexibility' && inp.screen ? `movement check, overhead squat: ${inp.screen.mark.replace('-', ' ')} (${inp.screen.date})` : undefined;
    return { key: s.key, name: s.name, by: s.by, lines, rated: s.rated, ...(reading ? { reading } : {}), ...(inp.ratings[s.key] ? { rating: inp.ratings[s.key] } : {}), ...(evidence ? { evidence } : {}) };
  });
}
