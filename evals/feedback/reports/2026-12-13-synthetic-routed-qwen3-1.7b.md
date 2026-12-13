# Feedback eval: routed via openai-compatible:qwen3-1.7b (analyze-small-v1)

Set tcf-feedback-synthetic v1, 328 cases, run 2026-12-13T19:55:43.030Z at 7672b47.

Served by SGLang 0.5.19 (bf16, triton attention, xgrammar, JSON without free whitespace, deterministic inference), RTX 4090, local; extra request fields {"chat_template_kwargs":{"enable_thinking":false}}.

**Labels: 0 of 328 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 328 cases. Paths: offline 150, model 177, model_failed 1.

| Metric | Value |
| --- | --- |
| Error recall | 91.3% (272/298) |
| Correction accuracy | 93.0% (253/272) |
| False correction rate | 6.8% (20/292) |
| Clean-response flag rate | 50.0% (15/30) |
| Trap flag rate | n/a |
| Verdict agreement | 90.9% (298/328) |
| Task agreement | 60.7% (199/328) |
| Unsupported-claim rate | 4.6% (14/306) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 53 | 53 | 89.6% (43/48) | 10.4% (5/48) | 84.9% (45/53) | 4.0% (2/50) | 2852 / 4780 |
| sentence_correction | 148 | 148 | 89.6% (129/144) | 3.0% (4/133) | 97.3% (144/148) | 5.7% (8/141) | 1429 / 4111 |
| translation | 127 | 127 | 94.3% (100/106) | 9.9% (11/111) | 85.8% (109/127) | 3.5% (4/115) | 1770 / 4393 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 45.7% (150/328) |
| Error recall on covered answers | 99.3% (149/150) |
| False correction rate on covered answers | 0.7% (1/150) |

Latency: per case p50 1715 ms, p95 4226 ms; model call p50 3467 ms, p95 4627 ms.
Usage: 178 model calls, 159437 input and 41511 output tokens, $0.0000.

## Misses and false corrections

- `syn-ip3-mood` (model) missed: “ait sonné”
- `syn-sj2-mood` (model) missed: “viens”
- `syn-sj2-preposition` (model) missed: “chez”
- `syn-po2-tense` (model) missed: “J'irais”
- `syn-po3-paraphrase` (model) false: “chaque” → “tous les”
- `syn-a1-se-presenter-p8-paraphrase` (model) false: “J'habite Brossard.” → “J'habite à Brossard.”
- `syn-a1-avoir-p7-preposition` (model) missed: “sur” false: “cuisine” → “la cuisine”
- `syn-a1-verbes-er-p6-paraphrase` (model) false: “On cherche une garderie.” → “Nous cherchons une garderie.”
- `syn-a1-imperatif-p7-paraphrase` (model) false: “puis continuez” → “allez”
- `syn-a1-vouloir-pouvoir-p3-tense` (model) missed: “Pourrez”
- `syn-a1-vouloir-pouvoir-p3-paraphrase` (model) false: “Pourriez” → “Pouvez”
- `syn-a1-vouloir-pouvoir-p8-tense` (model) missed: “pouvions”
- `syn-a1-vouloir-pouvoir-p8-mood` (model) missed: “puissions”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-a1-pronominaux-p7-paraphrase` (model) false: “il s'habille” → “s'habille”
- `syn-a1-pronominaux-p8-paraphrase` (model) false: “le” → “les”
- `syn-a1-meteo-p3-tense` (model) missed: “pleuvra”
- `syn-a1-meteo-p3-mood` (model) missed: “pleuve”
- `syn-a1-futur-proche-p2-tense` (model) missed: “iront”
- `syn-a1-futur-proche-p8-paraphrase` (model) false: “Je viens d'arriver chez moi” → “Je viens d'arriver à la maison”
- `syn-a1-passe-compose-p3-tense` (model) missed: “avais” false: “bu” → “as”
- `syn-a2-marqueurs-temps-p4-paraphrase` (model) false: “durant” → “pendant”
- `syn-accord-adjectifs-p8-article` (model) missed: “du”
- `syn-comparatifs-p5-paraphrase` (model) false: “plus claire” → “plus lumineuse”
- `syn-comparatifs-p8-tense` (model) missed: “gagnait”
- `syn-futur-simple-p6-paraphrase` (model) false: “Samedi, nous pourrons visiter l'appartement.” → “Samedi, on pourra visiter l'appartement.”
- `syn-a2-conseils-p6-paraphrase` (model) false: “je contacterais” → “je téléphonerais”
- `syn-imparfait-vs-pc-p5-article` (model) missed: “des” false: “métro” → “du métro”
- `syn-si-clauses-p6-mood` (model) missed: “fasse”
- `syn-subjonctif-present-p6-tense` (model) missed: “faudrait”
- `syn-subjonctif-present-p6-preposition` (model) missed: “en”
- `syn-b1-opinion-p7-mood` (model) missed: “croie”
- `syn-pronoms-relatifs-p6-pronoun` (model) missed: “qu'”
- `syn-pronoms-relatifs-p6-preposition` (model) missed: “à” false: “qui” → “que”
- `syn-pronoms-relatifs-p6-mood` (model) missed: “soit”
- `syn-connecteurs-logiques-p4-paraphrase` (model) false: “donc” → “par conséquent”
- `syn-b1-gerondif-p7-article` (model_failed) missed: “des”
- `syn-b2-subjonctif-conjonctions-p3-paraphrase` (model) false: “ne voie” → “voie”
- `syn-b2-subjonctif-conjonctions-p8-agreement` (model) missed: “appelée sa”
- `syn-b2-subjonctif-conjonctions-p8-mood` (model) missed: “ait appelé”
- `syn-b2-conditionnel-passe-p8-paraphrase` (model) false: “Elle aurait réussi l'examen si elle avait étudié.” → “Elle aurait réussi son examen si elle avait étudié.”
