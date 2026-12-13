# Grading

How the app decides whether an answer is right and explains what is wrong, and how each grader is measured.
Status of each part is in [Plan and status](#plan-and-status). Issues: milestone **Grading**.

## Why grading is its own module

Most practice items have an answer key (choice, fill-in, dictation, translation, error correction). Until now
every non-exact answer to a text item went to Claude, and when the model was unavailable (no credit, daily
spend cap) the learner got a generic message and the expected sentence. Two problems follow:

- **Cost and availability.** A model call for a one-word agreement slip is wasteful, and grading quality
  collapses whenever the provider is down or the budget is spent.
- **Feedback quality without a model.** A string comparison says *that* the answer differs, not *what* is
  wrong or *why*.

Most errors on closed items are form errors on a word the learner already chose correctly: gender or number
agreement, the wrong person of the right verb, *avoir* instead of *être*, a missing accent, *le* for *la*.
A French lexicon with morphology can name these exactly, offline, at no cost, and the same way every time.
A model is still needed where judgement is needed: free writing, and answers that may be valid paraphrases
the key does not list.

## Principles

1. **Cheapest reliable grader first.** Answer key, then the offline analyzer, then a model only when the
   offline analyzer is unsure or the item is free writing.
2. **The offline analyzer only claims what it can prove.** It explains an edit only when the lexicon shows
   the two words are forms of the same lemma (or the same word with different accents, or a known pattern
   like the auxiliary). Anything else is reported as "unsure" and handed to the model, or shown as a plain
   comparison with "your answer may still be correct; report it".
3. **Same pipeline, same validation.** Offline errors go through the attempt state machine and the same
   checks as model proposals (the quoted fragment must be in the learner's answer) before anything is written.
4. **Learner text never reaches a provider that may train on it.** Any new hosted model must have a
   contractual no-training term, and `/privacy` must be updated before it receives learner text.
5. **Numbers only from eval runs.** A grader is chosen on metrics from `npm run eval` reports committed to
   this repo, never on reputation or a vendor benchmark.

## Routing

| Item | Grader | Model call |
| --- | --- | --- |
| Choice (MCQ, reading, listening) | Answer key | Never |
| Dictation | Answer key, ignoring punctuation and capitals (they cannot be heard); the offline analyzer adds the explanations it can prove | Never |
| Closed text item, exact match | Answer key | Never |
| Closed text item, offline analyzer **confident** | Offline analyzer | Never |
| Closed text item, offline analyzer **unsure** | Model, when available | Yes |
| Same, model unavailable | Verdict "not matched", the edits the analyzer did explain, the word-by-word comparison, half-weight evidence | No |
| Short writing, TCF tasks | Word-range checks, then model | Yes |

"Confident" and "unsure" are defined in [Offline analyzer](#offline-analyzer). Mastery evidence weights stay
as they are: full weight for a key match, a confident offline result or a model result, half weight for the
unavailable-model fallback.

## Offline analyzer

Location: `src/lib/grading/` (pure, no I/O): `offline.ts` (alignment and classification), `morphology.ts` (the
form table), `index.ts` (`gradeOffline`, the entry point the attempt pipeline and the eval runner share).
Inputs: the learner's answer and the item's accepted answers (a fill-in is compared as the whole sentence,
blank filled in). Output: a proposal in the same shape as a model evaluation, plus `confident`.

### Steps

1. **Pick the closest accepted answer** and align it with the learner's answer word by word (LCS, case and
   punctuation ignored, accents kept, elided forms such as *l'* and *j'* as their own word).
2. **Group the differences into edits:** a run of the learner's words replaced by a run of the key's words,
   a missing run, or an extra run.
3. **Classify each edit** with the lexicon:

| Class | Test | Category | Example explanation |
| --- | --- | --- | --- |
| Auxiliary | A form of *avoir* where the key has *être* (or the reverse), followed by a past participle | grammar | "“aller” forms the passé composé with “être”, not “avoir”: “sommes allés”." |
| Person | Same verb and tense, another person; or the infinitive where the key conjugates | grammar | "“allons” is the form of “aller” that goes with nous (present)." |
| Participle / infinitive | Same verb; infinitive where the key has the past participle after an auxiliary, or the reverse | grammar | "After “ai”, use the past participle “mangé”, not the infinitive “manger”." |
| Agreement | Same adjective, participle or noun; only gender and/or number differ | grammar | "The adjective agrees with the noun: “grande” (feminine singular)." |
| Determiner | Same kind of determiner (definite, indefinite, possessive, demonstrative) in another gender/number, or the form before a vowel | grammar | "“maison” is feminine, so it takes “la”." / "Before a vowel sound, “ma” becomes “mon”: “mon amie”." |
| Contraction | *à le*, *à les*, *de le*, *de les* for *au*, *aux*, *du*, *des* | grammar | "“à le” always merges into “au”." |
| Elision | *je*, *le*, *de*… not shortened before a vowel, or shortened where they should not be | spelling | "Before a vowel sound, “je” becomes “j'”." |
| Negation | Missing *ne* / *n'* | grammar | "French negation has two parts: “ne … pas”." |
| Homophone | Two different words with the same pronunciation in Lexique (not forms of one word) | spelling | "“est” (is, from être) and “et” (and) sound the same. Here it is “est”." |
| Hyphen | The same words with or without hyphens | spelling | "The verb and the pronoun after it are joined with a hyphen: “allez-vous”." |
| Accent | Same letters once accents are removed | spelling | "Watch the accents: “hôpital”." (or, for *a/à*, *ou/où*: different words) |
| Misspelling | Learner word is not in the lexicon and is within 2 edits of the key word | spelling | "Check the spelling: “pourrai”." |
| Other | Different word, tense or mood, word order, missing or extra word | none | (unsure) |

When two forms of one word sound the same (*manger* / *mangé* / *mangez*), the explanation says so: in
dictation that is the whole difficulty. Meanings for homophones come from a short curated list of the grammar
words learners confuse most (`grading/homophones.ts`: *a/à*, *et/est*, *son/sont*, *ces/ses*…), then from the
English gloss in the app's word list. Forms of the same word that sound alike but differ in tense or mood
(*mangerai* / *mangerais*) stay *unsure*.

4. **Decide confidence.** The result is **confident** when every edit has a class other than *Other*, there
   are at most 3 edits, and at least 60% of the words match (hyphenated words counted by their parts). Different lemmas, a different tense, a
   different word order or a missing content word stay *unsure*, because a learner can write a correct
   translation that the key does not list (*dans le parc* for *au parc*).
5. **Write the proposal:** one error per classified edit (`original` = the learner's words, `correction` =
   the key's words; a missing word is anchored to the next word, so the fragment is always the learner's
   own), an English explanation from a template, a hint that does not give the answer, and a concept key when
   the class maps to one (`orthographe_accents`, `accord_adjectifs`, `pp_agreement`, `pc_auxiliary`). It then
   goes through `validateEvaluation` like a model proposal; any fragment that fails validation makes the
   result unsure. Stored with `source: "deterministic"`, provider `offline:v1`; the feedback chip reads
   "No AI: answer key + French dictionary".

Explanations are templates in plain English so they work for A1 learners, and name the rule rather than
the grammar term where possible.

### Lexicon data

`src/lib/content/morph/forms.json` is a form table derived from **Lexique 3.83** (New, Pallier et al.,
http://www.lexique.org, CC BY-SA 4.0): every form of the lemmas in the app's word list, of every grammar word,
and of every other lemma seen at least once per million words in books. That is 19,735 lemma entries and
82,560 forms, about 2.8 MB (570 KB gzipped). Each form has its lemma, part of speech, gender, number and verb
features and Lexique's pronunciation code (for homophones); a noun form whose gender Lexique leaves blank takes
it from the lemma's other forms. Built by
`scripts/grading/build_morph.py` from the same file the vocabulary build downloads; its licence notice is in
the folder's README, and it is credited on `/credits`. Only the server loads it, on first use. Lexique writes
ligatures out (« soeur »), so lookups of « sœur », « cœur » or « œuf » fall back to that spelling.

### What it does not do

- It never judges free writing; it never says an answer is wrong because of a word the key does not use.
- It does not explain tense or mood choices (*passé composé* vs *imparfait*, indicative vs subjunctive,
  future vs conditional), prepositions, pronoun choice or word order; those go to the model.
- A misspelling is only claimed for a word that is not in the table, so a rare real word one letter away
  from the key's word would be called a misspelling. The table keeps every lemma seen at least once per
  million words to make this unlikely.
- It does not produce a score range or an NCLC estimate.
- It claims an agreement error only when the word the form agrees with is in the answer: the nearest noun or
  subject pronoun before it must fit the key's form and not the learner's (« Ma sœur est très grand »). With no
  such word (« Je suis sortie », « Montréal est plus grand ») or an answer that agrees with itself (« Ces
  souliers sont trop petits »), the answer may be a correct variant the key leaves out, so a model judges it.
  The synthetic set found this: before the rule, unlisted gender and number variants were marked wrong.

## Evaluation

`npm run eval -- --grader <grader> [--provider mock|anthropic] [--model <id>] [--allow-spend]` runs the fixed
set (`evals/feedback/cases.v1.json`, see its README) through the same code the app uses (`lib/eval/runner.ts`:
answer key, `gradeOffline`, `analyzeWithModel` with its validation and telemetry, in a throwaway in-memory
database) and writes `evals/feedback/reports/<date>-<grader>[-<model>].json` (per-case results) and `.md`
(summary). Reports are committed. The report records the commit, marked `+dirty` when the code differed.

### Graders compared

| Grader | What runs | Cost |
| --- | --- | --- |
| `offline` | Answer key + offline analyzer only: what a learner gets with no model (unsure answers keep only the edits it explained). Writing cases are not graded. | Free |
| `model` | Answer key, then the model for every other answer | Paid (free on a local model) |
| `routed` | The production routing above: offline when confident, the model otherwise | Paid, less (free on a local model) |

`--provider mock` runs `model` or `routed` against the local stand-in, to check the runner; its numbers say
nothing about quality and are not committed. Small models run through `--provider openai-compatible` (#47, see
[Small models](#small-models-and-training-our-own)).

Paid runs need `--allow-spend`; the runner prints the case count and a cost estimate first and records the
actual tokens and cost from `model_runs`.

### Answer keys in the set

Translation cases carry `exercise.acceptedAnswers`, written **from the English prompt only**, without seeing
the learner response or the labels, the way an item author writes a key. So a correct response that the key
does not list is a real test of whether a grader marks valid French wrong.

### Reported numbers

All metrics in `evals/feedback/README.md`, each with its counts, plus:

- **Offline coverage:** share of non-exact closed answers the offline analyzer handled confidently, and its
  false-correction rate on those.
- **Latency:** p50/p95 per call. **Tokens and cost:** total and per case.
- **Label status:** how many cases are `teacher_reviewed` (0 today). Until a teacher reviews cases, every
  report says the labels are the author's, and no number is described as agreement with teachers.

### First results

[`evals/feedback/reports/2026-12-11-offline.md`](../evals/feedback/reports/2026-12-11-offline.md). The labels
are the author's (0 of 57 teacher-reviewed). Of the 36 closed answers that differ from every key, the offline
analyzer explained 11 by itself (30.6%), with every labeled error on those found, correctly fixed, and no
false correction. The other 25 go to the model in production: they are mostly tense and mood (subjunctive,
*si* clauses, conditional), pronouns, relative pronouns, prepositions and word choice, which this set
deliberately concentrates on; beginner items lean towards the form errors the analyzer covers, but no learner
data measures that yet.

Limits of the set as it stands:
- Every correct response in it matches its key exactly, so it does not test whether a grader marks an
  unlisted correct paraphrase wrong. The synthetic set below does.
- It has no dictation cases, so homophones and hyphens are covered by unit and integration tests
  only. Dictation never reaches a model in production, so it does not affect which grader is promoted.
- No Claude run has been made. A local small model has (see [First local run](#first-local-run-qwen3-17b)).

The same run at `ce53d37`, after the agreement rule and the ligature fix
([`2026-12-13-offline.md`](../evals/feedback/reports/2026-12-13-offline.md)), gives the same numbers: 11 of 36
explained, no false correction.

### Synthetic set

`evals/feedback/cases.synthetic.v1.json`: 328 held-out cases from [synthetic data](#synthetic-data), labels
`rule_generated` (0 teacher-reviewed). Offline run at `ce53d37`
([`2026-12-13-synthetic-offline.md`](../evals/feedback/reports/2026-12-13-synthetic-offline.md)):

| | Fill-in | Sentence correction | Translation | All |
| --- | --- | --- | --- | --- |
| Cases | 53 | 148 | 127 | 328 |
| Error recall (offline only) | 45.8% (22/48) | 51.4% (74/144) | 54.7% (58/106) | 51.7% (154/298) |
| Explained without a model | | | | 45.7% (150/328) |
| Recall on those | | | | 99.3% (149/150) |
| False corrections on those | | | | 0.7% (1/150) |

The one false correction on explained answers is the scorer, not the grader: the answer has two standalone
« a », and a prediction that only names « a » cannot say which. The other 178 answers (tense, mood, person in
context, prepositions, pronouns, correct paraphrases) are what a model has to grade: the slot a small model
competes for.

Building this set found three bugs, each fixed with a test: the agreement over-claim above, « œ » words unknown to
the dictionary, and the scorer placing a short fragment inside another word (« a » in « J'ai »), which had
counted correct explanations as false corrections.

## Synthetic data

`src/lib/grading/synthetic.ts`, built with `npm run synth`. It turns the 407 curated closed items (fill-in,
sentence correction, translation; dictation never reaches a model) into labelled cases without a model, a teacher
or any learner text:

- **Wrong answers with known labels.** One word of the answer key is changed in a controlled way, and the
  change *is* the label: the span, its correction and the class are known by construction. Classes: tense, mood
  (indicative/subjunctive), person, auxiliary, agreement, preposition, pronoun, article, accent, homophone. Verb
  forms come from the Lexique table (`formsOfLemma`, `verbForm`).
- **Correct answers the key leaves out.** For an item with several accepted answers, one is removed from the key
  and used as the response: a "paraphrase" a grader must not mark wrong.
- **Realistic changes only.** Elision follows the change the way a learner writes it (« j'ai » → « je suis »,
  « les appelle » → « l'appelle »); a word is changed as a verb only if it is an auxiliary, has no other reading or
  follows a pronoun; compounds (« rendez-vous »), elided clitics (the « s » of « s'il ») and participles after an
  auxiliary are left alone; present and future are not swapped next to a future time word (« cet automne »).
- **Split by item.** 20% of items (by a hash of the item id) are held out for evaluation, the rest for training,
  so no eval case shares an item with a training example. The output is deterministic.

Output: the eval split as `evals/feedback/cases.synthetic.v1.json` (328 cases, committed, every one passing the
set's label checks), and the train split as `data/training/grading-synth.v1.jsonl` (1,207 chat examples in the
exact prompt format of the OpenAI-compatible provider, with the target evaluation as the reply; not committed).

Limits: each case has a single error; a change can now and then produce another acceptable sentence (a tense that
also fits the English prompt), which is why the labels are `rule_generated` and never reported as
teacher agreement; and the items are the app's own, so the set measures grading of this app's exercises, not
French in general.

## Small models and training our own

The goal is to grade with the smallest model that matches the reference grader, per item type, and not to call
Claude by default.

### OpenAI-compatible provider (built)

`src/lib/llm/openai-compatible.ts` grades through any OpenAI-style `/chat/completions` endpoint: a local Ollama or
llama.cpp server, vLLM, or a hosted service such as Groq. Small models are unreliable at multi-turn tool calling,
so analysis runs in one step:

- the app calls the read-only tools itself (grammar rule, the learner's past errors on the concept) and puts the
  results in the prompt (`analyze-small-v1`, `buildSmallAnalyzePrompt`);
- the reply is constrained to the same `EvaluationSchema` Claude fills through `submit_evaluation`
  (`response_format: json_schema`), and a reply that doesn't parse is sent back once with the problems;
- the output goes through the same `validateEvaluation`, so invented claims are dropped exactly as for Claude.

Locally: `LLM_PROVIDER=openai-compatible SMALL_MODEL_NAME=… [SMALL_MODEL_BASE_URL=…]`. On Vercel it is ignored
unless `SMALL_MODEL_IN_PRODUCTION=1`, which must only be set once `/privacy` names the host, because learner
text goes there. Eval: `npm run eval -- --grader routed --provider openai-compatible --model <name> --set synthetic`
(a local endpoint needs no `--allow-spend`).

Every request carries `max_tokens` (default 2048; an analysis averages a few hundred tokens), so a model that
loops fails in seconds as a truncated reply instead of running into the timeout. Server-specific switches go in
`SMALL_MODEL_EXTRA_BODY` / `--extra-body` (a JSON object merged into each request; it cannot replace the model,
the schema or the cap). The report records the server (`--served-by`) and those fields.

### First local run: Qwen3-1.7B

Qwen3-1.7B (bf16, no fine-tuning) on SGLang 0.5.19 on an RTX 4090, on both sets with the `routed` grader, prompt
`analyze-small-v1`. Reports: [`2026-12-13-routed-qwen3-1.7b.md`](../evals/feedback/reports/2026-12-13-routed-qwen3-1.7b.md),
[`2026-12-13-synthetic-routed-qwen3-1.7b.md`](../evals/feedback/reports/2026-12-13-synthetic-routed-qwen3-1.7b.md).
Labels are the author's (v1) or rule-generated (synthetic); none is teacher-reviewed.

Serving it so that the numbers mean something took three settings, each found by a failed run:

- **Thinking off:** `--extra-body '{"chat_template_kwargs":{"enable_thinking":false}}'`. Qwen3 otherwise thinks
  before answering.
- **No free whitespace in the JSON:** `--constrained-json-disable-any-whitespace`. With xgrammar's default, the
  model tried to close an object before a required field, was not allowed to, and wrote newlines and tabs until
  the cap. Without the flag 43 of 178 calls on the synthetic set failed (every truncated reply inspected in the
  request log ended in whitespace); with it, 1 of 178.
- **Deterministic inference:** `--enable-deterministic-inference`. Without it SGLang does not promise the same
  output for the same request, even at temperature 0, because requests are batched. With it, repeated runs of
  both sets (the committed reports at `7672b47` and an earlier run of the same code) gave identical results on
  every case and identical token counts.

Other server flags used: `--attention-backend triton --sampling-backend pytorch` (the installed flashinfer did not
match the CUDA headers), `--grammar-backend xgrammar`, `--random-seed 0`.

What the model added, routed (offline first, the model for the rest):

| Synthetic set | Fill-in | Sentence correction | Translation | All |
| --- | --- | --- | --- | --- |
| Error recall, offline only | 45.8% (22/48) | 51.4% (74/144) | 54.7% (58/106) | 51.7% (154/298) |
| Error recall, routed | 89.6% (43/48) | 89.6% (129/144) | 94.3% (100/106) | 91.3% (272/298) |
| False corrections, routed | 10.4% (5/48) | 3.0% (4/133) | 9.9% (11/111) | 6.8% (20/292) |
| Verdict agreement, routed | 84.9% (45/53) | 97.3% (144/148) | 85.8% (109/127) | 90.9% (298/328) |

On the answers sent to the model (the offline analyzer's explained answers left out; a failed call counts
against the model):

| Model-graded answers only | v1 (33 answers) | Synthetic (178 answers) |
| --- | --- | --- |
| Error recall | 48.6% (17/35) | 83.1% (123/148) |
| Correct fix when found | 76.5% (13/17) | 85.4% (105/123) |
| False corrections | 19.0% (4/21) | 13.4% (19/142) |
| Correct paraphrases marked wrong | 2 of 3 | 50.0% (15/30) |
| Verdict agreement | 75.8% (25/33) | 83.1% (148/178) |
| Claims dropped by the validator | 18.5% (5/27) | 9.0% (14/156) |
| Failed calls | 0 | 1 |

Latency per model call: p50 3.5 s, p95 6.5 s (v1); p50 3.4 s, p95 4.3 s (synthetic). No cost: the model runs
locally.

Reading it:
- The synthetic set is easier than v1: one error per answer, on the app's own items. v1 has several errors per
  answer and short free writing. On v1's short writing the model found 1 of 10 errors, and all 4 of its false
  corrections on v1 are there; on v1 translations it made none (per-type table in the report).
- The weak point is correct answers the key leaves out: the model marks half of them wrong. That is the case a
  learner notices most, and the one fine-tuning (#52) has examples for.
- Its false corrections (13–19% on its own answers) are far above the offline analyzer's (0 on v1, 1 of 150 on
  synthetic, a scorer ambiguity). Routing keeps the analyzer first for that reason.
- Not promoted for any item type: there is no reference grader run yet to match, and these false-correction
  rates would not pass one.

### LoRA v1: Qwen3-1.7B fine-tuned on the synthetic training split

`scripts/grading/train_lora.py` (TRL `SFTTrainer` + PEFT): LoRA rank 16, alpha 32, dropout 0.05 on all attention
and MLP projections (17.4M trainable parameters, 1.0% of the model), 3 epochs, learning rate 2e-4 cosine, effective
batch 16, seed 0, loss on the assistant reply only, the prompt rendered by the model's chat template with thinking
off exactly as at inference. Data: `grading-synth.v1.jsonl`, 1,161 examples for training and 46 for validation loss
(11 items held out by hash). 614 s on the RTX 4090. Validation loss 0.021, 0.013, 0.010 after each epoch. The
adapter merged into the base is served like any model. Training record (settings, data hash, loss history,
versions): [`2026-12-13-train-qwen3-1.7b-grader-lora-v1.json`](../evals/feedback/reports/2026-12-13-train-qwen3-1.7b-grader-lora-v1.json);
weights are not committed. Eval reports: [`2026-12-13-routed-qwen3-1.7b-grader-lora-v1.md`](../evals/feedback/reports/2026-12-13-routed-qwen3-1.7b-grader-lora-v1.md),
[`2026-12-13-synthetic-routed-qwen3-1.7b-grader-lora-v1.md`](../evals/feedback/reports/2026-12-13-synthetic-routed-qwen3-1.7b-grader-lora-v1.md),
same server settings as above; repeated runs were identical on every case.

Model-graded answers only, base → LoRA v1:

| | v1 (33 answers) | Synthetic (178 answers) |
| --- | --- | --- |
| Error recall | 48.6% (17/35) → 42.9% (15/35) | 83.1% (123/148) → 98.0% (145/148) |
| Correct fix when found | 76.5% (13/17) → 100% (15/15) | 85.4% (105/123) → 97.9% (142/145) |
| False corrections | 19.0% (4/21) → 6.3% (1/16) | 13.4% (19/142) → 5.2% (8/153) |
| Correct paraphrases marked wrong | 2 of 3 → 1 of 3 | 50.0% (15/30) → 26.7% (8/30) |
| Verdict agreement | 75.8% (25/33) → 54.5% (18/33) | 83.1% (148/178) → 93.8% (167/178) |
| Claims dropped by the validator | 18.5% (5/27) → 19.0% (4/21) | 9.0% (14/156) → 2.5% (4/157) |
| Model call p50 | 3.5 s → 1.7 s | 3.4 s → 1.8 s |

Reading it:
- On the synthetic held-out set it is better on every measure. That set is new items, but made by the same
  generator as the training data, so this mostly shows it learned that distribution: one changed word per answer,
  templated summaries. Its replies are also half as long.
- On v1, written by hand, it is more careful but misses more: fewer false corrections and every fix it gives is
  right, but it calls six wrong translations correct. Five are kinds the generator never makes: « je l'ai
  téléphoné » (verb construction), « la ville que je suis née » (relative pronoun), « pas de la viande » (partitive
  after a negation), « pain et fromage » (missing articles), « plus bon » (irregular comparative). One it does make:
  « que tu viens » for the subjunctive. On short writing, which has no training examples, it found 0 of 10 errors.
- Not promoted. Next for #52: training data that covers what v1 shows is missing (errors that are not a one-word
  change, several errors per answer, short writing), then the same comparison. v1 stays the check that the
  synthetic set cannot be.

### Options checked

Checked 2026-12-11. Sources are linked; re-check before relying on any of them.

- **Claude Haiku** is already the grading model: the smallest current Claude model, at $0.10 / $0.50 per
  million input/output tokens.
- **Rule-based checkers.**
  - [Grammalecte](https://grammalecte.net/) (French, GPL 3, v2.3.0 of Dec 2025, maintenance handed to a new
    team in 2026). Shipping it to browsers is distribution under GPL; running it server-side is not, but it is
    Python. A candidate for flagging errors in free writing, later.
  - [LanguageTool](https://github.com/languagetool-org/languagetool) (LGPL). It needs a Java server with
    several GB of RAM. The [public API](https://dev.languagetool.org/public-http-api) is rate-limited
    (20 requests/min) and keeps submitted text, so it is not used for learner text.
- **French correction models on Hugging Face.** The two found are weak:
  [a spelling and punctuation T5](https://huggingface.co/fdemelo/t5-base-spell-correction-fr), and
  [a Lang-8 T5](https://huggingface.co/PoloHuggingface/French_grammar_error_corrector) whose card says it
  fails beyond 10 words. Neither explains its corrections.
- **Small hosted models that do not train on inputs.** These are candidates for the `anthropic` slot in the
  eval, through an OpenAI-compatible adapter:
  - [Groq](https://console.groq.com/docs/legal/services-agreement): no training on inputs by contract.
  - [Mistral](https://docs.mistral.ai/inference/pricing): Ministral 3 3B at $0.10 / $0.10 per million tokens,
    with training opt-out to be switched off.

  Each needs an account and key, and a `/privacy` update before production use.
- **In-browser models (WebLLM).** Qwen3-0.6B needs about 1.4 GB and Ministral 3B about 2.9 GB of GPU memory.
  That is too heavy for phones and a first visit, and their accuracy on learner French is unmeasured.
- **Training our own.** There is still no French learner corpus with error annotations under a usable licence
  (TCFLE-8 has scores, not errors, and is for research), and no GPU in the deployment. The [synthetic
  data](#synthetic-data) removes the first obstacle for this app's own items: 1,207 training examples whose
  targets include an explanation, in the provider's prompt format. The plan (#52) is a LoRA fine-tune of a
  ~1B open model on them, served behind the OpenAI-compatible provider, and promoted per item type only where it
  matches the reference grader on the held-out set. Training and serving need a GPU decision (local or rented)
  that is still open.

## Plan and status

1. [x] **Offline analyzer** (`src/lib/grading/`, morph data, routing in `services/attempts.ts`,
   feedback UI shows its explanations). Issue: #46.
2. [x] **Eval runner** with `offline`, `model` and `routed` graders, blind answer keys, committed reports.
   Issue: #13. Still to do: a `model`/`routed` run. Paraphrases the key omits are now in the synthetic set.
3. [ ] **Small-model comparison** (#47). Done: the OpenAI-compatible provider, `--provider openai-compatible`,
   metrics per item type, and a first local run (Qwen3-1.7B, both sets, deterministic). To do: other small
   models (a 4B, hosted ones); hosted ones need accounts and a `/privacy` update before they see learner text.
4. [x] **Synthetic data** (#51, in part): rule-generated held-out set (328 cases) and training split (1,207
   examples), offline results per item type. Still open in #51: a reference run with a model.
5. [ ] **LoRA-distilled small grader** (#52): fine-tune on the training split, serve behind the provider, promote
   per item type on the held-out set. Done: `scripts/grading/train_lora.py` and LoRA v1 on Qwen3-1.7B (above):
   much better on the synthetic held-out set, mixed on v1. To do: broader training data, then retrain.
6. [ ] **Grammalecte for free writing**, server-side, if the eval shows it adds recall without false
   corrections.
