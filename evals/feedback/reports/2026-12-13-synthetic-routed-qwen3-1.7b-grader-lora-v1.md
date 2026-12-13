# Feedback eval: routed via openai-compatible:qwen3-1.7b-grader-lora-v1 (analyze-small-v1)

Set tcf-feedback-synthetic v1, 328 cases, run 2026-12-13T20:54:56.702Z at 4ce99ef.

Served by SGLang 0.5.19 (bf16, triton attention, xgrammar, JSON without free whitespace, deterministic inference), RTX 4090, local; extra request fields {"chat_template_kwargs":{"enable_thinking":false}}.

**Labels: 0 of 328 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 328 cases. Paths: offline 150, model 178.

| Metric | Value |
| --- | --- |
| Error recall | 98.7% (294/298) |
| Correction accuracy | 98.6% (290/294) |
| False correction rate | 3.0% (9/303) |
| Clean-response flag rate | 26.7% (8/30) |
| Trap flag rate | n/a |
| Verdict agreement | 96.6% (317/328) |
| Task agreement | 100.0% (328/328) |
| Unsupported-claim rate | 1.3% (4/307) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 53 | 53 | 100.0% (48/48) | 5.9% (3/51) | 94.3% (50/53) | 0.0% (0/51) | 1653 / 1901 |
| sentence_correction | 148 | 148 | 98.6% (142/144) | 2.1% (3/145) | 98.0% (145/148) | 1.4% (2/147) | 1636 / 1925 |
| translation | 127 | 127 | 98.1% (104/106) | 2.8% (3/107) | 96.1% (122/127) | 1.8% (2/109) | 795 / 1927 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 45.7% (150/328) |
| Error recall on covered answers | 99.3% (149/150) |
| False correction rate on covered answers | 0.7% (1/150) |

Latency: per case p50 806 ms, p95 1925 ms; model call p50 1764 ms, p95 1972 ms.
Usage: 178 model calls, 159437 input and 20186 output tokens, $0.0000.

## Misses and false corrections

- `syn-pc2-paraphrase` (model) false: “h” → “heures”
- `syn-a1-avoir-p7-preposition` (model) missed: “sur”
- `syn-a1-imperatif-p7-tense` (model) missed: “continuiez”
- `syn-a1-vouloir-pouvoir-p3-paraphrase` (model) false: “Pourriez” → “Pouvez”
- `syn-a1-commander-p8-paraphrase` (model) false: “aimerais” → “voudrais”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-a1-pronominaux-p7-paraphrase` (model) false: “il” → “et”
- `syn-a2-marqueurs-temps-p4-paraphrase` (model) false: “durant” → “pendant”
- `syn-futur-simple-p6-paraphrase` (model) false: “nous” → “on”
- `syn-imparfait-vs-pc-p5-paraphrase` (model) false: “sortie” → “sorti”
- `syn-b2-concession-p7-tense` (model) missed: “répondra jamais”
- `syn-b2-subjonctif-conjonctions-p3-paraphrase` (model) false: “ne voie” → “voie”
