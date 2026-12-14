# Feedback eval: routed via openai-compatible:qwen3-1.7b (analyze-small-v1)

Set tcf-feedback-synthetic v2, 462 cases, run 2026-12-14T04:07:06.469Z at edf3684.

Served by SGLang 0.5.19 (bf16, triton attention, xgrammar, JSON without free whitespace, deterministic inference), RTX 4090, local; extra request fields {"chat_template_kwargs":{"enable_thinking":false}}.

**Labels: 0 of 462 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 460 cases. Paths: offline 153, model 307, model_failed 2.

| Metric | Value |
| --- | --- |
| Error recall | 74.8% (362/484) |
| Correction accuracy | 88.4% (320/362) |
| False correction rate | 9.5% (38/400) |
| Clean-response flag rate | 55.6% (25/45) |
| Trap flag rate | n/a |
| Verdict agreement | 89.1% (410/460) |
| Task agreement | 52.8% (243/460) |
| Unsupported-claim rate | 12.1% (55/455) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 21 | 21 | 93.8% (15/16) | 25.0% (5/20) | 71.4% (15/21) | 0.0% (0/20) | 3030 / 3999 |
| sentence_correction | 60 | 60 | 72.3% (47/65) | 4.1% (2/49) | 95.0% (57/60) | 14.0% (8/57) | 2873 / 4257 |
| short_writing | 47 | 45 | 36.7% (18/49) | 41.9% (13/31) | 66.7% (30/45) | 43.6% (24/55) | 4486 / 6727 |
| translation | 334 | 334 | 79.7% (282/354) | 6.0% (18/300) | 92.2% (308/334) | 7.1% (23/323) | 2972 / 4238 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 36.9% (153/415) |
| Error recall on covered answers | 96.4% (159/165) |
| False correction rate on covered answers | 3.6% (6/165) |

Latency: per case p50 3100 ms, p95 4851 ms; model call p50 3490 ms, p95 5204 ms.
Usage: 309 model calls, 269179 input and 79303 output tokens, $0.0000.

## Misses and false corrections

- `syn-pp2-mood` (model) missed: “soient”
- `syn-pp2-relative` (model) missed: “qui”
- `syn-pp2-multi` (model) missed: “pris”
- `syn-ip3-mood` (model) missed: “ait sonné”
- `syn-po2-tense` (model) missed: “J'allais”
- `syn-po3-paraphrase` (model) false: “chaque” → “tous les”
- `syn-aa3-word-order` (model) missed: “maisons petites”
- `syn-cl1-paraphrase` (model) false: “néanmoins” → “cependant”
- `syn-cp3-paraphrase` (model) false: “Montréal est plus grand que Québec.” → “Montréal est plus grand que la ville de Québec.”
- `syn-a1-se-presenter-p8-paraphrase` (model) false: “J'habite Brossard.” → “J'habite à Brossard.”
- `syn-a1-verbes-er-p6-paraphrase` (model) false: “On cherche une garderie.” → “Nous cherchons une garderie.”
- `syn-a1-gouts-p7-paraphrase` (model) false: “n'aiment pas” → “n'aiment”
- `syn-a1-vouloir-pouvoir-p3-paraphrase` (model) false: “Pourriez” → “Pouvez”
- `syn-a1-vouloir-pouvoir-p6-multi` (model) missed: “voulons”, “se”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-a1-pronominaux-p7-multi` (model) missed: “habillait”
- `syn-a1-pronominaux-p7-paraphrase` (model) false: “il s'habille” → “s'habille”
- `syn-a1-pronominaux-p8-paraphrase` (model) false: “On ne se repose pas les samedis.” → “Nous ne nous reposons pas le samedi.”
- `syn-a1-meteo-p3-mood` (model) missed: “pleuve”
- `syn-a1-futur-proche-p8-multi` (model) missed: “j'irai”
- `syn-a1-futur-proche-p8-paraphrase` (model) false: “je viens de rentrer chez moi” → “je viens de rentrer à la maison”
- `syn-a2-marqueurs-temps-p4-paraphrase` (model) false: “durant” → “pendant”
- `syn-comparatifs-p5-paraphrase` (model) false: “plus claire” → “plus lumineuse”
- `syn-futur-simple-p6-tense` (model) missed: “pourrions”
- `syn-futur-simple-p6-paraphrase` (model) false: “On pourra visiter l'appartement samedi.” → “Nous pourrons visiter l'appartement samedi.”
- `syn-a2-conseils-p6-paraphrase` (model) false: “je contacterais” → “je téléphonerais”
- `syn-a2-conseils-p8-multi` (model) missed: “devriez”
- `syn-a2-connecteurs-simples-p7-multi` (model) missed: “mettais”
- `syn-orthographe-accents-p7-construction` (model) missed: “à rester”
- `syn-orthographe-accents-p7-multi` (model) missed: “à rester”
- `syn-orthographe-accents-p8-multi` (model) missed: “téléphoné la”
- `syn-si-clauses-p6-mood` (model) missed: “fasse”
- `syn-si-clauses-p6-multi` (model) missed: “allions”
- `syn-b1-opinion-p8-multi` (model) missed: “J'étais”
- `syn-pronoms-relatifs-p6-tense` (model) missed: “sera”
- `syn-pronoms-relatifs-p6-relative` (model) missed: “qu'habite”
- `syn-connecteurs-logiques-p4-paraphrase` (model) false: “ainsi” → “donc”
- `syn-b1-gerondif-p7-construction` (model) missed: “aime de marcher”
- `syn-b1-gerondif-p7-multi` (model) missed: “à”
- `syn-b2-subjonctif-conjonctions-p3-paraphrase` (model) false: “ne voie” → “voie”
- `syn-b2-subjonctif-conjonctions-p8-missing-article` (model) missed: “signé contrat”
- `syn-b2-conditionnel-passe-p8-paraphrase` (model) false: “Elle aurait réussi l'examen si elle avait étudié.” → “Elle aurait réussi son examen si elle avait étudié.”
- `syn-ex-a1-negation-3-multi` (model) missed: “en”
- `syn-ex-a1-negation-4-multi` (model) missed: “des enfants”
- `syn-ex-a1-heure-dates-5-tense` (model) missed: “travaillera pas”
- `syn-ex-a1-heure-dates-6-article` (offline) missed: “le fête” false: “le” → “la”
- `syn-ex-a1-heure-dates-7-multi` (model) missed: “à septembre”
- `syn-ex-a1-adjectifs-4-word-order` (model) missed: “appartement petit”
- `syn-ex-a1-adjectifs-5-word-order-2` (model) missed: “verts yeux”
- `syn-ex-a1-adjectifs-7-multi` (model) missed: “Ce serait”
- `syn-ex-a1-imperatif-2-tense` (model) missed: “Continuiez”
- `syn-ex-a1-imperatif-2-preposition` (model) missed: “à”
- `syn-ex-a1-imperatif-3-word-order` (model) missed: “verte ligne”
- `syn-ex-a1-imperatif-4-multi` (model) missed: “plaira”
- `syn-ex-a1-vouloir-pouvoir-1-missing-article` (model) missed: “apprendre français”
- `syn-ex-a1-vouloir-pouvoir-5-multi` (model) missed: “faudra”
- `syn-ex-a1-vouloir-pouvoir-7-missing-article` (model) missed: “veulent café”
- `syn-ex-a1-futur-proche-5-multi` (model) missed: “venez”
- `syn-ex-pc-auxiliary-5-multi` (model) missed: “L'enfants”
- `syn-ex-pc-auxiliary-6-multi` (model) missed: “pris train”
- `syn-ex-a2-imparfait-3-multi` (model) missed: “je suis”
- `syn-ex-a2-imparfait-7-multi` (model) missed: “medecin”
- `syn-ex-accord-adjectifs-2-word-order` (model) missed: “jardin petit”
- `syn-ex-accord-adjectifs-5-multi` (model) missed: “serait”
- `syn-ex-a2-conseils-1-multi` (model) missed: “entrepot”
- `syn-ex-a2-conseils-3-agreement` (model) missed: “gratuites pour”
- `syn-ex-a2-conseils-3-missing-article` (model) missed: “demander formation”
- `syn-ex-a2-conseils-3-multi` (model) missed: “demander formation”, “êtes”
- `syn-ex-a2-conseils-4-missing-article` (model) missed: “préparer questions”
- `syn-ex-a2-conseils-5-construction` (model) missed: “parlerais mon”
- `syn-ex-a2-courriel-5-preposition` (model) missed: “En tout”
- `syn-ex-pp-agreement-2-relative` (model) missed: “qui” false: “vous” → “tu”
- `syn-ex-pp-agreement-6-multi` (model) missed: “s'ont”
- `syn-ex-pp-agreement-7-agreement` (model) missed: “reçue la”
- `syn-ex-b1-plus-que-parfait-1-tense` (model) missed: “j'étais” false: “partis” → “parties”
- `syn-ex-b1-plus-que-parfait-1-article` (offline) missed: “l'autres” false: “l'” → “les”
- `syn-ex-b1-plus-que-parfait-4-article` (offline) missed: “le fuite” false: “le” → “la”
- `syn-ex-b1-plus-que-parfait-4-relative` (model) missed: “qui”
- `syn-ex-b1-plus-que-parfait-5-homophone` (offline) missed: “a Moncton” false: “a” → “à”
- `syn-ex-b1-plus-que-parfait-5-missing-article` (model) missed: “trouvé emploi”
- `syn-ex-b1-plus-que-parfait-5-multi` (model) missed: “ai dit”
- `syn-ex-b1-plus-que-parfait-6-multi` (model) missed: “ne serait”
- `syn-ex-si-clauses-1-mood` (model) missed: “réussisse le”
- `syn-ex-si-clauses-1-multi` (model) missed: “réussissons le”, “dépose”
- `syn-ex-si-clauses-3-multi` (model) missed: “perdrez”
- `syn-ex-si-clauses-6-preposition` (model) missed: “en”
- `syn-ex-si-clauses-6-multi` (model) missed: “offrait poste”
- `syn-ex-subjonctif-present-2-mood` (model) missed: “veuille”
- `syn-ex-subjonctif-present-2-multi` (model) missed: “à”
- `syn-ex-subjonctif-present-3-multi` (model) missed: “serions”
- `syn-ex-subjonctif-present-6-multi` (model) missed: “annule”
- `syn-ex-subjonctif-present-7-multi` (model) missed: “paie loyer”
- `syn-ex-connecteurs-logiques-1-multi` (model) missed: “offre stage”
- `syn-ex-connecteurs-logiques-2-mood` (model) missed: “soyez”
- `syn-ex-connecteurs-logiques-3-agreement` (model) missed: “trouvée un”
- `syn-ex-connecteurs-logiques-4-homophone` (offline) missed: “a cause” false: “a” → “à”
- `syn-ex-b2-concession-1-multi` (model) missed: “soient”
- `syn-ex-b2-concession-2-multi` (model) missed: “à rester”
- `syn-tatoeba-11165603-pronoun` (model) missed: “en pense”
- `syn-tatoeba-11993390-construction` (model) missed: “déteste de voyager”
- `syn-tatoeba-128082-word-order` (model) missed: “discipline bonne”
- `syn-tatoeba-4775556-pronoun` (model) missed: “lui a”
- `syn-tatoeba-12656036-construction` (model) missed: “à venir”
- `syn-tatoeba-3641747-construction` (model) missed: “adore d'entreprendre”
- `syn-tatoeba-1071975-partitive` (model) missed: “des mouvements”
- `syn-writing-a1-negation-1` (model) missed: “des enfants”, “en Toronto”
- `syn-writing-a1-adjectifs-1` (model) missed: “noirs cheveux”, “collegue”
- `syn-writing-a1-adjectifs-2` (model) missed: “une petit” false: “jeune” → “une”
- `syn-writing-a1-imperatif-2` (model) missed: “le rue”
- `syn-writing-a1-imperatif-3` (model) false: “N'oubliez pas votre carte d'autobus. Continuez tout droit jusqu'au feu. Tournez à droite après la banque.” → “Écrivez trois phrases qui utilisent ce point de la leçon : « Donner des instructions ».

1. N'oubliez pas votre carte d'autobus.
2. Continuez tout droit jusqu'au feu.
3. Tournez à droite après la banque.”
- `syn-writing-a1-vouloir-pouvoir-1` (model) missed: “apprendre français” false: “il faut payer à la caisse” → “il faut payer”
- `syn-writing-a1-vouloir-pouvoir-3` (model) false: “nous devons travailler samedi” → “nous devons payer”
- `syn-writing-a1-futur-proche-3` (model) false: “Elle ne va pas travailler la semaine prochaine.” → “Elle va travailler la semaine prochaine.”
- `syn-writing-pc-auxiliary-1` (model) missed: “pris train”
- `syn-writing-a2-imparfait-1` (model) missed: “a Dakar”, “des”
- `syn-writing-accord-adjectifs-1` (model) missed: “en a”, “spacieuse”, “jardin petit”
- `syn-writing-accord-adjectifs-2` (model) missed: “un vieille”
- `syn-writing-a2-conseils-1` (model) missed: “oublie”, “a la”, “par l”
- `syn-writing-a2-conseils-3` (model) false: “n'oubliez” → “ne”
- `syn-writing-a2-courriel-1` (model) missed: “repondre”, “A tout”
- `syn-writing-a2-courriel-2` (model) missed: “desolée” false: “Je vous écris pour vous informer que mon fils sera absent demain.” → “Je vous écris pour vous informer que mon fils sera absent demain. (This sentence is correct, but it lacks the proper structure for a short message.)”
- `syn-writing-a2-courriel-3` (model) false: “Salut Léa !” → “Bonjour Léa !”
- `syn-writing-pp-agreement-1` (model) missed: “le lettre”, “envoyé”
- `syn-writing-b1-plus-que-parfait-1` (model) missed: “trouvé emploi”
- `syn-writing-b1-plus-que-parfait-2` (model) missed: “arrivées à” false: “n'avait jamais conduit” → “n'avais jamais conduit”
- `syn-writing-b1-plus-que-parfait-3` (model) false: “nous avions réservé” → “nous avais réservé”
- `syn-writing-si-clauses-1` (model) missed: “étions”, “se quartier”, “immediatement”
- `syn-writing-si-clauses-2` (model) missed: “le banque” false: “Si j'avais plus de temps” → “Si j'ai plus de temps”
- `syn-writing-connecteurs-logiques-1` (model) missed: “se formulaire”
- `syn-writing-connecteurs-logiques-3` (model) false: “J'ai choisi ce programme parce qu'il offre un stage rémunéré.” → “J'ai choisi ce programme parce qu'il offre un stage rémunéré. De plus, il propose un programme de stage rémunéré. En outre, il offre un programme de stage rémunéré.”
- `syn-writing-b2-concession-1` (model) missed: “le nouveaux”
- `syn-writing-b2-concession-2` (model) missed: “à rester”
- `syn-writing-b2-concession-3` (model) false: “Les grandes villes attirent les nouveaux arrivants, alors que les régions manquent de travailleurs.” → “Même si les grandes villes attirent les nouveaux arrivants, alors que les régions manquent de travailleurs.”
