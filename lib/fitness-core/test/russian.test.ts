import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  toRussian, toRussianTitle, toRussianLine, ruPlural, languageOf, SLOW_TEXT, SLOW_TEXT_RU,
  stimulusFor, suggestWarmUp, warmUpText, toMinimal, toIndoor, coachingNotes, compareResult, individualRx, deriveTags, workoutLines, volumeWarnings,
  type Workout,
} from '../src/index';

/** The whole published library: every sentence the engine writes about these workouts must have a Russian version. */
const lib = JSON.parse(gunzipSync(readFileSync(fileURLToPath(new URL('../../fitness-db/data/published-library.json.gz', import.meta.url)))).toString('utf8')) as { entries: { workout: Omit<Workout, 'id'> }[] };
const workouts = lib.entries.map((e, i) => ({ ...e.workout, id: `w${i}` }) as Workout);

/** Still English: Latin words left once movement names and gym abbreviations are taken out, and no Cyrillic at all. */
const english = (ru: string) => !/[а-яё]/i.test(ru) && /[a-z]{3,}/.test(ru.replace(/\b(lb|Rx|L1|L2)\b/g, ''));
/** Lines made only of movement names, which stay English: "Pull-up → Ring Row", "Dip: box dip, push-up", "10 push-ups". */
const namesOnly = (l: string) => /^[^:]+ → [^:]+$/.test(l) || /^[A-Z][\w &/()-]+: [\w ,&/()+-]+$/.test(l) || /^\d+ [a-z -]+(, (\d+ × )?\d+ [a-z -]+)*$/.test(l);
const lines = (xs: (string | undefined | null)[]) => xs.flatMap((x) => (x ?? '').split('\n')).map((l) => l.replace(/^- /, '').trim()).filter(Boolean);

function sentencesOf(w: Workout, i: number): string[] {
  const tags = deriveTags(w);
  const out: (string | undefined)[] = [];
  const s = stimulusFor(w, tags, i % 3 === 0 ? { bestSec: 300 + (i % 20) * 60 } : undefined);
  out.push(s.intent, s.scaleIf, ...s.checkpoints);
  out.push(warmUpText(suggestWarmUp(w, tags, { date: `2026-${String((i % 12) + 1).padStart(2, '0')}-1${i % 9}`, longPractice: i % 4 === 0 ? true : i % 4 === 1 ? 'mobility' : false })));
  const m = toMinimal(w);
  if (m) out.push(...m.changes);
  const v = toIndoor(m?.workout ?? w);
  if (v) out.push(...v.changes);
  const rx = individualRx(w, tags, 1.4, i % 2 ? 0.4 : null, i % 7 === 0 ? 15 : null, i % 5 === 0 ? 3 : undefined);
  out.push(...rx.changes.map((c) => c.text), ...rx.suggestions);
  const past = { id: 'p', date: '2026-01-05', rx: true, completed: true, score: { timeSec: 420 + (i % 7) * 30, rounds: 6, reps: 40, loads: [135, 155] } };
  const capped = { ...past, id: 'c', completed: i % 2 === 0, score: { ...past.score, reps: 55 } };
  out.push(...coachingNotes(w, []), ...coachingNotes(w, [past, { ...past, id: 'q', date: '2025-06-01', rx: false }], '2026-12-16'), ...coachingNotes(w, [capped], '2026-12-16'));
  const c = compareResult(w.scoreType, { ...past, score: { ...past.score, timeSec: 400 } }, [past]);
  out.push(c.vsLast, c.vsBest);
  out.push(...volumeWarnings(w, { most: new Map(), lastDate: '2026-10-01', seen: 0 } as never, '2026-12-16'));
  return lines(out);
}

describe('Russian for the server texts (decision 0038)', () => {
  it('has Russian for every sentence the engine writes about the library', () => {
    const missing = new Map<string, number>();
    workouts.forEach((w, i) => {
      for (const l of sentencesOf(w, i)) if (!namesOnly(l) && english(toRussian(l))) missing.set(l, (missing.get(l) ?? 0) + 1);
    });
    expect([...missing.keys()].slice(0, 40)).toEqual([]);
  });

  it('writes plurals, dates and the slow-set text the Russian way', () => {
    expect([1, 2, 5, 11, 21, 22].map((n) => ruPlural(n, 'раунд', 'раунда', 'раундов'))).toEqual(['раунд', 'раунда', 'раундов', 'раундов', 'раунд', 'раунда']);
    expect(toRussian('Rough checkpoints for 3 rounds: 2:30 · 5:00 · 7:30.')).toBe('Примерные контрольные точки на 3 раунда: 2:30 · 5:00 · 7:30.');
    expect(toRussian('Free until January 4, then $19 a month.')).toBe('Бесплатно до 4 января, затем $19 в месяц.');
    expect(toRussian('3 free days left')).toBe('Осталось 3 бесплатных дня');
    expect(toRussianLine(`Goblet Squat, 15/10 lb, ${SLOW_TEXT}`)).toBe(`Goblet Squat, 15/10 lb, ${SLOW_TEXT_RU}`);
    expect(toRussianTitle('Fran (minimal equipment)')).toBe('Fran (минимум инвентаря)');
    expect(toRussian('Time cap 12:00. Break it into chunks early rather than redlining in round one.')).toBe('Лимит времени 12:00. Разбивай на части с самого начала, не выкладывайся полностью в первом раунде.');    expect(toRussian('Hard and fast, about 8 to 12 minutes.')).toBe('Тяжело и быстро, примерно 8–12 мин.');
    expect(toRussian('Heavy and slow, about 20 minutes.')).toBe('Тяжело и медленно, примерно 20 мин.');
  });

  it('keeps movement names and workout lines in English', () => {
    const fran = workouts.find((w) => w.name === 'Fran')!;
    const en = workoutLines(fran, { sex: 'female' });
    expect(en.map(toRussianLine)).toEqual(en);
  });

  it('reads the language from a setting or an Accept-Language header', () => {
    expect(languageOf('ru-RU,ru;q=0.9,en;q=0.8')).toBe('ru');
    expect(languageOf('en-US,en;q=0.9,ru;q=0.8')).toBe('en');
    expect(languageOf(undefined)).toBe('en');
  });
});
