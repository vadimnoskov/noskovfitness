# Noskov Fitness: app manual

How the app is built, what every part does, and how to use it. Updated with every change; the change log at the end lists what changed and when.

## 1. What the app is

Noskov Fitness plans and records CrossFit training for a family. The coach plans the program; everyone logs their results on their phone; the app keeps the history, shows each person their own version of the workout and a plan for it, and helps the coach plan the next weeks.

The planning engine is called **Chalkboard**. It proposes workouts from a library of about 3,600 published workouts plus the family's own history, following CrossFit methodology (constantly varied, functional movement at relative intensity). It never posts a workout on its own: the coach approves or changes every proposal.

**Who sees what**

| Role | Sees |
|---|---|
| Head coach | Everything: Today, History, Benchmarks, Fitness, Athletes, Program, Calendar, Analysis, Chalkboard, Settings, Account and Family, for every program. Can log results for anyone. |
| Coach of a program | Athletes, Program, Calendar, Analysis and Settings for the programs they coach, and Today, History and Fitness for those athletes (logging, journal entries, weights, weakness list, conditioning estimate). Not Chalkboard, and nothing of other coaches' programs. A program's coach is set by the head coach (any adult in the family). |
| Athlete | Today, History, their own Benchmarks column, their own Fitness page, Account. A family member allowed to log for others can do so only within their own program, never for another coach's clients. |

The rules are enforced by the server, not only hidden in the menu.

On a phone the menu folds into the ☰ button at the top right; your own settings are under **Account**.

**Programs.** Athletes train in programs: the family's, and one for each client (or a small group of clients). Each program has its own coach, usual training days, locations (equipment) and programming settings, and Chalkboard plans each one separately. On Today, History and Fitness the **Athlete** dropdown (grouped by program) chooses whose page it is; on Program, Calendar, Analysis, Settings and Benchmarks the **Program** dropdown chooses the program (it shows only for someone who coaches more than one).

## 2. Architecture

### 2.1 The pieces

```
  Phone or laptop browser
          │  HTTPS
          ▼
  ┌──────────────────────┐        ┌───────────────────────────┐
  │ Web app (React/Vite) │ ─────▶ │ API server (Express)      │
  │ artifacts/           │  JSON  │ artifacts/api-server      │
  │ noskov-fitness       │        │  routes, accounts, AI     │
  └──────────────────────┘        └──────┬──────────┬─────────┘
                                         │          │
                          uses           ▼          ▼  only when ANTHROPIC_API_KEY is set
                 ┌─────────────────────────────┐   ┌──────────────────────────────┐
                 │ lib/fitness-core (pure TS)  │   │ Claude API (Anthropic)       │
                 │  engine, tags, estimates,   │   │  Haiku: coaching notes       │
                 │  warm-ups, knowledge cards  │   │  Sonnet: Ask and Teach       │
                 └─────────────────────────────┘   └──────────────────────────────┘
                 ┌─────────────────────────────┐
                 │ lib/fitness-db (SQL)        │──▶  PostgreSQL (Replit)
                 │  planner I/O, library,      │     schema: lib/db (Drizzle)
                 │  imports, tag refresh       │
                 └─────────────────────────────┘
```

| Part | Folder | What it does |
|---|---|---|
| Web app | `artifacts/noskov-fitness` | All screens. Phone-first. Talks only to the API. |
| API server | `artifacts/api-server` | Sign-in and sessions, every read and coach action, AI calls. One bundled file in production. |
| Engine | `lib/fitness-core` | Pure TypeScript with tests: movement catalog, workout parser, tags, time estimates, work and power, planner, equipment checks, warm-ups, coaching numbers, the knowledge cards and movement facts. |
| Database helpers | `lib/fitness-db` | SQL for the planner (load candidates and history, propose and dry-run), the workout library import, history imports, and the stored-tag refresh. |
| Schema | `lib/db` | The database tables (Drizzle). Replit applies changes on publish. |
| Phone app | `artifacts/mobile` | Expo app for members and family (Today, log, History, Profile). See docs/ARCHITECTURE.md. |
| Phone app API | `artifacts/api-server/src/fitness/app-view.ts` | The routes under `/api/fitness/app/` for the phone app: token sign-in, Today, History, workout, logging (typed shapes; see docs/ARCHITECTURE.md). |
| API contract | `lib/api-spec` | OpenAPI file; generates the web app's data hooks (`lib/api-client-react`) and the server's input checks (`lib/api-zod`). |
| Library data | `lib/fitness-db/data/published-library.json.gz` | The published workout archive, cleaned (structure only, no coaching prose or brand names). Bundled into the server. |

### 2.2 Main data

| Table | Holds |
|---|---|
| `athletes`, `groups`, `group_members`, `sessions` | People (with the coach's starting conditioning estimate), the family group, sign-in sessions. |
| `check_ins` | One-tap readiness check-ins (1–5), one per person per day. |
| `workouts`, `workout_movements`, `movements`, `workout_sources` | Every workout (history, library, coach-made), its movements, and where and when it was published. |
| `results` | Every logged result: who, when, the workout as performed, score, Rx or scaled, notes. Imported history is never edited. |
| `program_days` | The plan: date, workout, status (proposed, approved, done, skipped), location, warm-up, the planner's score and notes, alternatives. |
| `programming_policy` | Settings: targets, weights, rules. |
| `equipment_profiles` | Locations (gym, home garage) with their equipment and weights. |
| `measurements` | Bodyweight and the five work-formula heights (and older body measurements), by date. |
| `athlete_versions`, `coaching_notes`, `plan_edits`, `warm_up_templates` | Per-person versions (the coach's weights and the standard-workout switch), cached AI notes, the coach's plan edits, saved warm-ups. |
| `app_visits`, `app_events` | How the app is used (decision 0074): one row per visit, one per screen, workout, card or problem. Nothing typed, eaten or weighed. Kept a year; deleted with the account. |
| `knowledge_state`, `knowledge_events`, `knowledge_questions`, `knowledge_teachings`, `coach_cards` | Chalkboard: the coach's statuses and notes on cards, the change log, questions asked, teachings and the coach's own cards. |

### 2.3 How changes reach the app

```
 Claude (writes code + tests)  ──push──▶  GitHub: main
                                              │
               Replit agent: pull, install, schema push (dev), typecheck, tests, check screens
                                              │
                       You: Publish in Replit ─┴─▶ production app + production database
                                              │
           Replit pushes its "Published your App" commit to the replit-local branch;
           Claude merges it into main at the start of the next change.
```

- Nothing is published without you. Replit verification prompts always say "Do not publish".
- Schema changes in development: `pnpm --filter @workspace/db run push`. In production they are applied by Replit's Publish.
- Personal data (names, results, measurements) never goes into git. The knowledge cards and movement facts in the repo are methodology only.

## 3. Using the app day to day

### 3.1 Signing in and accounts

- Everyone signs in with their first name and their own password.
- The coach's first sign-in uses the app password (a Replit secret); then the coach sets their own on Account, and sets each family member's password on Account → Family.
- Account → Family also holds each person's usual weights (their load profile), which shape their version of every workout.

### 3.2 Today

What it's for: the day's workout and everything a person needs to do it.

- **The workout**, as the coach approved it, and **your version** of it: your loads for the standard Rx, snapped to the weights that exist at the day's location (e.g. 45 lb dumbbells become 40 or 50 lb by person). The coach can override a person's version for a day.
- **Warm-up** (closed by default, so the day's workout comes first; tap to open): the coach's warm-up for that day, else the coach's saved warm-up for this workout, else a suggested one. Suggested warm-ups have:
    - **General**: easy cardio and a few bodyweight basics.
    - **Complex** (L2, "Example Warm-Ups to Address Weaknesses"): 2–3 progressive rounds of 5–15 reps, chosen against the day's workout: a barbell, dumbbell or kettlebell complex on gymnastics days, a rings or parallettes routine on weightlifting days, Basic Body Weight rounds otherwise. The implement rotates and only equipment at the day's location is used. None on heavy days (the build-up sets are the warm-up).
    - **Skill** (about 5 minutes): from the current 5-week skill block, alternating handstands and muscle-up / pull-up strength, with a different focus each week and three levels to pick from (building, wall/strict, free/transitions). If the day's workout already works the block's skill, the other one is practised that day, so the warm-up never tires the workout.
    - **Specific**: a rehearsal of today's movements at low volume, and a short primer only before short hard workouts.
    - **Skill practice** (10–15 minutes): on the week's lightest day (the non-heavy day with the least work, all its workouts together, if that is 12 minutes or less; weeks without such a day have none), on every day with 8 minutes of work or less (such as Fran), and on every day built around a short test. When the workout already works both practised skills, and always in Minimal and the challenge, it is **Mobility** instead: about 10 minutes after the workout, for the muscles it used. It shows with the day's first workout.
    Everyone gets the same warm-up; the levels let each person choose.
- **Plan for today** (collapsed; the target is in its header): the approach and tips, then pacing numbers (target time from your last and best result, checkpoints, warm-up sets for lifts). With the API key set, the approach and tips are written by Claude Haiku from the workout, your version, your earlier results and notes, and the coach's day note. The AI follows CrossFit L1/L2 coaching rules: cues name the body part and direction, positive phrasing, threshold advice, set breaks, never lowering the weight mid-workout, drink when thirsty. Without the key, built-in notes are shown.
- **Check-in**: "How do you feel today?" one tap, 1 (rough) to 5 (great); tap the chosen number again to clear it. Optional. The coach can check in for someone on their Today.
- **Your version (Individual Rx)**: your own version of the workout is scaled to hit its intended stimulus, and each change is listed with its reason. Your time is predicted from your own pace (the median of your actual ÷ estimated times on your last 2 years of finished timed workouts; the estimate alone with fewer than 5). If that falls outside the workout's time domain (short up to 5 minutes, medium 5–10, long 10–20, endurance 20–40), your version is scaled in the L1 order: lighter loads first (up to 15%, and only when that closes at least half of the gap), then fewer rounds or reps (to no less than half; reps from 10 up move in fives, under 10 they are kept or halved, and a change of less than 10% is not made, so 10 swings stay 10 and 15 sit-ups stay 15); easier movements are only suggested. Volume also follows your conditioning level: 60% + 40% × level (0.75 → 90%, 0.5 → 80%), on reps, rounds and AMRAP minutes, never loads, only when it cuts at least 8%, and not on top of a larger cut for the window. Heavy days are not scaled. The coach can switch a person to the standard reps and rounds for the day ("Use the standard reps and rounds…", and back).
- **Teens' heavy days**: for anyone under 18 (age counted from the birth year, as the youngest it can be), a 1-rep-max day or sets of singles becomes heavy sets of 3-3-2-2-2 at the same lift, with no single max attempt (Kids guide; coach). 3- and 5-rep max days are not changed. The coach can allow a true 1-rep max for that teen on that day ("Allow a true 1-rep max for … today", and back).
- **Weakness work**: a short box under the warm-up, also closed by default, with about 5 minutes of work on one of your skill weaknesses (L2: weakness work belongs in the warm-up, without pre-fatigue). It does the hardest version you can do with good form, 2–3 easy sets of 3–5 reps, never to fatigue. The movement rotates day to day through your list and is skipped when the workout already has that movement or one with the same pattern, or when the family skill block works it that day. The box says why the movement is on your list.
- **Stimulus**: the intended effort, from the time domain (sprint under 5 minutes, hard and fast 5–10, sustained 11–20, long over 20, intervals, or a heavy day with sets of 1–5 at about 80–85%+ and long rests); a completion window (from your own earlier times on this workout, ±10%, else the calibrated estimate) with when to scale; with earlier times, the kind of effort follows them (a workout you finished in 19 minutes reads as sustained, 11–20 minutes); expected rounds for an AMRAP; suggested set breaks on demanding movements (at most about one break per 7 reps, as in the L1 Fran lesson plan: 21 → 3, 15 → 2, 9 → 1, with an example split); and checkpoints per round or per set. Easy movements (air squats, sit-ups, rowing…) get no break advice.
- **Volume warning** (when it applies): the workout asks for far more of a movement than this person's usual (more than the set multiple of their most reps of it in one workout in the last 12 months), or for a movement they haven't done in 12 months, or they have logged nothing for a month (scale volume for the first two weeks back). Jumping pull-ups and GHD sit-ups warn sooner. Source: L1, mitigating rhabdo risk (pp. 151–152): increase volume gradually; the guide gives no exact numbers, so the thresholds are settings.
- **Your earlier results** on this workout.
- **Log your result** (below).
- The coach can rewrite one person's Plan for today for a day; it replaces the suggested plan until the coach goes back to it.

### 3.3 Logging a result

- Score types: time (or capped with reps at the cap), rounds + reps, per-set loads, reps, distance (in m, km or miles, as the monitor shows it).
- **Find a workout** (Today → Log a different workout, and Program → Swap): every word must match the name, the written text or a movement ("echo bike seconds"); a published date (250819, 2025-08-19 or 8/19/2025) finds that day's workout. Filters: type (for time, AMRAP, every minute / intervals, rounds with rest, Tabata, lifting sets, max), length (heavy to endurance), movements (e.g. machine or run only), done here before or never. Each result shows its first movements, how often it was done here and when, and when it was published; **More** shows the next 25.
- Mark Rx or scaled; for scaled, note the weights used.
- A time over the time cap is rejected; enter reps at the cap instead.
- After saving, Today shows how it compares with last time and your best.
- **Write in a workout (journal)** (coach, on Today under "Log a different workout"): a workout that isn't in the app, with its result, on any date, for the athlete shown, e.g. from a paper journal. Write it as on a whiteboard, one movement per line with its reps, distance or load ("5 rounds for time of:", "10 strict pull-ups", "Row, 500 m", "12 dumbbell thrusters, 35 lbs"; a lift as its sets, "5 Back Squats 185 lbs"). The result can be "12:34", "6 rounds + 4 reps", "185 lbs" or "7 reps". **Read as** shows what the app understood before saving; the same workout and date can't be saved twice.
- **Timed intervals**: a workout written as "Echo bike for 50 seconds, rest 10 seconds" / "… for 40 seconds, rest 20 seconds" … is read as an every-minute clock (every N seconds when the work and rest add up to N), each effort with its seconds, scored by total distance on machines (calories when the post says so) or reps. It counts as the week's interval day, and Today's stimulus says to pace each effort by its length. Workouts whose periods differ are left as written.
- **As written**: when some amounts of a workout weren't read from its text (a bare "Air Bike" line), Today and Program show the workout exactly as written. The planner never proposes a workout whose machine or running pieces have no amount at all, and avoids the others.
- Results logged in the app can be deleted by whoever entered them; imported history can't be changed.

### 3.4 History, workout pages and benchmarks

- **History**: your results, newest first, with search.
- **Workout page**: everything about one workout, with all of a person's results on it and their best.
- **Benchmarks**: benchmark workouts and lifts with each person's results over time (athletes see their own column).

### 3.5 Fitness (work, power, health)

What it's for: seeing each person's fitness as numbers, using CrossFit's own definitions (L1 guide, "What Is Fitness? Part 2"; "Fooling Around with Fran"). Everyone sees their own page; the coach can pick anyone.

- **Body measurements**: bodyweight and the five heights from BTWB's work-formula form (squat low, squat high, shoulder, overhead, deadlift/knuckle height), with a date. They are only used to compute work, and stay in the app's database. Re-enter bodyweight when it changes; each result uses the measurements in effect on its date.
- **Work and power**: work = bodyweight × how far the centre of mass travels + load × how far the load travels; power = work ÷ time (ft-lb/s, with watts). Counted for finished for-time results and AMRAPs. It is an estimate (the sources call it zero-order), but its errors repeat every time, so comparisons over time hold.
- **Runs, rows, skis and bikes**: Concept2's published formula, watts = 2.80 × speed³ (m/s), and for calories, calories per hour = 4 × watts + 300. BTWB uses the same formula, and the app reproduces its numbers exactly. These need no measurements. BTWB interval logs ("Row, 500 m | 1:30" per piece) use each piece's own time; pieces logged as 0:00 are dropped. Inside a mixed workout the piece's own time isn't known, so it uses the person's median speed that year on pieces of a similar length (an assumption, marked as such).
- **Double-unders and burpees**: double-unders are bodyweight × 6 in per rep; a burpee is bodyweight × (squat high height + the same 6 in jump); cleans, snatches and deadlifts from the floor also count the body rising (bodyweight × squat travel). Each was checked against BTWB results (within 1–3%).
- **Bodyweight history**: the measurements form can import a BTWB measurements export (.csv); each result then uses the weight on its date.
- **Which movements count**: each counted movement has a rule (Fitness → "How each movement's work is counted", and the sheet "Chalkboard – Work formula rules" in Drive, 03). Rules are marked *as in the source*, *derived* (the same rule from the five heights) or *assumed* (needs a stated simplification; for the coach to review). Single-unders, toes-to-bar, carries, swimming and a few others have no rule, so a result that includes them gets no number rather than a guessed one. Multi-part and "every N minutes" workouts, ladder AMRAPs (their score can't be split into rounds), and anything above twice the best power in the Fran tables (676 ft-lb/s; for pure runs and rows, a 9.58 s 100 m) are left out as probably misread.
- **Power over duration**: for each duration (1 to 60 minutes, log scale), the best average power held for at least that long: the all-time curve (dashed), the last three years in colour, older years in gray. Hover or tab to a point to see the workout behind it. Fitness is the area under this curve; health is the curve holding up over the years.
- **By year**: results counted, the area (compared only over durations every year reached, so it's like for like), and power at 1, 4, 12 and 30 minutes.
- **Curve drawing**: the curves are drawn smooth through the measured points (a monotone curve, so it never goes above or below a point) and the area under the all-time curve is shaded: that shaded area is the person's fitness.
- **Health: fitness over the years**: each year's area as a line over the years (by calendar year; a year without results breaks the line; the current year is "so far"). Health is this holding up, or rising, as the years go by. Hover or tab to a year; the numbers are in the By year table.
- **Conditioning and readiness**:
    - **Conditioning level** (0–1): the person's results in the last 90 days (180 if fewer than 4) against their best 12 months in the last 5 years, each result compared with their usual power for that kind of workout and duration (as on the grid). The coach's starting estimate (set here, coach only) counts as 3 results' worth, so a few results move it part of the way and 10+ recent results mostly decide it. It will set how much volume and complexity each person's own version gets (Individual Rx, Phase 7).
    - **Lately**: the last 3 weeks of results against the person's usual over the past year.
    - **Training days per week**: the last 8 weeks against the 12 months before.
    - **Check-in**: how many there are, how many fall on days with a result, and whether they are used yet. A check-in counts only once at least 10 match a result that day and they line up (correlation 0.2 or more); then today's answer shows what it suggests.
- **Strengths and weaknesses** (time domain × modality grid, last 3 years): rows are short, medium, long and endurance; columns are gymnastics, weightlifting, run/row/bike and mixed. Each cell shows how that kind of workout compares with the person's usual power for the same modality at the same duration (one shared slope of power against duration, a level per modality), how many results it rests on, how often it was done in the last 12 months, and the trend (the last 12 months against the 2 years before). Tap a cell for the workouts behind it. The level is information only: within one modality it mixes the person with how the modality is measured. Cells are flagged only on what the data shows directly: **Declining** (10 points or more lower in the last 12 months than the 2 years before, 3+ results in each) and **Rarely trained** (at most once in the last 12 months, though it had 3+ results in the 3 years).
- **Ten skills** (the ten general physical skills, L1): each skill has tests in the coach's order of preference, and each person gets the first one their program's location and what they already do allow, with the reason when one is skipped: endurance Row 2 km, else Run 1 mile; stamina Cindy (needs prescribed pull-ups and push-ups in the last 2 years), else Tabata squats; strength as four lines, squat (Back Squat 5RM), hinge (Deadlift 1RM), press (Shoulder Press 1RM, else Bench Press 1RM, else push-ups max set) and pull (strict pull-ups max set); power Power Clean 1RM, else Broad Jump; speed Row 500 m, else Run 400 m; coordination double-unders max set. Each test shows its last result and is due again 3 months later. Endurance, stamina and speed also show what the results say: the best power in a duration band (20–60, 4–12 and 1–2 min, the app's choice) over the last 12 months as a share of the person's best ever, an estimate. Flexibility, coordination, agility, balance and accuracy have the coach's rating, 1–5, with an optional note of the test used (flexibility also shows the movement check's overhead squat).
- **Weights** (learned from results): each person's version of a workout uses the weights they actually used lately: the middle (median) of their last 6 months of conditioning results, as a share of the standard Rx for their sex, rounded to 5% and kept between 40% and 120%. Heavy days and max lifts don't count (the weight is the point there); it needs at least 3 results. A movement with its own results uses those (e.g. thrusters), otherwise its implement (barbell, dumbbell, kettlebell, medicine ball). Every new result moves it. On Account → Usual weights a box left empty means "learned"; a number (100 = full Rx) is the coach's setting and wins; weights set for a day on Today win over both. Today's "Your Rx" line says where each weight came from.
- **Levels** (from the coach's percentile tables; the head coach uploads the file btwb_percentiles.tsv once, from Drive → 05 Workout and results data; it stays in the app's database, not in the code): a **workout level** is where the person's best prescribed result of the last 365 days falls among everyone's best results on that workout (75 = better than 75%), read from the 99th–20th percentile tables; under the 20th it says "under 20" and isn't estimated. A lift's best set of 1, 3 or 5 reps from any plain barbell lifting workout also counts against the 1, 3 or 5 rep max table (no conversion between rep counts; a working set reads lower than a true max, and the page names the workout it came from). **Categories** (Power lifts, Olympic lifts, Speed, Endurance, Bodyweight, Light, Heavy, Long) open with 2 results and show their average; **Fitness Level** is the average of all 8 once they are open. **Imbalances** compare the best levels inside each group (Olympic lifts; power lifts; back, front and overhead squat; short vs long running; short vs long rowing; gymnastics max sets): 10+ levels apart is a major imbalance, 5–9 minor; each group lists the results missing in the last year. A lagging gymnastics movement can be added to weakness work with one tap. The method and the tables are BTWB's; they compare with adults (also for the kids).
- **Weakness work** (skill weaknesses for the warm-up): the person's list. It holds the coach's choices first, then skill movements that the last 2 years of results point to. A movement is pointed to when at least 4 of its workouts were done, 60% or more of them were modified, and that is 25 points or more above the person's usual share of modified workouts. Results only record "prescribed" or "modified", not which movement was changed, so movements that only came along with a stronger one are explained away (the strongest is taken first and its workouts set aside). Only skill movements count: gymnastics of medium or high skill, push-ups and double-unders. Lighter loads are a strength matter and are handled by each person's version. Older evidence (more than 2 years ago) is listed for the coach to add, and is not used otherwise. The coach adds and removes movements here.
- **Repeated workouts**: the same workout with the same loads, finished for time, done two or more times. The work is the same each time, so the change in power is the ratio of the times (L1 guide). Needs no measurements.

## 4. Planning (coach)

### 4.0 Athletes and programs

Athletes (menu) lists the programs you coach: each with its coach, usual training days, default location, athletes (with links to their Today, History and Fitness) and locations.
- **Open program** / **Programming settings** switch the Program and Settings pages to that program.
- **Edit days and coach**: name, usual training days (the planner plans those; any day can still be moved on Program), coach (head coach only; the family program is always the head coach's), default location and track.
- **Tracks** (head coach): a program follows **Full equipment** (workouts as written) or **Dumbbell** (the same methodology with minimal equipment). On the dumbbell track the planner uses the workouts that already suit it (bodyweight, dumbbells, machines and the rest of what the location has) plus the **dumbbell versions** of the others: barbell and kettlebell movements become dumbbells (a pair; one for swings, Turkish get-ups, goblet squats and snatches) at 50/35 lb per hand, or the heaviest pair the location has when that is lighter (Today says "the heaviest pair here"), adjusted by each person's weights; heavy days keep the person's own load. A workout with a barbell or kettlebell movement that has no dumbbell version (e.g. good mornings) is left out. Each dumbbell version is its own workout (its own results and history), named "… (dumbbell version)". Re-plan the open days after changing a program's track. One athlete can also have their own track (the select next to their name): on the dumbbell track inside a full-equipment program they see the dumbbell version of each day on Today, with a note, and their results are logged that way.
- **Minimal Equipment** program (track "Minimal equipment (follows the family)", 2026-12-10): a general program, created once on server start, that follows the family's program day by day instead of being planned. Each family day (proposed or approved) becomes the same day here with the workout's **home version**: barbell, kettlebell, medicine-ball and sandbag movements as dumbbells at 25/15 lb per hand or the heaviest pair the person has; pull-ups, ring rows, muscle-ups and rope climbs as dumbbell bent-over rows; handstand push-ups as dumbbell presses; toes-to-bar and knees-to-elbows as sit-ups; box jumps as jump squats; pistols as lunges; dips as push-ups; rowing, biking and skiing as running (about the same time); double-unders as single-unders (or jumping jacks when the location has no rope). Heavy days become **slow sets** ("slow: about 4 seconds down, 2-second pause, then up fast") with the heaviest dumbbells that allow good form; singles, doubles and max lifts become sets of 5. A version must be doable at the program's location (default "Home: light dumbbells": pairs of 5, 10 and 15 lb, a jump rope, a running route); otherwise the family day's alternatives are tried. The days stay in step whenever the program is opened (Program, Calendar, Today), so the family's re-plans, swaps and approvals show up here; done and skipped days are kept. On Program each day shows the family's workout and what changed. A day you change there is "yours" and stops following the family's. One athlete can also be put on this track inside another program (their Today shows the home version).
- **Locations**: tick the equipment there, how many, and the weights of fixed-weight implements (e.g. "12kg, 16kg"; dumbbells count as pairs unless "x1"). The planner only proposes workouts the location can do: runs need a running route, swims a pool, step-ups go onto a bench where there is no box (noted when the Rx height differs). Under "What this place can't do": **no barbell overhead** (a fixed-path rack or low ceiling: no barbell snatches, jerks, presses, push presses, thrusters, overhead squats; seated presses and dumbbell overhead work stay), **strict only on the bar** (pull-ups, toes-to-bar, knees-to-elbows done strict and noted on the day; no bar muscle-ups), **no running route**.
- **Import history** (clients): upload the athlete's BTWB export CSV (columns Date, Formatted Result, Result, Performed, Workout, Description, Notes). Each workout joins the same workout already in the library; results already there are skipped, so the same file can be uploaded again safely. The report lists what was imported and anything skipped.
- **Add an athlete**: name, sex (for Rx loads), birth date, units, and either a new program of their own (training days, coach) or an existing program. Then add their location. Names are used to sign in, so they must be unique; a sign-in password is set later on Account → Family.
- **Starter tests** (on the athlete's Fitness page, for a program of one athlete): **Schedule starter tests** from a date puts nine library benchmarks on the program's first training days as approved days, then re-plans the open days around them: Back Squat, Deadlift and Shoulder Press 5-rep maxes (no single max), each with a max set (strict pull-ups, push-ups, dips: L1 gymnastics benchmarks), and the conditioning tests Cindy, a 1-mile run (2 km row without a running route) and Tabata squats. A test the location can't do is left out and listed (e.g. the press under "no barbell overhead"). Tick **New to this training** for a beginner: lifts and max sets in the first two weeks, conditioning tests from day 14, half volume on conditioning workouts for 14 days and a 3-rep max instead of any 1-rep max for 28 days (L1, Scaling); Today shows these as Individual Rx changes. The **movement check** marks each of the nine L1 foundational movements good, needs work, or not here. The table shows each test's last result, the gymnastics benchmark reached and when it is due again (every 3 months). **Re-schedule** replaces the upcoming starter days; **Stop** removes them and the beginner rules.

### 4.1 Program

What it's for: the weeks ahead. It is in the console (Programming → Program) and has three tabs (decision 0053). Every change shows a message with **Undo** for a few seconds; undo also puts back a whole re-plan. It works for the last change only, until something else changes or the server restarts.

**Plan**

- 1, 2, 4 or 8 weeks, one row a week. A short card per workout: the worksheet's tags (W/G/M for each movement, time, total reps, load, task or time), its name and format, and its home version. **Details** shows the whole workout, **Muscles** what it loads: amber is high volume, red is heavy.
- **Fit to targets** on top: teal bars are the plan, orange lines your targets. Left of each week: does it have a heavy day, a cardio day, high-skill gymnastics, and how many benchmarks (★).
- **Full / Full + Home / Home** shows the family's program, the Minimal Equipment one, or both. Other programs are in the Program list at the top right.
- **Drag** a card to another day; on another card the two trade places.
- **Re-plan** shows the new plan next to the current one, with every day that changes. Nothing is saved until **Use this plan**. Approved days and your own picks ("yours": days you swapped, moved or planned again) stay.
- **Approve** all proposed days shown, or one day in its panel.
- An empty day: let the planner pick, add a run, row or bike, write your own, or add any workout from the library.

**A day's panel** (click a card)

- **Workout**: the full text, the worksheet numbers, the home version, the warm-up, time cap and place, **Copy text**. It says when the day breaks a rule, with **Pick another one**, and when somebody faces a big jump in volume.
- **Swap**: workouts readable in full, best for this day first, with what each would change (time, reps, movements brought in) and why the planner would not pick it, if so. Filter by length, scheme, load and modality, ask for similar or different ones, or search the whole library.
- **Draft a new workout** (Swap, at the bottom; the workout designer): up to four drafts for that day from the methodology templates: a **couplet** (5 rounds for time, two movements of different patterns and modalities), a **triplet** (AMRAP 20, three different patterns, no high-skill movements), **intervals** (a machine or run the location has, at the low end of one pathway in the L1 interval table, e.g. 25 × 20 s on, 1 min off) and a **dumbbell Tabata** (four Tabatas a minute apart: total body, upper body, lower body, midsection; where there are dumbbells). The sources give no reps or loads, so each movement's reps, distance and Rx load are its most common prescription in published couplets or triplets. Movements done or planned in the 2 days around the day are left out; everything must fit the location and the program's track. Each draft says why. Nothing is saved until you press **Use this**: it then joins the library (source "designer") and goes on the day as your choice. The same day always shows the same drafts.
- **Move and repeat**: tap a day on the calendar to move the workout there (trade places, or keep both, this one first or second). **Do it again** in 4, 8 or 12 weeks or 6 months puts a re-test on that date. **Repeat it on a schedule**: every N days, a number of times. **Make it a rest day** skips only this day. **Push forward** moves this and every later workout one training day later, in order; nothing is re-planned, every day is re-checked where it now sits. **Skip, bring back in 2 weeks** plans it again once, ahead of the engine's picks, on the first training day the rules allow. **Never propose it** hides it in the library.
- **Why**: what the workout adds to each target, how far away its movements are on other days, and why the planner picked it.

**Balance**

- The six boxes of the guide's worksheet (time, total reps, scheme, load, priority, modality). Drag an orange handle to change a target; the others in the box adjust so it stays 100%. Start from the **L2 guide** or from **CrossFit.com since 2005**.
- **Rules** with how the weeks shown keep them, and + / − to change them. **Preview a re-plan** tries unsaved changes; **Save** keeps them for later.
- **Is it working?** For each benchmark somebody repeated as prescribed in the last two years: how many did better the last time than the first.
- **The guide's analysis worksheet** (Level 2 guide, p. 64), filled in from the plan. Orange names are not planned at all in these weeks. Click a day to open it.

**To check**

- Reviewed workouts that use a barbell but give no weight. The planner leaves them out until you say light, medium or heavy, write the weight (men/women, "135/95 lb"; it is then shown on the workout), or hide it.

### 4.2 Calendar and Analysis

- **Calendar**: the history by year, 8 weeks or week, with each day's workout and tags.
- **Analysis**: the mix of recent programming (movements per workout, time domain, priority, load, modality) against the targets, and how often each movement was used.

### Food journal (Beta, decision 0055)

**One choice per person (decision 0063).** In Members, open someone and find "Workouts and Food". Food is Off, Food Assistant (the app answers by itself; two people, chosen under Food, Settings, read everything) or 1:1 coaching (one coach leads and is the only reader). Turning it on puts the Food tab in their app at once; they agree on the start screen before anyone reads or Claude gets anything. Moving between the two keeps what was written, clears the last coach's goal and notes, and asks for their OK again. Workouts is a separate switch.

**The Food page.** At the top: who to contact, messages to check, and AI limits that are getting close, with a button that raises them. People lists everyone who has Food; "1:1 coaching" there also shows use and cost in detail. Suggestions has the patterns and what people say got in their way. Settings has who reads, whole challenges, the free date, the limits and the Claude model.

**Whole challenges.** Food, Settings, "Give Food Assistant to everyone in ..." gives everyone in the challenge the Food tab and a card on Today, also people who join later. "Not now" closes the card, the tab stays. It starts switched off. Coaches, 1:1 clients and people you turned off are left alone. Switched off again, it disappears for people who have not started; whoever started goes on. There is no limit on how many people have it.

**Adults only (decision 0065).** Food Assistant is for people 18 and older. When we don't have a birth date, the app asks before anything else; a no is all that is kept. Members shows "Under 18". If it was a wrong answer, turn Food Assistant on again and the app asks once more. If the birth date says under 18, it can't be turned on. 1:1 coaching stays possible, with a talk first for anyone who may be under 19.

**AI money.** The page shows what is spent this month and where it is heading at the pace of the last seven days. Emails go out when a limit will be reached within a week, at 80%, and when it is reached: for Food Assistant to its two readers, for 1:1 coaching to the head coaches. Someone at 80% of the limit per person gets their own warning. Months are counted in UTC.

Opening someone with 1:1 coaching shows each day with every estimate, alerts, what you sent, the call sheet, the weight trend and the full log. An alert must be closed with a note before the Companion starts again.

**Your balance (decision 0056).** The client's Food tab has a graph without numbers: warm at the top for eating more than they use, blue at the bottom for less. Every day with "That's everything I ate today" ticked and every weigh-in adds color right away. After 7 such days and 5 weigh-ins the line starts as "Your pattern so far"; from about week three it says which side they are probably on and shows the goal band, and around week six it is fairly sure. Missed days fade it a little, nothing starts over. In the client's journal, Balance and weight shows the same graph with the calories behind it. In Settings, choose who sees it (the client by default, or only the coach) and set the goal band. It rests while a safety alert is open and is never shown during pregnancy or breastfeeding, or after an eating disorder.

**No comments on food (decision 0059).** Under an entry the client sees what was understood, and sometimes one question that makes the energy estimate more accurate. The assistant never remarks on the food. It answers only when the client writes a question without food in the same entry. Safety messages stay as they were.

**Numbers (decision 0069).** Macros (protein, carbs, fat), calories and fiber are three separate switches, all off at first; macros show in grams or in percent of the calories. In Food Assistant people switch them on in Food settings, except calories when their weight is low for their height. For a 1:1 client you decide in Journal settings, "Numbers ... sees": None, I choose, or the client chooses. You always see every estimate. A safety alert hides all of them until it is closed.

**Photos.** An entry can have up to 6 photos of one meal. Claude reads them together as one meal, and the coach sees them all under the entry.

**Food Assistant (decisions 0057 and 0060).** Two people read every journal: the coach who talks with people and a backup. People agree to both by name, so choosing someone else later only counts for people who get it after that. When someone is on hold, "We talked" closes the alert and starts the assistant again. Pregnancy or breastfeeding, an eating disorder and kidney disease are not in Food Assistant, and the console doesn't say which of these it was. Diabetes with insulin or pills waits for a talk first. With a low weight for the height (BMI under 19) someone can start and choose "Lose body fat slowly", but it then means eating about even with strength training and protein, and the table says "Low weight, talk with them". After the last free day people can still read and delete their journal; a later date for one person is in their journal, Settings. Extending Food doesn't extend the app membership.

**Patterns (decision 0060).** Each has what we see (only for the assistant), why it matters and ideas (both read by the person). The first one that clearly fits wins, so use "Move up" to change the priority. A pattern counts only while it is switched on. The person chooses between two ideas or neither. To see how it reads, open someone's journal, Your week, "Write it now".

**Messages to check (decision 0060).** Off-topic, rude and inappropriate messages get a fixed, polite answer and wait here, in Needs you and in the journal. "It's fine" closes one. "Write a warning" starts with a draft you can change; the person sees it at the top of Food. "Switch the assistant off" stops Claude for that person until you switch it on again in their journal; they can still write.

### 4.3 Settings

**App use** (console, Data): who opened the app and when, from the Home Screen icon or only the browser, and who may need a hand signing in. Head coaches only. It knows visits from the day recording began (decisions 0074 and 0075).

**Emails** (console, Grow; decision 0081): emails to all members or one challenge, head coaches only. Open one, change it, Save, "Send me a test", then "Schedule for N people" and confirm. To change a scheduled one, take it off the schedule first. People who use the app in Russian get the Russian version if there is one. `{name}` becomes the first name; "Bold, links and buttons" under the email shows the other marks. "Stop emails" next to a name is for someone who asked by message. "Not sent in time" means the server was asleep for more than six hours after the time; choose a new one. Sending from Olga's own address needs the Replit Secrets `MARKETING_SMTP_HOST`, `MARKETING_SMTP_USER`, `MARKETING_SMTP_PASS` and `MARKETING_FROM`; without them the app's mailbox sends, to 200 people at most.

**People** (console, Grow; decision 0082): everyone we know. "Bring in a list" takes a CSV file. First bring in the unsubscribed, bounced and spam lists with "Never email them", then Olga's current clients, then everyone else. Check the columns if the summary looks wrong. "Undo" under "Lists you brought in" takes one back.

**Follow up** (console, Grow): who to write to and why. Write opens a draft; nothing goes out before Send. To be reminded on a day, open someone in People and use "Remind me to write on".

**Results** (console, Grow): counted by the month people signed up in. For Instagram or YouTube on its own line, give each its own link in Members, Invite links.

**Amazon notices** (decision 0082): in Amazon SNS, make a topic, add the HTTPS subscription `https://app.noskovfitness.com/api/fitness/e/notices`, choose the topic for bounces and complaints of the sending domain in SES, and put the topic's ARN in Replit Secrets as `MARKETING_NOTICES_TOPIC` before adding the subscription. It confirms itself.

**How far ahead people can look** (console Settings, and on Program): how many days after today each program shows in the app, moving one day every day. A challenge starts at 7 days; the others show this week and the next two. The server leaves later workouts out; the console always shows the whole plan (decision 0054).

- **Schedule**: training days (default Mon, Tue, Thu, Fri, Sat), default location, the variety window (how many days back the planner looks).
- **Targets**: the share of workouts wanted in each bucket. The sections are the ones of the Level 2 guide's analysis worksheet (decision 0052). Time: heavy day, short (under 5 min), medium (5–10), long (11–20), endurance (over 20). Total reps: low (under 50), medium (50–200), high (over 200). Movements per workout (one, couplet, triplet, four or more), task or time priority, load, modality. Next to each target is the share measured from the published programming (2005 on, first half of 2019 weighted to a quarter); "Use the published mix as my targets" adopts it.
- **Weights**: how the planner ranks candidates (variety gap, movement freshness, weakness focus, benchmark due, week outline).
- **Rules**:
    - Every week: heavy days (default 1), interval or cardio-only days (default 1), most working reps on a heavy day (default 30; a heavier count is never planned), the share of couplets and triplets of 15 minutes or less (default 45%), and bringing back a worksheet movement not used for N days (default 28; 0 = off).
    - Don't repeat a workout within N days (default 180). Benchmarks and coach repeats follow their own schedules.
    - Benchmarks per week (default 1), and one more once every N days (default 28; 0 = never).
    - Days between lift tests (default 14).
    - Longest workout, ever (default 60 minutes); and workouts longer than 40 minutes at most once every 90 days (both numbers are settings), so the large majority stay within 40 minutes.
    - People training together (default 4; used for the equipment check).
    - Avoid the same movement on two consecutive days, but allow it once every N days (default 28).
    - Avoid heavy days back to back, but allow it once every N days (default 28). The two are separate settings.
    - Always on: no heavy lifting the day after a lot of volume for the same muscles (decision 0051).
    - Volume warnings: warn when a workout asks for more than N× a person's most reps of a movement in one workout in 12 months (default 2), from this many reps up (default 30; half for jumping pull-ups and GHD sit-ups); and after this many days with nothing logged (default 30).
- **Workout library**: import or update the published library (safe to repeat); lists the workouts the planner won't propose and why.

### 4.4 How Chalkboard plans (the engine)

Each program is planned on its own: its history is its members' results and its own planned days. For each open training day, in date order:

1. **Candidates**: every programmable workout in the library and history.
2. **Hard filters**: not repeated within the window (unless a due benchmark or coach repeat), not longer than the maximum (and over 40 minutes only once in 90 days), never a third day in a row in the order the workouts were published (the library supplies single workouts, not weeks; two in a row costs a small penalty), equipment exists at the location (fixed weights within one step), benchmark and lift-test limits, the back-to-back rules when their exception was already used inside its window, heavy work the day after a lot of volume for the same muscles (never; decision 0051), more working reps on a heavy day than the setting, and a barbell without a weight in the text until the coach sets how heavy it is (decision 0052).
3. **Score**: how much the workout closes the gaps between the recent mix and the targets (variety), how long since its movements were done (freshness), weakness focus, benchmark or lift test due. Weakness focus favours workouts in a cell flagged Declining or Rarely trained on the Fitness grid, averaged over the family, at most once in any 7 days so balance stays first; the day's note says "works a declining or rarely trained area". Two small bonuses: a couplet or triplet of 15 minutes or less while there are fewer than the setting, and a movement of the guide's worksheet that has not come up for a while.
4. **Penalties**: a big volume jump for at least half of the program (more than the volume-warning multiple of their most reps of a movement in one workout in 12 months, or, when nobody has done the movement in 12 months, twice the warning threshold of it; strong, noted on the day as "big volume jump for N of M"); for new clients and long gaps, a high-skill movement nobody in the program has done in 12 months ("mechanics first", L1) and a 1-rep max of a lift nobody has done in 12 months ("build up with heavy 3-5s first"), both strong; same modality mix as yesterday, back-to-back exceptions (allowed rarely, noted on the day), the same muscles as the day before or after with a lot of volume on one of them, a benchmark earlier in the week than the day kept for it, crowded equipment (fewer than half the group can work at once), a Tabata or every-minute workout within two weeks of the last one, a text that reads as under 2 minutes of work (strong), Turkish get-ups in a metcon (small, or strong if one was done in the last 4 weeks).
5. **Week outline** (soft): the CrossFit Template describes weeks of single elements, couplets and triplets, but calls itself "as much descriptive as prescriptive", and routine is the enemy, so there is no fixed sequence of day types. The outline only makes sure each week has a **heavy day** and an **interval or single monostructural day**, on open days that change week to week (never the same weekday as the week before; the choice is stable when you re-plan). The other days are free: single elements, couplets, triplets and chippers come from the targets. A workout that fits its day gets a bonus set by the "Week outline" weight in Settings (default 20; 0 turns it off). A non-heavy pick on the heavy day costs a penalty, as does a pick that is not cardio only on the cardio day, and so does a second heavy day in a week that already has one ("this week's heavy day is …"). Weeks that already have an approved or done heavy day get no heavy slot.
5. The best scorer is proposed; the next four are its alternatives. The choice becomes part of the picture for the next day.
6. **Short tests get a part B**: a pick that is one bodyweight or monostructural movement and either a max set (strict pull-ups, max reps) or about 6 minutes or less (100 double-unders, a 500 m row, Tabata squats) is only a few minutes of work. The same day gets a second workout: a heavy lift if the week has no heavy day yet (it then counts as the week's heavy day), otherwise a 5–20 minute workout. Sharing a movement with the test is allowed, but a workout without it wins when it scores about as well. Published days that already have a timed practice ("Practice … for 20 minutes, then …") are not short tests. Part B is its own card on the day (with its own alternatives), so it can be swapped, moved or skipped.

**Tags** are computed, never typed (a workout with logged Rx times takes its time domain from their median; it updates when a result is saved or deleted): modality pattern (G gymnastics, W weightlifting, M monostructural; modality follows the load, so bodyweight lunges are G), movement count, time domain (heavy days by their structure: sets of 1–5 or a max lift, with a load; sets of unweighted pull-ups or dips are not a heavy day; the rest by estimated or logged minutes), task or time priority, load (each barbell lift on its own scale), and volume: total reps with every round of an AMRAP, timed stations and Tabatas counted, 16 m = 1 rep. A barbell movement without a weight in the text marks the load as unknown.

**Time estimates**: workouts nobody has logged get an estimated duration from per-rep and pace tables, calibrated on the coach's logged results (75% within 1.5× of the real time, 70% in the right time domain). Imported workouts that list every round and also keep the rep scheme are no longer counted ten times over.

**Benchmarks** come due again after: Girls 150 days, Heroes 240, tests 120, Open workouts 730.

**Lift tests**: each lift (back squat, deadlift, snatch…) comes due for a 1RM/3RM/5RM test 90 days after it was last tested, only on heavy days, at most one test every 14 days.

## 5. Chalkboard: what it knows

Chalkboard → the coach menu item. Four tabs: Map, Ask, Coach, Movements.

### 5.1 Map

What it's for: seeing everything Chalkboard works from.

- About 110 **cards** from 75 documents in the CrossFit manuals folder (L1 and L2 guides, Masters and Kids guides, CrossFit Journal articles), plus your own taught cards.
- 18 **areas** (definitions, heavy days, conditioning, scaling…), each with counts by status: **confirmed** (in use), **proposed** (waiting for you), **disputed** (a disagreement to resolve), **gap** (a known unknown). The Open column links the cards that need you.
- **Search** across all cards.
- **Questions Chalkboard couldn't answer** (from Ask) and **Recent changes**.

### 5.2 A card

- The statement, its strength (hard rule, strong, guidance, background) and who it's for.
- **Sources**: document, section or page, and verbatim quotes. Sources that lean on outside bodies (NSCA, ACSM) are marked; only their CrossFit-voiced points are used.
- **What the engine does with it**, whether that's in use now or planned (with the phase), the current value of any setting it names, and how many planned days its rule shaped in the last 4 weeks.
- **Connections** to other cards (refines, supports, limits, conflicts with, uses, related).
- **Your decision**: Confirm, Proposed, Dispute, Mark as gap, back to the manuals' status, and a note. Every change is logged. A status change records your view; it doesn't change the planner by itself. To change how the planner behaves, use Coach.

### 5.3 Ask

What it's for: asking why the plan looks the way it does, or what Chalkboard knows about something.

- Type a question in plain words. The answer comes **only** from the most related cards, your settings and the selected program's plan two weeks back and ahead (each day with the workout as the app reads it and as written), and links the cards it used. Your own date is sent, so "tomorrow" means your tomorrow.
- If nothing covers the question, it says so plainly, gives a short title for the missing knowledge, and the question appears on the Map under "Questions Chalkboard couldn't answer".
- It points out when a question assumes something the cards contradict.
- Uses Claude Sonnet; about a cent per question. No names or personal results are sent.

### 5.4 Coach (Teach Chalkboard)

What it's for: teaching Chalkboard something new, or correcting it, with a check before anything changes.

1. **You explain** something in your own words (e.g. "For our family, heavy days back to back can happen every three weeks instead of four.").
2. **How I understood it**: Chalkboard restates it, and asks questions if something is unclear.
3. **Draft cards**: one or a few small cards with area, strength, scope and links to existing cards.
4. **What would change**: any setting the teaching implies (now → new, with why). The planner is dry-run on the next four weeks with the new setting and lists the days that would get a different workout. Nothing is saved yet.
5. **Conflicts**: each existing card the teaching contradicts or narrows, with Chalkboard's position: agree (the card should yield), partly (both hold, with a limit), or disagree (it thinks the card is right), with reasons from the card's sources.
6. **You decide**:
    - **Confirm**: the cards become your cards (status confirmed, source "Coach decision" with your words) and the settings change.
    - **Confirm as coach decision**: shown instead of Confirm when Chalkboard disagrees. Same as Confirm, and the overruled card stays linked as a conflict, on record.
    - **Correct it**: write what it got wrong; it redrafts.
    - **Discard**.
7. **Earlier teachings** lists every teaching with its status. **Undo** on a confirmed teaching turns its cards off and puts its settings back, except settings you changed since (those are named and left alone).

Setting changes apply to the next proposals; re-plan on Program to update proposed days.

### 5.5 Movements

- All 75 movements, grouped by pattern (squat, hinge, press, vertical pull…), with a G/W/M filter, search, and how many days the family did each in the last 12 weeks.
- A page per movement: modality, pattern, skill and impact, main stress and what else it works, role (metcon, strength, skill, warm-up), station needs for four people, easier and harder versions, variants and implements, notes.
- For the 13 movements the L1 Movement Guide covers (air squat, front squat, overhead squat, shoulder press, push press, push jerk, deadlift, sumo deadlift high pull, medicine-ball clean, pull-up, thruster, muscle-up, snatch): points of performance (set-up, execution, finish) and common faults with their fix, summarized with the page range.
- Recent workouts that used it, and how many library workouts use it.
- The facts come from the coach's review sheet "Chalkboard - Movement facts". Changes go through Coach.

## 6. Privacy and AI

| What | Sent to Claude? |
|---|---|
| Coaching notes (Today) | The workout, the person's version, age, sex, units, their own earlier results and notes, the coach's note. Never names or emails. Cached; rewritten only when its inputs change. |
| Ask | Cards, settings, the plan (dates, workout names, tags, planner notes). No names or results. |
| Teach | Your explanation, cards, settings. No names or results. |

Without `ANTHROPIC_API_KEY`, coaching notes fall back to built-in ones and Ask and Teach are unavailable.

## 7. Operations

- **Secrets (Replit)**: `DATABASE_URL`, `APP_PASSWORD` (the coach's first-sign-in password), `ANTHROPIC_API_KEY`, `SMOKE_PASSWORD` (for the browser smoke check).
- **Checks**: `pnpm run typecheck` (from the repo root; rebuilds shared types first), `pnpm --filter @workspace/fitness-core test`, the browser smoke check in replit.md.
- **Library**: Settings → Workout library → Update library, or `pnpm --filter @workspace/fitness-db run import:library`.
- **Stored tags** are recomputed automatically once on server start when the way they are computed changes (logged as "Refreshed derived tags").
- **AI note check**: `pnpm --filter @workspace/api-server run check:ai -- --name <first name> --date YYYY-MM-DD` (`--dry` prints the prompt without calling the API).

## 8. Glossary

| Term | Meaning |
|---|---|
| Rx | The workout as prescribed (standard loads). "Your version" is each person's own prescription. |
| Time domain | How long a workout takes: heavy day, short, medium, long, endurance. |
| Modality | G gymnastics (bodyweight), W weightlifting (external load), M monostructural (run, row, bike, rope). |
| Task / time priority | For time (fixed work) / AMRAP or EMOM (fixed time). |
| Benchmark | A named workout repeated irregularly to measure progress (Fran, Cindy, Open workouts, lift maxes). |
| Card | One piece of Chalkboard's knowledge, with sources. |
| Teaching | Something the coach taught Chalkboard on the Coach tab. |
| Proposal | A workout Chalkboard suggests for a day; it becomes the plan only when approved. |

## 9. Change log

| Date | Change |
|---|---|
| 2026-12-23 | New Program screen (Plan, Balance, To check) in the console; the old full planner is gone, its address opens the new screen (decision 0053). |
| 2026-12-14 | First version of the phone app (artifacts/mobile, Expo SDK 58): sign-in, Today with check-in, warm-up, plan and stimulus, offline-safe result logging, History, workout pages, Profile with night colors. |
| 2026-12-14 | Phone app API (`/api/fitness/app/...`): name-and-password sign-in with a bearer token, Today, History, workout page and logging in typed shapes. A result saved again with the same client id returns the first save instead of a duplicate (new column results.client_id). |
| 2026-12-10 | Workouts written as repeated efforts ("10 200-m sandbag runs, rest as needed") are read as 10 efforts of 200 m, each for time; "unbroken" is kept on the movement ("50 Unbroken Double-under"); a pace target such as "250-m row, sub 0:52♀/0:45♂" is no longer mistaken for a load line (the row was dropped). Stored workouts are re-read once on server start. |
| 2026-12-10 | Short tests (a strict pull-up max set, 100 double-unders) get a part B the same day: a heavy lift if the week has none yet, otherwise a 5–20 minute workout, preferably without the test's movement. Short-test days also get the 10–15 minute skill practice. |
| 2026-12-10 | "3 rounds of: 120 Air Squats / Rest 1 min" is read as 3 rounds with 1 minute rest between them (it showed as 3 rounds for time and lost the rest); stored workouts are re-read once on start. Generated titles say "10 efforts" and "3 rounds, rest 1 min" instead of "10 intervals". Propose workouts and Re-plan proposed days start at today: past days keep what they have. |
| 2026-12-10 | Minimal Equipment program: follows the family's program with home versions of each workout (light dumbbells, running, no high-skill gymnastics, heavy days as slow sets); Program shows each day next to the family's workout and what changed. |
| 2026-12-11 | Strength days with several lifts, each with its own sets ("Shoulder press 1-1-1-1-1 / Push press 3-3-3-3-3 / Push jerk 5-5-5-5-5"), keep each lift's sets: shown and copied that way, and logged with one box per set, lift after lift (results show each lift's top and sets). About 40 library workouts were read with the first lift's sets for all; they are re-read once on start. |
| 2026-12-11 | Program → More…: moving a workout onto a day that has one can keep both ("this one first" or "second", e.g. a mile run before the lift) instead of swapping. "Skip, bring back from <date>" skips a day but plans its workout again once, ahead of the engine's picks, on the first training day from that date the rules allow (default two weeks out); already-proposed days are checked right away. New column workouts.repeat_from. |
| 2026-12-12 | Rest written as minutes:seconds or in a sentence ("Resting 1:30 between each round") is read: such workouts show "6 rounds, each for time, resting 1:30 between rounds, of:" on Program and Today instead of "rest as needed"; saved workouts are re-read once on start. New Workouts screen: find any workout (benchmarks, Girls, Heroes, tests and max efforts, lifts, by movement, sort), open it to log it for any date, or (coach) add it to a day before or after that day's workout; a workout not in the library can be written and saved ("Max set strict pull-ups"). Logged results can be edited (Edit next to Delete). |
| 2026-12-12 | Individual Rx for efforts with a set rest ("6 rounds, each for time, resting 1:30") keeps every round and trims each round (40/40 cal → 30/30) instead of dropping rounds, so everyone works and rests together. Timed-work intervals and other rounds still drop rounds. Scaling notes use the movement's full name ("Bike Erg"). |
| 2026-12-09 | Workouts are written as BTWB writes them ("21-15-9 reps, for time of:", "3 rounds for time of:", "Run, 400 m", "Thruster, 95/65 lb"); imported round-by-round lists fold back into their scheme (Open 24.1). Program: **Copy text** on each day, workout text can be selected, drag by the ⠿ handle. Stimulus follows your own earlier times (a 19-minute workout reads as sustained, not 4–12 minutes). Workouts with logged Rx times take their time domain from them again. Individual Rx rounds reps in fives from 10 up and keeps near-identical counts (10 stays 10, 15 stays 15). |
| 2026-11-29 | Fitness → Ten skills: tests in order of preference by location and ability, strength as squat/hinge/press/pull, results readings for endurance/stamina/speed, coach's 1–5 ratings for the practice skills; re-tested quarterly. |
| 2026-11-29 | Program: "+ Run/row" on a rest day adds a monostructural workout only (e.g. a weekend run or row). |
| 2026-11-29 | Dumbbell track: 50/35 lb or the heaviest pair the location has. Fitness: smoothed power curve with the fitness area shaded; Health chart (each year's area over the years). |
| 2026-11-29 | Phase 8b: workout designer. Program → More… → Draft a workout: couplet, triplet, intervals and dumbbell Tabata drafts for the day; the one you pick joins the library. |
| 2026-11-29 | Phase 8a: tracks. A program or an athlete can follow the dumbbell track (barbell and kettlebell movements as dumbbell versions, 50/35 lb per hand); set by the head coach on Athletes. |
| 2026-11-29 | Phase 7 learning: each person's weights follow what they used in their recent results (per movement and implement); empty Usual weights = learned, a number = the coach's setting; Today says why. |
| 2026-11-29 | Levels on Fitness: workout levels from the percentile tables (42 workouts), Fitness Level by 8 categories, imbalances with missing results, lagging gymnastics into weakness work. |
| 2026-11-29 | Timed intervals ("bike 50 s, rest 10 s" …) read as an every-minute clock scored by distance; the Echo bike workout of 2025-08-19 fixed; Find a workout with several words, published dates and filters; Repeat / Plan again limited to a number of times (once by default); distance logged in m, km or mi. |
| 2026-11-28 | Starter tests for new athletes: heavy 5s, max sets, three conditioning tests and the movement check on the first training days; beginner half volume for 2 weeks and no single-rep max for 4; last result and quarterly re-test on Fitness. |
| 2026-11-28 | Coaches of a program (e.g. Olga for her clients) get Athletes, Program, Calendar, Analysis and Settings for their programs, and can log, write in and set weights, weaknesses and conditioning for their athletes. |
| 2026-11-28 | Journal entries on Today (coach); "As written" shown when amounts weren't read, bare machine pieces never proposed; small-room location limit; Ask reads the selected program, the workout text and the coach's date. |
| 2026-11-28 | New clients: location limits (no barbell overhead, strict only, no running route), runs need a route and swims a pool, step-ups onto a bench; planner avoids unfamiliar high skills, first-time 1-rep maxes and big first-time volumes; history import from a BTWB CSV; each program's planning history is its own members' (was everyone's). |
| 2026-11-28 | Athletes and programs: each client gets their own program (coach, days, locations, settings); Athlete dropdown instead of name tabs; Program dropdown on coach pages; access by program. |
| 2026-11-28 | Phone menu folded into ☰ (top right), "Account" instead of your name, warm-up closed by default, today's workout on a grey background. |
| 2026-11-28 | Weakness work in each person's warm-up, from the coach's list and the results; the list is on Fitness. |
| 2026-11-28 | Teens' heavy days: a 1-rep max becomes heavy 3-3-2-2-2 for under-18s unless the coach allows a true 1RM that day. |
| 2026-11-28 | Individual Rx step 1: each person's version scaled to the stimulus window (own pace) and the conditioning ramp, with reasons and a coach switch. |
| 2026-11-28 | Planner v2 step 6: never reproduces a stretch of the published programming. Phase 6 complete. |
| 2026-11-28 | Planner v2 step 5: warm-up complexes (L2), 5-week skill blocks (handstand; muscle-up / pull-up strength) and a weekly light-day skill practice. |
| 2026-11-28 | Heavy days need a load (weighted pull-ups/dips count, unweighted don't); workouts over 40 minutes at most once in 90 days. |
| 2026-11-28 | Planner v2 step 4: Stimulus on Today (intent, completion window, set breaks, checkpoints). |
| 2026-11-28 | Planner v2 step 3: soft week outline: one heavy day and one interval day a week, on changing weekdays (no fixed sequence), with a new weight. |
| 2026-11-28 | Planner v2 step 2: "Why this workout" card on every planned day. |
| 2026-11-28 | Planner v2 step 1: volume-aware picks; every planned day re-checked against the rules where it sits, with a one-tap re-plan. |
| 2026-11-28 | Conditioning level and readiness on Fitness; one-tap check-in on Today. |
| 2026-11-28 | Volume-jump warnings on Program and Today, with three new settings. |
| 2026-11-28 | Fitness: strengths and weaknesses grid (time domain × modality); the planner's weakness focus now uses it, at most once a week. |
| 2026-11-27 | Time estimates: expanded round-by-round workouts fixed, scale recalibrated; stored tags recomputed on next start. |
| 2026-11-27 | Fitness: burpees and lifts from the floor calibrated against BTWB. |
| 2026-11-27 | Fitness: runs, rows, skis and bikes (Concept2 formula, matches BTWB), double-unders, BTWB interval logs, BTWB bodyweight import. |
| 2026-11-27 | Fitness page: body measurements, work and power per result, power-over-duration curve by year, repeated-workout power changes. |
| 2026-11-26 | Back-to-back exceptions split into two settings (heavy days; same movement), 28 days each. |
| 2026-11-26 | Chalkboard Coach (teach, dry-run preview, conflicts, confirm, undo) and Movements pages. |
| 2026-11-26 | Chalkboard Map, Card and Ask; about 110 methodology cards. |
| 2026-11-26 | Methodology fixes: heavy days as their own category, rare back-to-back exceptions, lift re-tests, modality by load, published defaults, occasional Turkish get-ups, coaching cue rules. |
| 2026-11-25 | Time estimates and the published style profile in Settings. |
| 2026-11-24 | Published workout library (about 3,600 workouts) and library cleanup. |
| Earlier | Accounts and roles, Today and logging, History, Program, Calendar, Analysis, Settings, per-person versions, warm-ups, AI coaching notes, plan edits. |

## 10. What's next

See "Chalkboard: the plan" in Drive (02 Plans and design). Phase 5 is in progress: Phases 5 (the athlete picture) and 6 (planner v2) are built. Next: Phase 7, Individual Rx. Later: a smoothed fitness curve with the area shaded, and a 3D health view.
