# 0038. Russian language in the app

- Date: 2026-12-16
- Status: Accepted, built (part 1: phone screens, PR 41; part 2: texts the server writes and the weekly note, PR 42)
- Decided by: Vadim (2026-12-16: "we need to add support for Russian language for the app"; mockups https://claude.ai/artifact/T7YdPy82yRQkKa5RZLcdBw)

## Decision

- Profile has a **Language** setting at the top: English | Русский. It's saved per person (`athletes.language`, `en` or `ru`, `POST /fitness/app/language`), so it follows them to any phone and the web app. This phone keeps a copy for the sign-in screen, which also has an English/Русский link. Before anyone chooses, the phone's own language decides.
- In Russian, every menu, tab, button, label and message is Russian. **Movement names, benchmark names (Fran, Cindy), workout lines ("21-15-9 reps, for time, of:") and lb stay English**, as in any gym.
- Wording follows the mockups: tabs Сегодня / Команда / Прогресс / Тренер, informal «ты», and no gendered past tense («Уже готово? Запиши результат»).
- Code: English text is the key (`t('Rest day')`); Russian lines live in one file, `artifacts/mobile/src/lib/i18n/ru.ts`, with plural forms for counts. A missing line shows in English.
- DM Sans has no Cyrillic letters, so Russian uses Manrope (close in look); Playfair Display covers both.
- The phone sends `Accept-Language` with every request, so the server can answer in the same language (part 2).
- **Part 2, server texts:** the engine keeps writing English; for a person whose language is Russian (or, before sign-in, a phone asking for Russian) the phone endpoints turn its sentences into Russian: stimulus, coaching tips, "why it changed", warm-ups, the plain-word slow-set text (also inside workout lines), volume warnings, chips, place, the comparison after logging, membership, distances and error messages. Title notes are translated ("Fran (минимум инвентаря)"), the names stay. The sentences live in `lib/fitness-core/src/i18n/ru.ts` (exact lines plus patterns for the ones with numbers); a test runs every workout in the library through the engine and fails when a sentence has no Russian. A sentence it doesn't know stays English rather than guessed.
- **Weekly note:** each note has a Russian version (`weekly_notes.body_ru`, console "In Russian" box). Russian-language members see it, or the English note when it's empty; English members never see a Russian-only note.

## Still open (with Olga)

- The word for a pod («команда» for now) and «ты» vs «Вы»: one-file changes in `ru.ts`.
- Who writes which version of the weekly note (she may write Russian first; an AI-drafted English version for her to approve is an idea, not built).

## Why

Olga's Russian-speaking group (Sunday park workouts) is the planned Beta group, with a challenge starting January 4, 2027. They should be able to use the app in their own language, while the workouts read the same as in any gym.
