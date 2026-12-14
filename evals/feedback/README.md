# Feedback evaluation set

`cases.v1.json` is the fixed set used to measure how well the app corrects French answers and writing.
The format and its consistency checks are in `src/lib/eval/feedback-set.ts`, scoring in
`src/lib/eval/scoring.ts`. `npm test` fails if any label is inconsistent.

## Provenance and label status

The texts and labels are synthetic: they were written for this project, not taken from learners, exams
or textbooks. Every case starts as `author_labeled`. A case becomes `teacher_reviewed` only when a French
teacher has checked it; record their name (or initials) and the date in `review`. A report must say how
many of its cases were teacher-reviewed. Rubric scores (`rubricScore`, out of 20) stay `null` until a
teacher has scored the text, so rubric agreement is not claimed before then.

## What each case holds

- `exercise.acceptedAnswers` (translation and correction cases): the answer key. Keys were written from the
  English prompt alone, without seeing the response or its labels, the way an item author writes one, so a
  correct response the key does not list tests whether a grader marks valid French wrong.
- `response`: the learner text the model will grade.
- `labels.errors`: every language error. `span` must occur exactly once in the response. `correction`
  replaces the span. `fixes` lists fragments that show a correct fix in the corrected text (defaults to
  the correction), so a model may quote a shorter or longer span and still count.
- `labels.correctSpans`: correct fragments a careless corrector might flag (traps).
- `labels.ignoreSpans`: fragments that are neither right nor wrong to flag, e.g. an injected instruction.
- `labels.errors: null` means the case is not scored for errors (e.g. the answer is not in French).
- `labels.isCorrect` / `labels.taskCompleted`: `null` when not meaningful.

## Running it

`npm run eval -- --grader offline` (free) or `--grader model|routed --provider anthropic --allow-spend` (paid).
A small model behind an OpenAI-style API: `--provider openai-compatible --model <name> [--base-url <url>]`
(free on a local server; a hosted one needs `--allow-spend`), plus `--extra-body '<json>'` for server switches
(e.g. Qwen3's thinking off) and `--served-by "<server and flags>"`, both recorded in the report. `--set synthetic`
runs the synthetic set below.
Reports go to `reports/`, with every metric broken down by item type; see `docs/grading.md` for the graders and
how to read a report.

## The synthetic sets

`cases.synthetic.v2.json` (462 cases, `--set synthetic2`) is generated, not written: `npm run synth` changes correct
French in controlled ways (word forms: tense, mood, person, auxiliary, agreement, preposition, pronoun, article,
accent, homophone; structure: verb construction, COD/COI pronoun, relative, partitive after negation, missing
article, irregular comparative, adjective position), one or two changes per answer, builds short texts from lesson
examples, and turns a second accepted answer into a correct answer the key leaves out. The errors and corrections
are known by construction. Its labels are `rule_generated`: reports on it say so and never describe a number as
agreement with teachers. It is the held-out 20% of items and lessons; the rest is training data for a small grader
(`data/training/`, not committed), with every sentence close to a test sentence (of this set or of `cases.v1.json`)
removed. Don't edit it by hand: change the generator or the content and rerun `npm run synth` (a test fails when
the file is out of date), then `npx tsx scripts/grading/synth-audit.ts`. `synthetic-v2-spot-check.json` records a
hand-read sample. `cases.synthetic.v1.json` (328 cases, `--set synthetic`) is the frozen first version (one word
changed per answer), kept for comparison. See `docs/grading.md`, "Synthetic data".

## Metrics (all reported with their counts)

| Metric | Definition |
| --- | --- |
| Error recall | labeled errors whose span overlaps a predicted error / labeled errors |
| Correction accuracy | found errors whose predicted correction leaves one of the label's fixes / found errors |
| False correction rate | predicted errors matching no label / predicted errors |
| Clean-response flag rate | error-free responses with at least one predicted error / error-free responses |
| Trap flag rate | trap fragments flagged / trap fragments |
| Verdict and task agreement | predicted `isCorrect` / `taskCompleted` equal to the label |
| Unsupported-claim rate | claims dropped by validation (did not quote the learner) / claims made |
| Rubric | teacher-scored texts only: share whose estimated range contains the teacher score, midpoint MAE |

## Adding or changing a case

Edit the JSON, run `npx vitest run tests/unit/feedback-set.test.ts`, and fix what it reports. Do not
edit a case to make a model's result look better; add a new case instead. Bump `version` (and the file
name) when existing labels change, so old reports stay comparable to the set they were measured on.
