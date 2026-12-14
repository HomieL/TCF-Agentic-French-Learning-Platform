# Feedback eval: routed via openai-compatible:qwen3-1.7b-grader-lora-v2 (analyze-small-v1)

Set tcf-feedback-synthetic v2, 462 cases, run 2026-12-14T03:38:47.898Z at edf3684.

Served by SGLang 0.5.19 (bf16, triton attention, xgrammar, JSON without free whitespace, deterministic inference), RTX 4090, local; extra request fields {"chat_template_kwargs":{"enable_thinking":false}}.

**Labels: 0 of 462 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 462 cases. Paths: offline 153, model 309.

| Metric | Value |
| --- | --- |
| Error recall | 91.2% (443/486) |
| Correction accuracy | 97.3% (431/443) |
| False correction rate | 6.3% (30/473) |
| Clean-response flag rate | 23.9% (11/46) |
| Trap flag rate | n/a |
| Verdict agreement | 95.9% (443/462) |
| Task agreement | 100.0% (462/462) |
| Unsupported-claim rate | 3.1% (15/488) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 21 | 21 | 100.0% (16/16) | 15.8% (3/19) | 85.7% (18/21) | 0.0% (0/19) | 1651 / 1881 |
| sentence_correction | 60 | 60 | 95.4% (62/65) | 4.6% (3/65) | 95.0% (57/60) | 0.0% (0/65) | 1683 / 2849 |
| short_writing | 47 | 47 | 47.1% (24/51) | 40.0% (16/40) | 85.1% (40/47) | 20.0% (10/50) | 2422 / 3724 |
| translation | 334 | 334 | 96.3% (341/354) | 2.3% (8/349) | 98.2% (328/334) | 1.4% (5/354) | 1717 / 2731 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 36.9% (153/415) |
| Error recall on covered answers | 96.4% (159/165) |
| False correction rate on covered answers | 3.6% (6/165) |

Latency: per case p50 1731 ms, p95 2890 ms; model call p50 1879 ms, p95 3092 ms.
Usage: 309 model calls, 269179 input and 41757 output tokens, $0.0000.

## Misses and false corrections

- `syn-pp2-multi` (model) missed: “pris”
- `syn-aa3-paraphrase` (model) false: “des” → “de”
- `syn-a1-se-presenter-p8-paraphrase` (model) false: “habite Brossard” → “habite à Brossard”
- `syn-a1-imperatif-p7-tense` (model) missed: “continuiez”
- `syn-a1-vouloir-pouvoir-p3-paraphrase` (model) false: “Pourriez” → “Pouvez”
- `syn-a1-commander-p8-paraphrase` (model) false: “aimerais” → “voudrais”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-a1-pronominaux-p7-paraphrase` (model) false: “il” → “et”
- `syn-a2-marqueurs-temps-p4-paraphrase` (model) false: “durant” → “pendant”
- `syn-accord-adjectifs-p8-word-order` (model) missed: “quartier beau”
- `syn-imparfait-vs-pc-p5-paraphrase` (model) false: “sortie du” → “sorti du”
- `syn-b2-subjonctif-conjonctions-p3-paraphrase` (model) false: “ne voie” → “voie”
- `syn-ex-a1-negation-3-partitive` (model) missed: “de la pharmacie”
- `syn-ex-a1-heure-dates-6-article` (offline) missed: “le fête” false: “le” → “la”
- `syn-ex-a1-imperatif-6-missing-article` (model) missed: “prends escalier”
- `syn-ex-pc-auxiliary-5-multi` (model) missed: “L'enfants”
- `syn-ex-a2-conseils-1-multi` (model) missed: “entrepot”
- `syn-ex-a2-conseils-3-agreement` (model) missed: “gratuites pour”
- `syn-ex-b1-plus-que-parfait-1-article` (offline) missed: “l'autres” false: “l'” → “les”
- `syn-ex-b1-plus-que-parfait-4-article` (offline) missed: “le fuite” false: “le” → “la”
- `syn-ex-b1-plus-que-parfait-5-homophone` (offline) missed: “a Moncton” false: “a” → “à”
- `syn-ex-connecteurs-logiques-4-homophone` (offline) missed: “a cause” false: “a” → “à”
- `syn-tatoeba-583311-word-order` (model) missed: “séjour bon”
- `syn-tatoeba-7580192-word-order` (model) missed: “caractère mauvais”
- `syn-writing-a1-negation-1` (model) missed: “des enfants”, “en Toronto”
- `syn-writing-a1-adjectifs-1` (model) missed: “noirs cheveux”, “collegue”
- `syn-writing-a1-adjectifs-2` (model) missed: “une petit”
- `syn-writing-a1-imperatif-1` (model) missed: “cafe” false: “Allons” → “Allons au”
- `syn-writing-a1-imperatif-2` (model) false: “prends pas” → “prends”
- `syn-writing-a1-vouloir-pouvoir-1` (model) missed: “devez”, “apprendre français”
- `syn-writing-a1-vouloir-pouvoir-2` (model) false: “ne peux” → “ne veux”
- `syn-writing-a1-futur-proche-1` (model) missed: “venez”
- `syn-writing-a2-imparfait-1` (model) missed: “des”
- `syn-writing-a2-imparfait-2` (model) missed: “est appelé”
- `syn-writing-accord-adjectifs-1` (model) missed: “jardin petit”
- `syn-writing-accord-adjectifs-2` (model) missed: “un vieille”
- `syn-writing-a2-conseils-1` (model) missed: “oublie”
- `syn-writing-a2-courriel-1` (model) missed: “A tout” false: “en retard” → “dans le retard”
- `syn-writing-a2-courriel-2` (model) missed: “desolée” false: “à tout” → “au”, “mon bail” → “mon loyer”
- `syn-writing-a2-courriel-3` (model) false: “en retard” → “à retard”
- `syn-writing-pp-agreement-1` (model) missed: “le lettre”, “envoyé”, “sont arrivée”
- `syn-writing-pp-agreement-2` (model) missed: “Le facture” false: “à la” → “dans la”
- `syn-writing-pp-agreement-3` (model) false: “payée” → “pagée”, “l'a pas” → “le a pas”
- `syn-writing-b1-plus-que-parfait-1` (model) missed: “trouvé emploi”, “en Edmonton” false: “n'est” → “n'a”
- `syn-writing-si-clauses-1` (model) missed: “se quartier”
- `syn-writing-si-clauses-2` (model) missed: “le banque” false: “appelez” → “contactez”
- `syn-writing-subjonctif-present-2` (model) false: “renouveliez” → “rénoviez”
- `syn-writing-subjonctif-present-3` (model) false: “une fois” → “chaque année”
- `syn-writing-connecteurs-logiques-2` (model) missed: “sont”
- `syn-writing-b2-concession-1` (model) missed: “le nouveaux” false: “isole” → “isoler”
- `syn-writing-b2-concession-2` (model) missed: “à rester” false: “isole” → “isolé”
