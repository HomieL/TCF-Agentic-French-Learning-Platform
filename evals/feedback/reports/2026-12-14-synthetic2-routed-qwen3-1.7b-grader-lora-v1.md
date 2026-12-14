# Feedback eval: routed via openai-compatible:qwen3-1.7b-grader-lora-v1 (analyze-small-v1)

Set tcf-feedback-synthetic v2, 462 cases, run 2026-12-14T03:47:40.095Z at edf3684.

Served by SGLang 0.5.19 (bf16, triton attention, xgrammar, JSON without free whitespace, deterministic inference), RTX 4090, local; extra request fields {"chat_template_kwargs":{"enable_thinking":false}}.

**Labels: 0 of 462 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 462 cases. Paths: offline 153, model 309.

| Metric | Value |
| --- | --- |
| Error recall | 72.0% (350/486) |
| Correction accuracy | 92.6% (324/350) |
| False correction rate | 6.9% (26/376) |
| Clean-response flag rate | 30.4% (14/46) |
| Trap flag rate | n/a |
| Verdict agreement | 91.1% (421/462) |
| Task agreement | 100.0% (462/462) |
| Unsupported-claim rate | 11.5% (49/425) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 21 | 21 | 93.8% (15/16) | 25.0% (5/20) | 71.4% (15/21) | 0.0% (0/20) | 1650 / 2011 |
| sentence_correction | 60 | 60 | 84.6% (55/65) | 5.2% (3/58) | 93.3% (56/60) | 1.7% (1/59) | 1653 / 1935 |
| short_writing | 47 | 47 | 23.5% (12/51) | 47.8% (11/23) | 80.9% (38/47) | 39.5% (15/38) | 1773 / 1983 |
| translation | 334 | 334 | 75.7% (268/354) | 2.5% (7/275) | 93.4% (312/334) | 10.7% (33/308) | 1555 / 1884 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 36.9% (153/415) |
| Error recall on covered answers | 96.4% (159/165) |
| False correction rate on covered answers | 3.6% (6/165) |

Latency: per case p50 1616 ms, p95 1929 ms; model call p50 1713 ms, p95 1962 ms.
Usage: 309 model calls, 269179 input and 34352 output tokens, $0.0000.

## Misses and false corrections

- `syn-pc2-paraphrase` (model) false: “h” → “heures”
- `syn-pp2-multi` (model) missed: “pris”
- `syn-po3-pronoun` (model) missed: “leur appelle”
- `syn-cl1-paraphrase` (model) false: “néanmoins” → “cependant”
- `syn-a1-imperatif-p7-tense` (model) missed: “continuiez”
- `syn-a1-imperatif-p7-missing-article` (model) missed: “Traversez pont”
- `syn-a1-vouloir-pouvoir-p3-paraphrase` (model) false: “Pourriez” → “Pouvez”
- `syn-a1-vouloir-pouvoir-p6-multi` (model) missed: “se”
- `syn-a1-commander-p8-construction` (model) missed: “aimerais de payer”
- `syn-a1-commander-p8-paraphrase` (model) false: “aimerais” → “voudrais”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-a1-pronominaux-p7-multi` (model) missed: “habillait”
- `syn-a1-pronominaux-p7-paraphrase` (model) false: “il” → “et”
- `syn-a1-futur-proche-p8-multi` (model) missed: “j'irai”
- `syn-a2-marqueurs-temps-p4-paraphrase` (model) false: “durant” → “pendant”
- `syn-accord-adjectifs-p8-word-order` (model) missed: “quartier beau”
- `syn-comparatifs-p2-comparative` (model) missed: “plus bien”
- `syn-a2-conseils-p6-missing-article` (model) missed: “contacterais syndicat”
- `syn-a2-conseils-p8-multi` (model) missed: “se”
- `syn-a2-connecteurs-simples-p7-multi` (model) missed: “mettais”
- `syn-orthographe-accents-p7-multi` (model) missed: “à rester”
- `syn-orthographe-accents-p8-multi` (model) missed: “téléphoné la”
- `syn-imparfait-vs-pc-p5-paraphrase` (model) false: “sortie” → “sorti”
- `syn-si-clauses-p6-multi` (model) missed: “allions”
- `syn-b1-opinion-p8-multi` (model) missed: “soyez”
- `syn-connecteurs-logiques-p4-paraphrase` (model) false: “ainsi” → “par conséquent”
- `syn-b1-gerondif-p7-multi` (model) missed: “à”
- `syn-b2-subjonctif-conjonctions-p3-paraphrase` (model) false: “ne voie” → “voie”
- `syn-b2-subjonctif-conjonctions-p8-missing-article` (model) missed: “signé contrat”
- `syn-b2-conditionnel-passe-p8-missing-article` (model) missed: “réussi examen”
- `syn-ex-a1-negation-3-partitive` (model) missed: “de la pharmacie”
- `syn-ex-a1-negation-3-multi` (model) missed: “de la pharmacie”
- `syn-ex-a1-negation-4-partitive` (model) missed: “des enfants”
- `syn-ex-a1-negation-4-multi` (model) missed: “des enfants”
- `syn-ex-a1-heure-dates-6-article` (offline) missed: “le fête” false: “le” → “la”
- `syn-ex-a1-heure-dates-7-multi` (model) missed: “à septembre”
- `syn-ex-a1-adjectifs-5-word-order` (model) missed: “noirs cheveux”
- `syn-ex-a1-adjectifs-7-multi` (model) missed: “drole”
- `syn-ex-a1-imperatif-2-preposition` (model) missed: “à”
- `syn-ex-a1-imperatif-3-missing-article` (model) missed: “Prenez ligne”
- `syn-ex-a1-imperatif-3-word-order` (model) missed: “verte ligne”
- `syn-ex-a1-imperatif-4-multi` (model) missed: “plaira”
- `syn-ex-a1-imperatif-6-missing-article` (model) missed: “prends escalier”
- `syn-ex-a1-vouloir-pouvoir-1-missing-article` (model) missed: “apprendre français”
- `syn-ex-a1-vouloir-pouvoir-5-multi` (model) missed: “le”
- `syn-ex-a1-futur-proche-5-multi` (model) missed: “à”
- `syn-ex-pc-auxiliary-5-multi` (model) missed: “L'enfants”
- `syn-ex-pc-auxiliary-6-missing-article` (model) missed: “pris train”
- `syn-ex-pc-auxiliary-6-multi` (model) missed: “pris train”
- `syn-ex-a2-imparfait-3-missing-article` (model) missed: “travaillais soir”
- `syn-ex-a2-imparfait-3-multi` (model) missed: “travaillais soir”
- `syn-ex-a2-imparfait-7-multi` (model) missed: “faut”
- `syn-ex-accord-adjectifs-5-multi` (model) missed: “suis”
- `syn-ex-a2-conseils-1-multi` (model) missed: “entrepot”
- `syn-ex-a2-conseils-3-tense` (model) missed: “devais”
- `syn-ex-a2-conseils-3-agreement` (model) missed: “gratuites pour”
- `syn-ex-a2-conseils-3-missing-article` (model) missed: “demander formation”
- `syn-ex-a2-conseils-3-multi` (model) missed: “demander formation”, “êtes”
- `syn-ex-a2-conseils-4-missing-article` (model) missed: “préparer questions”
- `syn-ex-a2-conseils-5-construction` (model) missed: “parlerais mon”
- `syn-ex-a2-courriel-3-missing-article` (model) missed: “envoyer formulaire”
- `syn-ex-pp-agreement-2-relative` (model) missed: “qui”
- `syn-ex-pp-agreement-6-multi` (model) missed: “s'ont”
- `syn-ex-b1-plus-que-parfait-1-article` (offline) missed: “l'autres” false: “l'” → “les”
- `syn-ex-b1-plus-que-parfait-4-article` (offline) missed: “le fuite” false: “le” → “la”
- `syn-ex-b1-plus-que-parfait-4-relative` (model) missed: “qui”
- `syn-ex-b1-plus-que-parfait-5-homophone` (offline) missed: “a Moncton” false: “a” → “à”
- `syn-ex-b1-plus-que-parfait-5-missing-article` (model) missed: “trouvé emploi”
- `syn-ex-b1-plus-que-parfait-5-multi` (model) missed: “trouvé emploi”
- `syn-ex-b1-plus-que-parfait-6-multi` (model) missed: “réservé salle”
- `syn-ex-si-clauses-1-multi` (model) missed: “réussissons le”, “dépose”
- `syn-ex-si-clauses-3-multi` (model) missed: “appelles”
- `syn-ex-si-clauses-6-preposition` (model) missed: “en”
- `syn-ex-si-clauses-6-multi` (model) missed: “offrait poste”
- `syn-ex-subjonctif-present-2-multi` (model) missed: “suive formation”
- `syn-ex-subjonctif-present-3-multi` (model) missed: “puissent”
- `syn-ex-subjonctif-present-6-multi` (model) missed: “annule”
- `syn-ex-subjonctif-present-7-missing-article` (model) missed: “paie loyer”
- `syn-ex-subjonctif-present-7-multi` (model) missed: “paie loyer”
- `syn-ex-connecteurs-logiques-1-multi` (model) missed: “offre stage”
- `syn-ex-connecteurs-logiques-3-missing-article` (model) missed: “trouvé emploi”
- `syn-ex-connecteurs-logiques-4-homophone` (offline) missed: “a cause” false: “a” → “à”
- `syn-ex-b2-concession-1-multi` (model) missed: “soient”
- `syn-ex-b2-concession-2-multi` (model) missed: “à rester”
- `syn-ex-b2-concession-5-missing-article` (model) missed: “attirent nouveaux”
- `syn-tatoeba-11165603-pronoun` (model) missed: “en pense”
- `syn-tatoeba-6134165-comparative` (model) missed: “plus bon”
- `syn-tatoeba-1483842-construction` (model) missed: “aimerais de voir”
- `syn-tatoeba-12779578-word-order` (model) missed: “soirée bonne”
- `syn-tatoeba-978600-construction` (model) missed: “entrais les”
- `syn-tatoeba-583311-word-order` (model) missed: “séjour bon”
- `syn-tatoeba-10657531-word-order` (model) missed: “carrière bonne”
- `syn-tatoeba-8448993-word-order` (model) missed: “jaune pull”
- `syn-tatoeba-5335040-word-order` (model) missed: “lapin beau”
- `syn-tatoeba-7580192-word-order` (model) missed: “caractère mauvais”
- `syn-tatoeba-4759269-pronoun` (model) missed: “y connaît”
- `syn-tatoeba-128082-word-order` (model) missed: “discipline bonne”
- `syn-tatoeba-4775556-pronoun` (model) missed: “lui a”
- `syn-tatoeba-10684914-word-order` (model) missed: “réflexion belle”
- `syn-tatoeba-7079907-word-order` (model) missed: “épée belle”
- `syn-tatoeba-453932-comparative` (model) missed: “plus bons”
- `syn-tatoeba-3641747-construction` (model) missed: “adore d'entreprendre”
- `syn-tatoeba-1071975-partitive` (model) missed: “des mouvements”
- `syn-tatoeba-12657697-partitive` (model) missed: “des gestes”
- `syn-writing-a1-negation-1` (model) missed: “en a”, “des enfants”, “en Toronto”
- `syn-writing-a1-adjectifs-1` (model) missed: “collegue”
- `syn-writing-a1-adjectifs-2` (model) missed: “une petit”
- `syn-writing-a1-imperatif-1` (model) missed: “cafe”, “prends escalier” false: “Ne prends” → “Ne tournez”
- `syn-writing-a1-imperatif-2` (model) missed: “le rue” false: “Ne prends pas” → “Ne prends”
- `syn-writing-a1-vouloir-pouvoir-1` (model) missed: “devez”, “apprendre français”
- `syn-writing-a1-vouloir-pouvoir-2` (model) missed: “la français”
- `syn-writing-a1-futur-proche-1` (model) missed: “travailler semaine”
- `syn-writing-a1-futur-proche-3` (model) false: “va pas” → “vais pas”
- `syn-writing-pc-auxiliary-1` (model) missed: “pris train”
- `syn-writing-pc-auxiliary-3` (model) false: “me suis” → “avoir”
- `syn-writing-a2-imparfait-1` (model) missed: “des”
- `syn-writing-accord-adjectifs-1` (model) missed: “en a”, “jardin petit”
- `syn-writing-accord-adjectifs-2` (model) missed: “un vieille”
- `syn-writing-a2-conseils-1` (model) missed: “oublie”, “a la”, “par l”
- `syn-writing-a2-conseils-2` (model) missed: “préparer questions” false: “devriez” → “devrais”
- `syn-writing-a2-courriel-1` (model) missed: “repondre”, “A tout”
- `syn-writing-a2-courriel-3` (model) false: “Salut Léa !” → “Salut Léa, !”
- `syn-writing-pp-agreement-1` (model) missed: “le lettre”, “envoyé”, “sont arrivée”
- `syn-writing-pp-agreement-2` (model) missed: “Le facture” false: “payée” → “payé”
- `syn-writing-b1-plus-que-parfait-1` (model) missed: “trouvé emploi”, “en Edmonton” false: “avions réservé” → “avais réservé”
- `syn-writing-si-clauses-1` (model) missed: “se quartier”, “immediatement”
- `syn-writing-si-clauses-2` (model) missed: “le banque” false: “appelez” → “appelé”
- `syn-writing-subjonctif-present-2` (model) missed: “suis”
- `syn-writing-subjonctif-present-3` (model) false: “suive” → “suit”
- `syn-writing-connecteurs-logiques-1` (model) missed: “se formulaire”, “offre stage”
- `syn-writing-connecteurs-logiques-2` (model) missed: “sont”
- `syn-writing-b2-concession-1` (model) missed: “le nouveaux”, “telétravail”
- `syn-writing-b2-concession-2` (model) missed: “à rester”
- `syn-writing-b2-concession-3` (model) false: “J'ai beau” → “J'ai bien”
