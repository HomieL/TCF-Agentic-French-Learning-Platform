# TCF Agentic French Learning Platform

Adaptive French learning system for TCF Canada (target: NCLC 7 in all four skills).
Full design: `docs/design.md`. Read it before making architectural decisions.

## Current status

Phase 1 (text-only MVP) implemented: onboarding, deterministic planner, adaptive sessions (drill / reading /
writing; planner-v4 dropped the required reflection for an optional summary note, `lesson_sessions.note`), attempt pipeline state machine, Claude tool-calling analysis with validated proposals,
error library with dedupe, Beta-Bernoulli mastery, FSRS reviews, progress + model telemetry.
Public-launch groundwork: Better Auth (email, optional Google/GitHub, anonymous guests whose data moves to
the account on sign-up), per-request users, daily spend caps on Claude calls (reserve-then-settle, `services/budget.ts`), landing page, hosted Postgres
via `DATABASE_URL` (Neon), Vercel build config.
TCF writing practice: Layer 1 official rule store (`content/official-rules.ts`, seeded into `official_rules`;
FEI exam structure + IRCC NCLC table, with source URL and verification date), tasks 1–3 with original prompts,
official word-range checks (« A1 non atteint » short-circuits with no model call), a validated rubric estimate
(`llm/writing-assessment.ts`: score range out of 20, min width 3, evidence must be verbatim), NCLC from the IRCC
table only, and language errors through the normal attempt pipeline.
AI providers: grading (analysis + writing rubric, i.e. everything that carries learner text) runs on Claude
(default `claude-haiku-5-5`); with `GEMINI_API_KEY`, exercise generation is routed to Gemini's free tier via
`RoutedProvider` (`llm/index.ts`), which strips `recentErrors` because they quote learner text. Never send
learner-written content to Gemini: its free tier lets Google train on and human-review inputs.
Account basics: /account (JSON export of all learner data; deletion via Better Auth `deleteUser` + `deleteLearnerData`,
which anonymizes model_runs instead of deleting them so spend caps cannot be reset), /privacy (must stay in sync
with what the code sends where), planning progress status, and server-error capture in `app_errors` (from
`handle()` 5xx and `src/instrumentation.ts` onRequestError; no headers or bodies stored; read with `npm run errors`).
In-app problem reports (`feedback_reports`; footer "Report a problem" and "Report wrong feedback" under graded answers, linked
to the attempt; 20/day per learner; learner data, so exported/moved/deleted with it; read with `npm run feedback`).
Product metrics (`npm run metrics`): funnel, activation, D1/W1 retention and active learners, derived from the learner
tables (`domain/product-metrics.ts` holds the definitions); no event tracking or analytics script.
Fixed feedback eval set: `evals/feedback/cases.v1.json` (57 synthetic cases: 46 sentences, 3 short writing, 3 TCF tasks, 5 adversarial; all `author_labeled`; format/checks in
`lib/eval/feedback-set.ts`, metrics in `lib/eval/scoring.ts`; translation cases carry answer keys written blind from the prompt). Runner: `npm run eval -- --grader offline|model|routed`
(`lib/eval/runner.ts`; reports committed in `evals/feedback/reports/`; paid providers need `--allow-spend`). Never claim teacher agreement until cases are `teacher_reviewed`.
Synthetic grading data (`npm run synth`, `lib/grading/synthetic.ts` + `structural.ts`, synth-v2): controlled changes to correct French give
wrong answers with known labels: word forms (tense, mood, person, auxiliary, agreement, preposition, pronoun, article, accent, homophone) and
structure (verb construction, COD/COI, relative, partitive after negation, missing article, irregular comparative, adjective position), one or
two per answer, plus short texts from lesson examples and correct answers the key leaves out. Sources: bank items, lesson examples, and
reviewed Tatoeba sentences (structure only). A rule fires only where the change is certainly wrong. Split by item/lesson; no training example
is close to any test sentence (synthetic eval or hand set); classes capped. `evals/feedback/cases.synthetic.v2.json` (462, `--set synthetic2`;
v1's 328 kept as `--set synthetic`) and `data/training/grading-synth.v2.jsonl` (3,231, not committed). Check with
`npx tsx scripts/grading/synth-audit.ts` (schema/validator, duplicates, offline-grader cross-check) and the hand-read
`evals/feedback/synthetic-v2-spot-check.json`. Eval reports break every metric down by item type.
Small models: `llm/openai-compatible.ts` grades through any OpenAI-style API (Ollama, llama.cpp, vLLM, Groq) in one JSON-schema step with the
tools prefetched, through the same validator; `LLM_PROVIDER=openai-compatible` locally; on Vercel only with `SMALL_MODEL_IN_PRODUCTION=1`, set
after /privacy names the host. Goal: grade with the smallest model that matches, per item type; don't default to Claude.
First local run: Qwen3-1.7B on SGLang (thinking off via `--extra-body`, `--constrained-json-disable-any-whitespace`,
deterministic inference), both sets, reports in `evals/feedback/reports/` and numbers in `docs/grading.md`; not promoted.
LoRA v1 (`scripts/grading/train_lora.py`, Qwen3-1.7B, 3 epochs on the synthetic train split, weights not committed):
better on every synthetic metric, but on v1 it calls six wrong answers correct, mostly error kinds the generator never makes; not promoted. (Its training data had four
items close to v1 hand cases; synth-v2 removes such overlap.) LoRA v2 (same recipe on synth-v2): recall on model-graded answers
42.9% → 60.0% on v1 and 59.5% → 88.5% on synthetic v2, catches the structural errors v1 missed, but short writing is still unsolved
(0 of 10 on v1) and it has more false corrections than v1 on the hand set; not promoted. Numbers in `docs/grading.md`.
Grading (`docs/grading.md`, milestone Grading): closed text items that miss the key go first to the offline analyzer (`lib/grading/`: word alignment +
a Lexique 3.83 form table in `content/morph/`, CC BY-SA), which explains provable form errors (auxiliary, person, agreement, determiners, elision,
negation, accents, misspellings, homophones via Lexique pronunciations, hyphens) with no model call; anything else is "unsure" and goes to the model.
Dictation ignores punctuation and capitals.
Learning path (zero → B2, `docs/curriculum.md`): 63 lessons in `content/curriculum/` (one knowledge point each; order from the
Eaquals/CIEP CEFR inventory + MIFI programme-cadre; original text, not teacher-reviewed), learner placement on the profile
(`starting_level`), `lesson_progress` (learner data), decisions in `domain/curriculum.ts` (resume / new / consolidate, gated on
mastery), a `lesson` block in sessions with the lesson's curated practice, `/learn` pages, browser speech on lesson text only.
Drills, reading and writing only use unlocked concepts. Closed items fall back to their answer key (weaker evidence) when the model
is unavailable. Check content with `npx tsx scripts/check-curriculum.ts [file]`.
Words (`docs/vocabulary.md`, coverage in `docs/content-quality.md`): 3,956 core words A1–B2 (incl. a 365-word life-in-Canada supplement) built by `scripts/vocab/build_vocab.py` from FLELex (levels, CC BY-NC-SA),
Lexique, WikDict, Tatoeba examples and Lingua Libre native recordings, corrected by review files in `scripts/vocab/review/`
(per-lemma; reviewed examples frozen); three data files in `content/vocab/`, one per licence. Learner cards in `vocab_cards`
(FSRS, learner data), lesson words carded when a lesson is taught, core words opened level by level (`domain/vocab.ts`), `/words`.
Listening: `listen_choice` and `dictation` items derived from lesson examples, graded deterministically, browser voice only.
Knowledge base (`docs/knowledge-base.md`, #43): Layer 2 as records in Postgres (`kb_sources`, `kb_items`, `kb_links`, `kb_builds`), built
deterministically from the content files by `content/kb/` (12,239 records: concepts, lessons, words, examples, exercises, error types;
10,008 typed links) with source, licence, layer, review status and version on each; integrity checks (`content/kb/integrity.ts`) gate the
seed, which replaces the base in one transaction only when the build hash changes. The DB enforces layer = source's layer (composite FK)
and synthetic ⇒ unreviewed (CHECK). Lookup in `services/knowledge-base.ts` (by concept, head word, kind/level/tag; fixed order, no
embeddings); `npm run kb -- check|concept|word|find|sources`. Used by the error library (rule examples + lesson link); grading tools unchanged.
UI (`docs/ux.md`): focus-mode sessions (lesson as short cards, one question at a time, Continue/Enter, lesson notes drawer,
summary), app shell with a sidebar (bottom bar on phones), Today = plan card + primary button with a side rail, session side panel (outline + notes); lesson prose marks French `{…}`, wrong forms `{!…}` and rule titles `# Title` (`content/rich-text.ts`), rendered as rule cards (lead line + `- ` bullets) with playable French and glossary grids; practice items name their `rule` and a few are `check: true` (optional collapsible quick check on that rule card), the rest form a final quiz, 3-step onboarding, keyboard flashcards with
interval previews, Practice hub; tokens in `globals.css`, Lexend + Source Sans 3 via next/font.
Not yet: speaking practice, real listening audio for sentences, full 60-minute section mode, weekly reports, a Claude eval run, other small models (#47), a promoted LoRA grader (#52).

## Layout

- `src/lib/domain/` pure logic (planner, mastery, FSRS, validation, attempt state machine). No I/O.
- `src/lib/llm/` provider interface, Claude provider, mock provider, prompts (versioned), schemas + proposal validation.
- `src/lib/services/` orchestration over the db (PGlite locally, Postgres when `DATABASE_URL` is set; Drizzle).
  API routes in `src/app/api/` are thin wrappers over `handle(req, …)`, which requires a session.
- Auth: `src/lib/auth.ts` (server), `src/lib/auth-client.ts` (browser), `src/lib/session.ts` (`requireUser` for pages).
  Only routes that call the model ask for `aiProvider()`, which applies the spend budget (`services/budget.ts`).
- On Windows, run vitest from an uppercase `C:\` path: a lowercase `c:\` cwd loads vitest twice and every suite fails.
- Tests: `npm test` (vitest unit + integration on in-memory Postgres), `npm run test:e2e` (Playwright, mock provider),
  `npm run smoke -- <url>` (HTTP walkthrough against a throwaway server).
- Schema change: edit `src/lib/db/schema.ts`, then `npm run db:generate`.

## Workflow

Test every feature (unit/integration + e2e) before calling it done. After major changes, start `npm run dev`
for the user to try manually.

## Non-negotiable design rules

- **Deterministic state machine owns the flow.** The LLM fills constrained steps and calls explicit tools; it never drives the app loop on its own.
- **Model output never mutates persistent state directly.** LLM responses are validated against JSON Schema, then the application applies proposed mutations.
- **Exact exam facts (timing, NCLC tables, thresholds) come from deterministic lookup** over versioned, provenance-tracked records — never from semantic retrieval or model knowledge.
- **Keep the four data layers separate:** official rules, curated language knowledge, learner data, synthetic content. Synthetic content never silently becomes trusted content.
- **Report uncertainty, not false precision.** No phoneme-level pronunciation scores; NCLC estimates are ranges with confidence.
- **Modular monolith.** No Kubernetes, Kafka, microservices, separate vector DB, or multi-agent setups.
- No copyrighted textbook content or live exam-recall material.

## Resume alignment

The resume describes this project as "TCF Agentic French Learning Platform" with five bullets. Prioritize work
that makes them true, in the order of the roadmap issues named here:
1. Production platform, beginner to B2: adaptive planner on per-concept Beta-Bernoulli mastery, error library, FSRS
   (built; production AI grading must work, #4).
2. Cost-tiered routing: offline grader (LCS alignment + 82,560-form lexicon, ~1 ms, no tokens) escalating only
   judgment cases to an LLM (built, #46).
3. Synthetic data pipeline (16 rule-verified error classes, 3.1K examples) and a LoRA fine-tuned Qwen3-1.7B served on
   SGLang (schema-constrained, deterministic) behind an OpenAI-compatible API; on held-out escalated answers recall
   63.6% → 88.5%, false corrections 13.6% → 7.8%, p50 latency 3.5 s → 1.9 s (built, `docs/grading.md` LoRA v2; resume
   bullet rewritten 2026-12-13 to match). Not yet: Haiku baseline (#51), per-type promotion (#52), short writing.
4. LLM grading inside a deterministic state machine with three typed tools and verbatim-quote validation (built);
   generation moved to a faster model, 94 s to 9 s (single measured calls, commit 6cb8bc7).
5. Auth, quotas and a knowledge base on Postgres: transactional guest-to-account move (built), reserve-then-settle
   spend accounting (#50, built), provenance-tracked knowledge base with deterministic retrieval (#43, built: `docs/knowledge-base.md`).

Never invent metrics: any number must come from real, reproducible measurements recorded in this repo.

## Stack

Next.js 16 + React 19 + TypeScript, Postgres via PGlite (embedded; swap driver for hosted Postgres), Drizzle,
ts-fsrs, Zod, Anthropic SDK (`claude-haiku-5-5` for grading), Google GenAI SDK (Gemini, exercise generation only), Vitest + Playwright.

@AGENTS.md
