import { describe, it, expect } from 'vitest';
import { parsePercentiles, levelOf, workoutLevels, fitnessLevel, imbalances, workoutKey, type LevelResult } from '../src';

// Synthetic tables (made-up numbers; the real tables are the coach's private copy).
const TSV = [
  '# note line',
  ['Fran', 'time', 'm', '2:00', '3:00', '3:30', '4:00', '4:30', '5:00', '6:00', '7:00', '8:00', '9:00'].join('\t'),
  ['Cindy', 'rounds', 'm', '30', '26', '24', '22', '21', '19', '17', '16', '14', '13'].join('\t'),
  ['Back Squat : 1 Rep Max', 'lb', 'm', '500', '420', '390', '350', '340', '310', '290', '265', '235', '220'].join('\t'),
  ['Back Squat : 5 Rep Max', 'lbx5', 'm', '2000', '1800', '1650', '1500', '1450', '1300', '1200', '1150', '1050', '1000'].join('\t'),
  ['Front Squat : 1 Rep Max', 'lb', 'm', '400', '350', '320', '300', '290', '265', '250', '235', '210', '200'].join('\t'),
  ['Overhead Squat : 1 Rep Max', 'lb', 'm', '300', '260', '240', '220', '210', '185', '175', '155', '135', '130'].join('\t'),
  ['Burpees : 100 Reps for Time', 'time', 'm', '4:00', '5:00', '5:20', '6:00', '6:10', '6:50', '7:20', '7:50', '9:00', '9:20'].join('\t'),
  ['Bad row', 'time', 'm', '1:00'].join('\t'),
].join('\n');
const tables = parsePercentiles(TSV);
const R = (name: string, score: LevelResult['score'], date = '2030-06-01', asPrescribed = true): LevelResult => ({ name, score, date, completed: true, asPrescribed });

describe('percentile tables', () => {
  it('reads rows, times in seconds, and skips bad lines', () => {
    expect(tables).toHaveLength(7);
    expect(tables[0]!.values.slice(0, 2)).toEqual([120, 180]);
  });

  it('interpolates levels and never guesses below the 20th', () => {
    const fran = tables[0]!;
    expect(levelOf(fran, 110)).toBe(99);
    expect(levelOf(fran, 180)).toBe(95);
    expect(levelOf(fran, 270)).toBe(75);
    expect(levelOf(fran, 330)).toBe(55); // halfway between 5:00 (60th) and 6:00 (50th)
    expect(levelOf(fran, 600)).toBeUndefined();
  });

  it('matches benchmark spellings', () => {
    expect(workoutKey('100 Burpees')).toBe(workoutKey('Burpees : 100 Reps for Time'));
  });
});

describe('workout levels, fitness level and imbalances', () => {
  const results = [
    R('Fran', { timeSec: 240 }), R('Fran', { timeSec: 200 }, '2029-01-01'), // the older one is outside the year
    R('Fran', { timeSec: 150 }, '2030-05-01', false), // scaled: not counted
    R('Cindy', { rounds: 21, reps: 15 }),
    R('Back Squat : 5 Rep Max', { loads: [300] }), // 300 × 5 = 1500 → 80
    R('Back Squat : 1 Rep Max', { loads: [290] }), // 50
    R('Front Squat : 1 Rep Max', { loads: [210] }), // 25
  ];
  const levels = workoutLevels(tables, results, 'male', 'lb', '2030-06-30');

  it('uses the best prescribed result of the last year', () => {
    expect(levels.get('Fran')!.level).toBe(80);
    expect(levels.get('Cindy')!.level).toBe(78); // 21.5 rounds with partials
    expect(levels.get('Back Squat : 5 Rep Max')!.level).toBe(80);
  });

  it('converts kg loads', () => {
    const kg = workoutLevels(tables, [R('Back Squat : 1 Rep Max', { loads: [160] })], 'male', 'kg', '2030-06-30');
    expect(kg.get('Back Squat : 1 Rep Max')!.level).toBe(81); // 352.7 lb, just above the 80th (350)
  });

  it('opens a category at 2 results; Fitness Level only when all 8 are open', () => {
    const fl = fitnessLevel(levels, tables);
    const power = fl.categories.find((c) => c.key === 'power')!;
    expect(power.open).toBe(true);
    expect(power.level).toBe(65); // (50 + 80) / 2
    expect(fl.categories.find((c) => c.key === 'light')!.open).toBe(false);
    expect(fl.level).toBeUndefined();
  });

  it('finds a major squat imbalance and lists what is missing', () => {
    const sq = imbalances(levels, tables).find((g) => g.key === 'squats')!;
    expect(sq.members.find((m) => m.name === 'Back squat')!.level).toBe(80); // best of the back squat tests
    expect(sq.spread).toBe(55);
    expect(sq.status).toBe('major');
    expect(sq.lowest).toBe('Front squat');
    expect(sq.missing).toEqual(['Overhead Squat : 1 Rep Max']);
    expect(imbalances(levels, tables).find((g) => g.key === 'rowing')!.status).toBe('not enough');
  });
});

describe('best sets from any lifting workout', () => {
  it('counts a set of 5 against the 5-rep max table and a single against the 1-rep max', () => {
    const sets = (scheme: number[], loads: number[], family = 'back-squat', extra = {}): LevelResult => ({ ...R('Back Squat : 5-5-5', { loads }),
      performed: { id: '', name: 'x', structure: { kind: 'sets', scheme }, movements: [{ movement: { family, ...extra } }], scoreType: 'load' } });
    const lv = workoutLevels(tables, [sets([5, 5, 3, 1], [280, 300, 320, 345])], 'male', 'lb', '2030-06-30');
    expect(lv.get('Back Squat : 5 Rep Max')!.value).toBe(1500); // 300 × 5
    expect(lv.get('Back Squat : 1 Rep Max')!.level).toBe(78); // 345: halfway from 340 (75th) to 350 (80th)
    // A box squat or a dumbbell squat is not the barbell lift.
    expect(workoutLevels(tables, [sets([5], [300], 'back-squat', { variant: 'box' })], 'male', 'lb', '2030-06-30').size).toBe(0);
    expect(workoutLevels(tables, [sets([5], [300], 'back-squat', { implement: 'dumbbell' })], 'male', 'lb', '2030-06-30').size).toBe(0);
  });
});
