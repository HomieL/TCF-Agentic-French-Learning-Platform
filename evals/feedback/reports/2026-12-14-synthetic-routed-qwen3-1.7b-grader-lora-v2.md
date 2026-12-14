# Feedback eval: routed via openai-compatible:qwen3-1.7b-grader-lora-v2 (analyze-small-v1)

Set tcf-feedback-synthetic v1, 328 cases, run 2026-12-14T03:28:38.009Z at edf3684.

Served by SGLang 0.5.19 (bf16, triton attention, xgrammar, JSON without free whitespace, deterministic inference), RTX 4090, local; extra request fields {"chat_template_kwargs":{"enable_thinking":false}}.

**Labels: 0 of 328 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 328 cases. Paths: offline 151, model 177.

| Metric | Value |
| --- | --- |
| Error recall | 97.7% (291/298) |
| Correction accuracy | 98.6% (287/291) |
| False correction rate | 4.0% (12/303) |
| Clean-response flag rate | 30.0% (9/30) |
| Trap flag rate | n/a |
| Verdict agreement | 96.3% (316/328) |
| Task agreement | 100.0% (328/328) |
| Unsupported-claim rate | 1.6% (5/308) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 53 | 53 | 95.8% (46/48) | 6.1% (3/49) | 90.6% (48/53) | 0.0% (0/49) | 1616 / 1937 |
| sentence_correction | 148 | 148 | 97.9% (141/144) | 2.8% (4/145) | 98.6% (146/148) | 1.4% (2/147) | 817 / 1989 |
| translation | 127 | 127 | 98.1% (104/106) | 4.6% (5/109) | 96.1% (122/127) | 2.7% (3/112) | 790 / 2056 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 46.0% (151/328) |
| Error recall on covered answers | 99.3% (150/151) |
| False correction rate on covered answers | 0.7% (1/151) |

Latency: per case p50 798 ms, p95 1994 ms; model call p50 1772 ms, p95 2118 ms.
Usage: 177 model calls, 158400 input and 20547 output tokens, $0.0000.

## Misses and false corrections

- `syn-aa3-paraphrase` (model) false: “des” → “de”
- `syn-a1-se-presenter-p8-paraphrase` (model) false: “habite Brossard” → “habite à Brossard”
- `syn-a1-gouts-p7-paraphrase` (model) false: “aiment” → “attendent”
- `syn-a1-imperatif-p7-tense` (model) missed: “continuiez”
- `syn-a1-vouloir-pouvoir-p3-paraphrase` (model) false: “Pourriez” → “Pouvez”
- `syn-a1-commander-p8-paraphrase` (model) false: “aimerais” → “voudrais”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-a1-pronominaux-p7-paraphrase` (model) false: “il” → “et”
- `syn-a1-futur-proche-p2-tense` (model) missed: “iront”
- `syn-a2-marqueurs-temps-p4-preposition` (model) missed: “depuis”
- `syn-a2-marqueurs-temps-p4-paraphrase` (model) false: “durant” → “pendant”
- `syn-accord-adjectifs-p8-tense` (model) false: “avec” → “de”
- `syn-a2-courriel-p7-person` (model) missed: “pourrions”
- `syn-imparfait-vs-pc-p5-paraphrase` (model) false: “sortie du” → “sorti du”
- `syn-b2-concession-p7-tense` (model) missed: “répondra jamais”
- `syn-b2-subjonctif-conjonctions-p3-paraphrase` (model) false: “ne voie” → “voie”
- `syn-b2-conditionnel-passe-p8-tense` (model) missed: “avait réussi” false: “avait” → “aurait”
