# Architecture

How the Noskov Fitness pieces fit together: which folder does what, how the apps talk to the API, and where data lives. For the detailed tour of today's screens, tables and the engine, see [MANUAL.md §2](MANUAL.md#2-architecture). Decisions behind this layout are in [decisions/](decisions/README.md).

## The picture

```
   Members and family                    Olga and Vadim
   ┌───────────────────────┐             ┌──────────────────────────┐
   │ Phone app (Expo)      │             │ Coach console (web)      │
   │ artifacts/mobile           │             │ artifacts/noskov-fitness │
   │ iPhone, Android, web  │             │ today's web app,         │
   │ build for review      │             │ regrouped                │
   └──────────┬────────────┘             └────────────┬─────────────┘
              │  HTTPS, JSON, bearer token            │  HTTPS, JSON, cookie
              └──────────────────┬────────────────────┘
                                 ▼
                ┌───────────────────────────────────┐        ┌──────────────────────┐
                │ API server (Express)              │◀──────▶│ Stripe (Phase 2)     │
                │ artifacts/api-server              │webhook │ who has paid         │
                │ sign-in, access, every read and   │        └──────────────────────┘
                │ action, AI calls                  │        ┌──────────────────────┐
                └──────┬──────────────┬─────────────┘───────▶│ Claude API           │
                       │              │                      │ notes, Ask, drafts   │
                       ▼              ▼                      └──────────────────────┘
        ┌────────────────────┐  ┌────────────────────┐       ┌──────────────────────┐
        │ Chalkboard engine  │  │ lib/fitness-db     │       │ Video service        │
        │ lib/fitness-core   │  │ planner I/O, SQL   │       │ Olga's demo clips    │
        │ pure TS, tested    │  └─────────┬──────────┘       │ (played by the app   │
        └────────────────────┘            ▼                  │ directly)            │
                                  PostgreSQL (Replit)        └──────────────────────┘
                                  schema: lib/db
```

Everything talks to one API server, the one we already have. Chalkboard stays the engine that plans and scales workouts. The phone app is a new front end on top of it, and the existing web app becomes the coach console. Later, Stripe tells the API who has paid, and the API decides what each person can see from their client type, plan and any comp.

## Folders

| Folder | What it is | Status |
|---|---|---|
| `artifacts/mobile` | The phone app: Expo (React Native), Expo Router, SDK 58. Runs in Expo Go on our phones during development and as a web build at `/app` on Replit. (The build plan said `apps/mobile`; it lives next to the other Replit artifacts instead.) | Phase 1, in progress |
| `artifacts/noskov-fitness` | Today's web app (Vite, React). Becomes the coach console. | Running |
| `artifacts/api-server` | The API (Express 5). Sign-in, sessions, all reads and coach actions, AI calls. | Running |
| `artifacts/mockup-sandbox` | Replit's component preview sandbox. Not part of the product. | Tooling |
| `lib/fitness-core` | Chalkboard: movement catalog, workout parser, tags, estimates, planner, scaling, warm-ups, knowledge cards. Pure TypeScript with tests. | Running |
| `lib/fitness-db` | SQL for the planner, library import, history import, tag refresh. | Running |
| `lib/db` | Database schema (Drizzle). Replit applies changes on Publish. | Running |
| `lib/api-spec` | OpenAPI spec, the contract between the API and its clients. Generates `lib/api-client-react` (hooks) and `lib/api-zod` (checks). | Running; most responses still untyped |
| `docs` | This file, the manual, decisions. | |

## How the apps talk to the API

- **Coach console:** same origin as the API, signs in with a cookie session (`nf_sid`), as today.
- **Phone app:** no browser cookies in a native app, so it signs in at `POST /api/fitness/app/login` and sends `Authorization: Bearer <token>` (the same 90-day sessions as the cookie). For Phase 1 that is the family's name and password (decision 0021); email codes come in Phase 2.
- **Phone routes** live under `/api/fitness/app/` (`me`, `today`, `history`, `workout`, `results`). They return plain typed shapes built in `artifacts/api-server/src/fitness/app-view.ts`: workout lines already written BTWB style, scores as text, and what the log form needs, so the phone never handles the engine's internal objects. Every response is checked against the spec before it is sent.
- **Saving results twice:** the phone gives each new result its own `clientId`; sending it again returns the first save (`duplicate: true`), so offline retries are safe.
- **One contract:** both use the OpenAPI spec in `lib/api-spec`. Routes the phone uses get typed responses, so a change to the API that breaks the app shows up as a type error in the same pull request.

## Inside the phone app

| Path | What it does |
|---|---|
| `src/app/` | Screens (Expo Router: a file is a screen). `(tabs)/` holds Today, Pod, Progress and Coach; `session.tsx` is the workout clock, `log.tsx` the log sheet; `profile.tsx` (from your initial), `history.tsx` and `workout/[id].tsx` open from Today. |
| `src/lib/api.ts` | Calls `/api/fitness/app/...` with the token; types come from `@workspace/api-zod`. |
| `src/lib/auth.tsx`, `storage.ts` | Sign-in; the token is kept in the phone's secure storage (browser storage on the web build). |
| `src/lib/outbox.ts` | Results are saved on the phone first with their own id, then sent; offline ones are sent later. |
| `src/lib/activity.ts` | Records how the app is used (decision 0074): silent, sent in batches. What may be recorded is the list in `lib/fitness-core/src/members/activity.ts`. |
| `src/lib/theme.tsx` | Brand colors and night colors (on by default in the evening). |

## Where data lives

- **PostgreSQL** on Replit: people, programs, workouts, the plan, results, settings, Chalkboard's knowledge state. Table list in [MANUAL.md §2.2](MANUAL.md#22-main-data).
- **The repo** holds code, the cleaned workout library, methodology cards and docs. Never personal data (names, results, measurements).
- **The phone** keeps a small cache: the week's plan, unsent results (offline logging), and the sign-in token in secure storage.
- **Video service** (Phase 1 step 6) holds Olga's demo clips; the database stores only which clip goes with which movement.

## How a change ships

1. Claude opens a pull request on GitHub with code, tests and docs.
2. Vadim merges it into `main`.
3. The Replit agent pulls `main`, installs, typechecks, runs the tests, pushes the schema in development and checks the screens. It changes no code and does not publish.
4. Vadim publishes in Replit. Replit's commits come back on the `replit-local` branch and are merged into `main` at the start of the next change.

Phone builds for TestFlight and Google Play internal testing come from Expo's build service (EAS) once the developer accounts are ready; small changes can go out as EAS Updates without a new build.
