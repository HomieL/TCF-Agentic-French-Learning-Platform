# TCF Agentic French Learning Platform

Adaptive French learning for the TCF Canada exam, from zero to B2 (target NCLC 7).
It keeps a persistent model of what each learner knows, plans every session from their recurring errors and due reviews,
and uses an LLM only inside a deterministic flow that validates everything the model proposes.

**Live:** <https://frenchlearningplatform.vercel.app> (free; try it as a guest, no sign-up)

## What makes it agentic, and safe

- **Stateful adaptive sessions.** A deterministic planner builds each session from the learner model: the next lesson on a
  63-lesson path, FSRS reviews, recurring errors in an error library, and Beta-Bernoulli mastery per concept.
- **Tool-calling behind a state machine.** Each answer moves through an explicit attempt pipeline. The model (Claude) fills
  constrained steps by calling tools; its proposals are validated against JSON Schema, and claims that do not quote the
  learner's own text are dropped. The model never writes to the database or decides what happens next.
- **AI only where it is needed.** Answers with a key are checked first by an offline analyzer: word alignment plus a French
  lexicon (Lexique 3.83) explains provable errors such as auxiliary, agreement, accents and homophones with no model call
  ([docs/grading.md](docs/grading.md)).
- **Exact exam facts from records, not the model.** TCF structure and the IRCC NCLC table come from a provenance-tracked
  rule store with source URLs and verification dates.
- **Small models first.** Any model behind an OpenAI-style API (a local Ollama, vLLM, Groq) can grade through the
  same pipeline and validator, in one schema-constrained step. Synthetic data with labels known by construction
  (`npm run synth`) gives a held-out eval set and training data for a small grader, with no learner text involved.
  A LoRA fine-tune of Qwen3-1.7B on it raised error recall on the answers it grades from 63.6% to 88.5% on the
  held-out synthetic set and from 48.6% to 60.0% on the hand-written set, at about half the latency; it is not
  promoted, because short free writing is still unsolved ([docs/grading.md](docs/grading.md#lora-v2-the-same-recipe-on-synth-v2)).
- **Measured, not claimed.** Three eval sets (57 author-labeled cases; 328 and 462 rule-generated held-out cases) and a runner
  (`npm run eval`) report correction accuracy, unsupported claims, latency p50/p95, tokens and cost, per item type
  ([evals/feedback/](evals/feedback/)). No case is teacher-reviewed yet.

Stack: Next.js 16, React 19, TypeScript, Postgres (Neon; PGlite locally) with Drizzle, Better Auth, Anthropic Claude
(grading), Google Gemini (exercise generation only; learner text is never sent to it), Vitest and Playwright.

Docs: [design](docs/design.md) · [learning path](docs/curriculum.md) · [grading](docs/grading.md) ·
[vocabulary](docs/vocabulary.md) · [UX](docs/ux.md)

## Run it

```bash
npm install
cp .env.example .env.local   # set BETTER_AUTH_SECRET; add ANTHROPIC_API_KEY for real AI feedback (optional)
npm run dev                  # http://localhost:3000
```

Visitors land on a public page and can **try it as a guest** (no sign-up) or create an account. A guest who
signs up keeps their practice history. Without an Anthropic key the app runs in **Mock AI mode**: exercises
come from the seed bank and feedback is rule-based. Local data lives in `data/pglite` (`npm run db:reset` to
start over).

## Test it

```bash
npm test            # unit + integration (in-memory Postgres, mock model, real Better Auth)
npm run test:e2e    # browser tests (Playwright); first time: npx playwright install chromium
npm run typecheck && npm run lint
```

The budget's concurrency test also runs on a real Postgres, where many connections race for the same cap
(PGlite has one connection, so its "parallel" requests are queued). It drops every table in the target database:

```bash
docker run --rm -d -p 55432:5432 -e POSTGRES_PASSWORD=test postgres:16
PG_TEST_URL=postgres://postgres:test@localhost:55432/postgres npx vitest run tests/integration/budget-postgres.test.ts
```

## Deploy (Vercel + Neon)

1. Create a Neon Postgres database and copy its pooled connection string.
2. Import the repo in Vercel and set environment variables: `DATABASE_URL`, `BETTER_AUTH_SECRET`,
   `BETTER_AUTH_URL` (the production URL), `ANTHROPIC_API_KEY`, optionally `GEMINI_API_KEY` (exercise generation
   only; learner writing is never sent to Gemini), and optionally the Google/GitHub OAuth pairs
   and the spend caps (`GUEST_DAILY_USD`, `USER_DAILY_USD`, `GLOBAL_DAILY_USD`).
3. Deploy. `vercel.json` runs `npm run db:migrate` before each build, pins functions to `pdx1` (Oregon, next to
   the Neon database in us-west-2), and deploys only `main`: other branches have no database configured yet.

Server errors are recorded in the `app_errors` table (no request headers or bodies). To review production errors:
`DATABASE_URL=... npm run errors -- 24` (last 24 hours, grouped by route and message).
Learner problem reports (from "Report a problem" / "Report wrong feedback"): `DATABASE_URL=... npm run feedback -- 7`
(last 7 days; wrong-feedback reports print the exercise, the answer and how it was graded).
Activation and retention: `DATABASE_URL=... npm run metrics -- 28` (learners who started in the last 28 days;
`--json` for machine-readable output). Computed from the learner tables, so there is no tracking to install;
definitions are in `src/lib/domain/product-metrics.ts`.

Real model calls are capped per user and globally per day. Each paid call first reserves its worst-case cost
with a conditional `UPDATE` (spent + reserved + cost <= cap) and then settles to the real cost, so concurrent
requests cannot pass a cap together (`src/lib/services/budget.ts`). Past a cap, requests fall back to the answer
key instead of failing. A failed model call logs its error class, HTTP status and API error type (never prompt or
learner text), so it shows up in the Vercel logs. Guest creation is rate-limited per IP.

## Status

Phase 1 (text-only MVP) is implemented, plus the public-launch groundwork above (auth, guests, spend caps,
landing page, hosted Postgres) and **TCF writing practice**: tasks 1–3 checked against the official word ranges,
with a rubric score range and an NCLC range from the IRCC table. Exam facts live in a provenance-tracked official
rule store (`src/lib/content/official-rules.ts`). A **learning path** takes complete beginners from zero to B2:
63 original lessons in 19 units (explanation, examples with browser speech, vocabulary, tips, curated practice),
taught one at a time inside the daily sessions and gated on mastery; onboarding places learners who already know
some French. The lessons are author-written and not yet teacher-reviewed. **Words**: 3,956 core words A1–B2 (93.9% coverage of held-out public-service texts at B2) as
spaced-repetition flashcards with native-speaker recordings, built from open datasets and reviewed
([docs/vocabulary.md](docs/vocabulary.md)). **Listening**: dictation and listen-and-choose items with the browser's voice.
**Knowledge base**: lessons, words, example sentences, exercises, knowledge points and error types as one set of linked
Postgres records, each with its source, licence and review status, checked for integrity on every deploy and looked up
with plain SQL ([docs/knowledge-base.md](docs/knowledge-base.md)).
**Offline grading**: closed answers that miss the key are explained from a French lexicon when the error is provable,
and only the rest go to the model. Speaking practice, a timed full-section mode and weekly reports are not built yet.
No usage metrics have been measured; feedback quality has only been measured on the author-labeled and synthetic eval
sets above, never against teachers.
