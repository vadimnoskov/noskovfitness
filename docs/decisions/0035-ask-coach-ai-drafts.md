# 0035. AI drafts for Ask Coach, reviewed by a coach

- Date: 2026-12-15
- Status: Accepted
- Decided by: Vadim (Ask Coach in v1 with human review first, 2026-12-12; OK to add an Anthropic API key, 2026-12-15)

## Decision

- When a member asks a question in the Coach tab, Claude writes a draft answer in the background. Only coaches see it, in the console's Messages page, above the answer box.
- The coach chooses **Put in my answer** (then edits and sends it under their own name), **Write again**, or **Discard**. Nothing is ever sent to a member without a coach pressing Send. If no draft appears (no key, or the call failed), **Draft now** asks again; the coach can always just answer.
- One draft per member (`coach_drafts`), for their latest question. A new question replaces it; a coach answer removes it.
- The draft is written from: age, sex, units, program, first-run answers, pause, today's workout, the last 8 results, and the last 12 messages. No names or emails go to Anthropic; the coach adds the greeting.
- The prompt asks for the Noskov Fitness voice: Glassman-style CrossFit, plain words, short, scaling by load/reps/range, slow tempo for light dumbbells, no diets or calorie numbers. Questions about pain, injury, medical conditions, pregnancy, eating disorders or billing get a kind holding answer plus a **note for the coach**.
- Model: Claude Opus 5.5 (`claude-opus-5-5`), effort medium, structured JSON output, with Anthropic's server-side fallback (`fallbacks: "default"`) so a declined request is retried on another model. About 2 to 4 cents a draft; at a few questions a day that's a few dollars a month.
- Off unless `ANTHROPIC_API_KEY` is set in Replit Secrets.

## Why

Human review first keeps every answer Olga's or Vadim's, while the draft saves most of the typing. Opus rather than the cheap Haiku used for Today's coaching notes: these answers go to real people under a coach's name and need judgement, and the volume is small.

What we gave up: sending without review (maybe later, for simple questions, once drafts prove reliable).
