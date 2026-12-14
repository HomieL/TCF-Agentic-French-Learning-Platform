# Feedback eval: offline (answer key + French dictionary, no model)

Set tcf-feedback-synthetic v2, 462 cases, run 2026-12-14T00:41:03.601Z at ba67ba1 with uncommitted changes.

**Labels: 0 of 462 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 415 cases. Paths: offline 415, not_graded 47.

| Metric | Value |
| --- | --- |
| Error recall | 44.6% (194/435) |
| Correction accuracy | 99.0% (192/194) |
| False correction rate | 4.9% (10/204) |
| Clean-response flag rate | 13.3% (4/30) |
| Trap flag rate | n/a |
| Verdict agreement | 92.8% (385/415) |
| Task agreement | 100.0% (415/415) |
| Unsupported-claim rate | 0.0% (0/204) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 21 | 21 | 50.0% (8/16) | 0.0% (0/8) | 76.2% (16/21) | 0.0% (0/8) | 0 / 0 |
| sentence_correction | 60 | 60 | 35.4% (23/65) | 8.0% (2/25) | 93.3% (56/60) | 0.0% (0/25) | 0 / 1 |
| short_writing | 47 | 0 | n/a | n/a | n/a | n/a | 0 / 0 |
| translation | 334 | 334 | 46.0% (163/354) | 4.7% (8/171) | 93.7% (313/334) | 0.0% (0/171) | 0 / 0 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 36.9% (153/415) |
| Error recall on covered answers | 96.4% (159/165) |
| False correction rate on covered answers | 3.6% (6/165) |

Latency: per case p50 0 ms, p95 0 ms.
Usage: 0 model calls, 0 input and 0 output tokens, $0.0000.

## Misses and false corrections

- `syn-pp2-mood` (offline) missed: “soient”
- `syn-pp2-relative` (offline) missed: “qui”
- `syn-pp2-multi` (offline) missed: “qui”
- `syn-ip3-mood` (offline) missed: “ait sonné”
- `syn-si2-missing-article` (offline) missed: “achèterais maison”
- `syn-po2-tense` (offline) missed: “J'allais”
- `syn-po3-pronoun` (offline) missed: “leur appelle”
- `syn-aa3-word-order` (offline) missed: “maisons petites”
- `syn-cl1-preposition` (offline) missed: “à”
- `syn-cp3-paraphrase` (offline) false: “grand” → “grande”
- `syn-a1-se-presenter-p8-preposition` (offline) missed: “en Brossard”
- `syn-a1-avoir-p7-pronoun` (offline) missed: “en”
- `syn-a1-nombres-p7-pronoun` (offline) missed: “en”
- `syn-a1-cest-il-est-p4-mood` (offline) missed: “soient”
- `syn-a1-gouts-p7-tense` (offline) missed: “aimeraient”
- `syn-prepositions-lieux-p5-preposition` (offline) missed: “à”
- `syn-a1-imperatif-p7-tense` (offline) missed: “continuiez”
- `syn-a1-imperatif-p7-missing-article` (offline) missed: “Traversez pont”
- `syn-a1-vouloir-pouvoir-p6-homophone` (offline) missed: “se”
- `syn-a1-vouloir-pouvoir-p6-multi` (offline) missed: “se”
- `syn-a1-commander-p8-construction` (offline) missed: “aimerais de payer”
- `syn-articles-partitifs-p6-pronoun` (offline) missed: “en a”
- `syn-articles-partitifs-p6-tense` (offline) missed: “aurait beaucoup”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-articles-partitifs-p6-article` (offline) missed: “du”
- `syn-articles-partitifs-p6-preposition` (offline) missed: “en Québec”
- `syn-a1-demonstratifs-p7-mood` (offline) missed: “soit”
- `syn-a1-demonstratifs-p8-tense` (offline) missed: “seront”
- `syn-a1-demonstratifs-p8-paraphrase` (offline) false: “petits” → “petites”
- `syn-a1-pronominaux-p7-homophone` (offline) missed: “ce”
- `syn-a1-pronominaux-p7-multi` (offline) missed: “habillait”
- `syn-a1-pronominaux-p8-paraphrase` (offline) false: “les samedis” → “le samedi”
- `syn-a1-meteo-p3-tense` (offline) missed: “pleuvrait”
- `syn-a1-meteo-p3-mood` (offline) missed: “pleuve”
- `syn-a1-futur-proche-p7-missing-article` (offline) missed: “visiter ville”
- `syn-a1-futur-proche-p8-multi` (offline) missed: “vienne”, “j'irai”
- `syn-a2-marqueurs-temps-p2-pronoun` (offline) missed: “en”
- `syn-accord-adjectifs-p8-word-order` (offline) missed: “quartier beau”
- `syn-comparatifs-p2-comparative` (offline) missed: “plus bien”
- `syn-a2-sante-p5-preposition` (offline) missed: “pendant”
- `syn-futur-simple-p6-tense` (offline) missed: “pourrions”
- `syn-futur-simple-p6-missing-article` (offline) missed: “visiter appartement”
- `syn-a2-conseils-p6-tense` (offline) missed: “appellerai”
- `syn-a2-conseils-p6-missing-article` (offline) missed: “contacterais syndicat”
- `syn-a2-conseils-p8-homophone` (offline) missed: “se”
- `syn-a2-conseils-p8-multi` (offline) missed: “devriez”, “se”
- `syn-a2-courriel-p7-person` (offline) missed: “pourrais”
- `syn-a2-courriel-p7-preposition` (offline) missed: “pour courriel”
- `syn-a2-connecteurs-simples-p7-multi` (offline) missed: “mettais”
- `syn-a2-connecteurs-simples-p8-mood` (offline) missed: “soit très”
- `syn-orthographe-accents-p7-construction` (offline) missed: “à rester”
- `syn-orthographe-accents-p7-multi` (offline) missed: “à rester”
- `syn-orthographe-accents-p8-homophone` (offline) missed: “Se”
- `syn-orthographe-accents-p8-tense` (offline) missed: “aurais téléphoné”
- `syn-orthographe-accents-p8-construction` (offline) missed: “téléphoné la”
- `syn-orthographe-accents-p8-multi` (offline) missed: “Se”, “téléphoné la”
- `syn-imparfait-vs-pc-p5-mood` (offline) missed: “sois”
- `syn-imparfait-vs-pc-p5-paraphrase` (offline) false: “sortie” → “sorti”
- `syn-si-clauses-p6-mood` (offline) missed: “fasse”
- `syn-si-clauses-p6-multi` (offline) missed: “fasse”, “allions”
- `syn-b1-opinion-p7-preposition` (offline) missed: “par”
- `syn-b1-opinion-p8-multi` (offline) missed: “J'étais”
- `syn-pronoms-relatifs-p3-relative` (offline) missed: “que”
- `syn-pronoms-relatifs-p6-tense` (offline) missed: “sera”
- `syn-pronoms-relatifs-p6-relative` (offline) missed: “qu'habite”
- `syn-connecteurs-logiques-p4-preposition` (offline) missed: “pour”
- `syn-b1-gerondif-p7-preposition` (offline) missed: “à”
- `syn-b1-gerondif-p7-construction` (offline) missed: “aime de marcher”
- `syn-b1-gerondif-p7-multi` (offline) missed: “aime de marcher”, “à”
- `syn-b2-concession-p7-mood` (offline) missed: “ayons”
- `syn-b2-subjonctif-conjonctions-p8-missing-article` (offline) missed: “signé contrat”
- `syn-b2-conditionnel-passe-p8-missing-article` (offline) missed: “réussi examen”
- `syn-ex-a1-negation-3-pronoun` (offline) missed: “en”
- `syn-ex-a1-negation-3-partitive` (offline) missed: “de la pharmacie”
- `syn-ex-a1-negation-3-multi` (offline) missed: “en”, “de la pharmacie”
- `syn-ex-a1-negation-4-partitive` (offline) missed: “des enfants”
- `syn-ex-a1-negation-4-multi` (offline) missed: “avais pas”, “des enfants”
- `syn-ex-a1-negation-6-homophone` (offline) missed: “Se”
- `syn-ex-a1-heure-dates-1-person` (offline) missed: “sont-il”
- `syn-ex-a1-heure-dates-2-preposition` (offline) missed: “en 18 h”
- `syn-ex-a1-heure-dates-4-tense` (offline) missed: “aurais un”
- `syn-ex-a1-heure-dates-4-preposition` (offline) missed: “en 14 h”
- `syn-ex-a1-heure-dates-5-tense` (offline) missed: “travaillera pas”
- `syn-ex-a1-heure-dates-6-article` (offline) missed: “le fête” false: “le” → “la”
- `syn-ex-a1-heure-dates-7-multi` (offline) missed: “à septembre”
- `syn-ex-a1-adjectifs-3-mood` (offline) missed: “Ce soit”
- `syn-ex-a1-adjectifs-4-word-order` (offline) missed: “appartement petit”
- `syn-ex-a1-adjectifs-5-tense` (offline) missed: “avait les”
- `syn-ex-a1-adjectifs-5-word-order` (offline) missed: “noirs cheveux”
- `syn-ex-a1-adjectifs-5-word-order-2` (offline) missed: “verts yeux”
- `syn-ex-a1-adjectifs-7-multi` (offline) missed: “Ce serait”
- `syn-ex-a1-imperatif-2-tense` (offline) missed: “Continuiez”
- `syn-ex-a1-imperatif-2-preposition` (offline) missed: “à”
- `syn-ex-a1-imperatif-3-missing-article` (offline) missed: “Prenez ligne”
- `syn-ex-a1-imperatif-3-word-order` (offline) missed: “verte ligne”
- `syn-ex-a1-imperatif-4-multi` (offline) missed: “plaira”
- `syn-ex-a1-imperatif-6-mood` (offline) missed: “prenne l”
- `syn-ex-a1-imperatif-6-missing-article` (offline) missed: “prends escalier”
- `syn-ex-a1-vouloir-pouvoir-1-missing-article` (offline) missed: “apprendre français”
- `syn-ex-a1-vouloir-pouvoir-5-multi` (offline) missed: “faudra”
- `syn-ex-a1-vouloir-pouvoir-7-missing-article` (offline) missed: “veulent café”
- `syn-ex-a1-futur-proche-1-tense` (offline) missed: “j'irais”
- `syn-ex-a1-futur-proche-1-mood` (offline) missed: “j'aille”
- `syn-ex-a1-futur-proche-3-missing-article` (offline) missed: “prendre autobus”
- `syn-ex-a1-futur-proche-4-mood` (offline) missed: “vienne”
- `syn-ex-a1-futur-proche-5-mood` (offline) missed: “vienne”
- `syn-ex-a1-futur-proche-5-multi` (offline) missed: “à”
- `syn-ex-a1-futur-proche-6-mood` (offline) missed: “n'aille”
- `syn-ex-a1-futur-proche-6-missing-article` (offline) missed: “travailler semaine”
- `syn-ex-pc-auxiliary-2-preposition` (offline) missed: “en”
- `syn-ex-pc-auxiliary-5-mood` (offline) missed: “soient”
- `syn-ex-pc-auxiliary-5-multi` (offline) missed: “en 15 h”
- `syn-ex-pc-auxiliary-6-missing-article` (offline) missed: “pris train”
- `syn-ex-pc-auxiliary-6-multi` (offline) missed: “aurait marché”, “pris train”
- `syn-ex-pc-auxiliary-7-mood` (offline) missed: “soient”
- `syn-ex-pc-auxiliary-7-preposition` (offline) missed: “en la”
- `syn-ex-a2-imparfait-3-missing-article` (offline) missed: “travaillais soir”
- `syn-ex-a2-imparfait-3-multi` (offline) missed: “je suis”, “travaillais soir”
- `syn-ex-a2-imparfait-4-tense` (offline) missed: “aura”
- `syn-ex-a2-imparfait-4-pronoun` (offline) missed: “en”
- `syn-ex-a2-imparfait-7-multi` (offline) missed: “faut”
- `syn-ex-accord-adjectifs-1-tense` (offline) missed: “cherchions”
- `syn-ex-accord-adjectifs-1-construction` (offline) missed: “cherchons pour un”
- `syn-ex-accord-adjectifs-2-word-order` (offline) missed: “jardin petit”
- `syn-ex-accord-adjectifs-5-mood` (offline) missed: “soit cher”
- `syn-ex-accord-adjectifs-5-multi` (offline) missed: “serait”
- `syn-ex-accord-adjectifs-7-pronoun` (offline) missed: “en a”
- `syn-ex-accord-adjectifs-7-tense` (offline) missed: “avait de”
- `syn-ex-accord-adjectifs-7-mood` (offline) missed: “ait de”
- `syn-ex-a2-conseils-1-multi` (offline) missed: “fallait”
- `syn-ex-a2-conseils-3-tense` (offline) missed: “devais”
- `syn-ex-a2-conseils-3-preposition` (offline) missed: “par”
- `syn-ex-a2-conseils-3-missing-article` (offline) missed: “demander formation”
- `syn-ex-a2-conseils-3-multi` (offline) missed: “demander formation”
- `syn-ex-a2-conseils-4-missing-article` (offline) missed: “préparer questions”
- `syn-ex-a2-conseils-5-preposition` (offline) missed: “en mon”
- `syn-ex-a2-conseils-5-construction` (offline) missed: “parlerais mon”
- `syn-ex-a2-conseils-6-tense` (offline) missed: “ne seras”
- `syn-ex-a2-courriel-1-preposition` (offline) missed: “à”
- `syn-ex-a2-courriel-2-preposition` (offline) missed: “par”
- `syn-ex-a2-courriel-3-missing-article` (offline) missed: “envoyer formulaire”
- `syn-ex-a2-courriel-5-preposition` (offline) missed: “En tout”
- `syn-ex-pp-agreement-1-tense` (offline) missed: “était”
- `syn-ex-pp-agreement-2-relative` (offline) missed: “qui”
- `syn-ex-pp-agreement-5-pronoun` (offline) missed: “y avons”
- `syn-ex-pp-agreement-6-multi` (offline) missed: “en”
- `syn-ex-b1-plus-que-parfait-1-tense` (offline) missed: “j'étais”
- `syn-ex-b1-plus-que-parfait-1-article` (offline) missed: “l'autres” false: “l'” → “les”
- `syn-ex-b1-plus-que-parfait-4-article` (offline) missed: “le fuite” false: “le” → “la”
- `syn-ex-b1-plus-que-parfait-4-relative` (offline) missed: “qui”
- `syn-ex-b1-plus-que-parfait-5-homophone` (offline) missed: “a Moncton” false: “a” → “à”
- `syn-ex-b1-plus-que-parfait-5-missing-article` (offline) missed: “trouvé emploi”
- `syn-ex-b1-plus-que-parfait-5-multi` (offline) missed: “trouvé emploi”
- `syn-ex-b1-plus-que-parfait-6-mood` (offline) missed: “ne soit”
- `syn-ex-b1-plus-que-parfait-6-multi` (offline) missed: “réservé salle”, “ne serait”
- `syn-ex-si-clauses-1-mood` (offline) missed: “réussisse le”
- `syn-ex-si-clauses-1-multi` (offline) missed: “dépose”
- `syn-ex-si-clauses-3-multi` (offline) missed: “perdrez”
- `syn-ex-si-clauses-6-preposition` (offline) missed: “en”
- `syn-ex-si-clauses-6-missing-article` (offline) missed: “offrait poste”
- `syn-ex-si-clauses-6-multi` (offline) missed: “offrait poste”
- `syn-ex-si-clauses-7-tense` (offline) missed: “re-fuse”
- `syn-ex-si-clauses-7-preposition` (offline) missed: “en”
- `syn-ex-subjonctif-present-2-mood` (offline) missed: “veuille”
- `syn-ex-subjonctif-present-2-preposition` (offline) missed: “à”
- `syn-ex-subjonctif-present-2-missing-article` (offline) missed: “suive formation”
- `syn-ex-subjonctif-present-2-multi` (offline) missed: “suive formation”, “à”
- `syn-ex-subjonctif-present-3-preposition` (offline) missed: “en la”
- `syn-ex-subjonctif-present-3-multi` (offline) missed: “serions”
- `syn-ex-subjonctif-present-5-preposition` (offline) missed: “avec”
- `syn-ex-subjonctif-present-6-multi` (offline) missed: “J'aurai”
- `syn-ex-subjonctif-present-7-missing-article` (offline) missed: “paie loyer”
- `syn-ex-subjonctif-present-7-multi` (offline) missed: “paie loyer”
- `syn-ex-connecteurs-logiques-1-missing-article` (offline) missed: “offre stage”
- `syn-ex-connecteurs-logiques-1-multi` (offline) missed: “offre stage”
- `syn-ex-connecteurs-logiques-2-mood` (offline) missed: “soyez”
- `syn-ex-connecteurs-logiques-2-homophone` (offline) missed: “se”
- `syn-ex-connecteurs-logiques-3-mood` (offline) missed: “ait trouvé”
- `syn-ex-connecteurs-logiques-3-missing-article` (offline) missed: “trouvé emploi”
- `syn-ex-connecteurs-logiques-4-homophone` (offline) missed: “a cause” false: “a” → “à”
- `syn-ex-connecteurs-logiques-4-preposition` (offline) missed: “en”
- `syn-ex-connecteurs-logiques-5-mood` (offline) missed: “ait pas”
- `syn-ex-b2-concession-1-multi` (offline) missed: “isolait”
- `syn-ex-b2-concession-2-construction` (offline) missed: “à rester”
- `syn-ex-b2-concession-2-multi` (offline) missed: “à rester”
- `syn-ex-b2-concession-3-construction` (offline) missed: “d'embaucher”
- `syn-ex-b2-concession-5-missing-article` (offline) missed: “attirent nouveaux”
- `syn-ex-b2-concession-6-tense` (offline) missed: “obtiendrai”
- `syn-tatoeba-2285478-pronoun` (offline) missed: “y”
- `syn-tatoeba-896852-pronoun` (offline) missed: “y”
- `syn-tatoeba-11165603-pronoun` (offline) missed: “en pense”
- `syn-tatoeba-6134165-comparative` (offline) missed: “plus bon”
- `syn-tatoeba-1483842-construction` (offline) missed: “aimerais de voir”
- `syn-tatoeba-6743300-pronoun` (offline) missed: “en”
- `syn-tatoeba-12779578-word-order` (offline) missed: “soirée bonne”
- `syn-tatoeba-978600-construction` (offline) missed: “entrais les”
- `syn-tatoeba-1842987-pronoun` (offline) missed: “les”
- `syn-tatoeba-11958358-construction` (offline) missed: “à accomplir”
- `syn-tatoeba-583311-word-order` (offline) missed: “séjour bon”
- `syn-tatoeba-11993390-construction` (offline) missed: “déteste de voyager”
- `syn-tatoeba-10657531-word-order` (offline) missed: “carrière bonne”
- `syn-tatoeba-9293-pronoun` (offline) missed: “en”
- `syn-tatoeba-6402482-construction` (offline) missed: “aimerais d'être”
- `syn-tatoeba-2350953-word-order` (offline) missed: “commerce petit”
- `syn-tatoeba-11577226-construction` (offline) missed: “attends pour l”
- `syn-tatoeba-8448993-word-order` (offline) missed: “jaune pull”
- `syn-tatoeba-7982976-construction` (offline) missed: “espère de devenir”
- `syn-tatoeba-10509435-construction` (offline) missed: “à traîner”
- `syn-tatoeba-5335040-word-order` (offline) missed: “lapin beau”
- `syn-tatoeba-7580192-word-order` (offline) missed: “caractère mauvais”
- `syn-tatoeba-4759269-pronoun` (offline) missed: “y connaît”
- `syn-tatoeba-128082-word-order` (offline) missed: “discipline bonne”
- `syn-tatoeba-1523441-word-order` (offline) missed: “chinoise nourriture”
- `syn-tatoeba-835507-word-order` (offline) missed: “bleues lignes”
- `syn-tatoeba-4775556-pronoun` (offline) missed: “lui a”
- `syn-tatoeba-6877080-construction` (offline) missed: “attends pour mon”
- `syn-tatoeba-10684914-word-order` (offline) missed: “réflexion belle”
- `syn-tatoeba-7079907-word-order` (offline) missed: “épée belle”
- `syn-tatoeba-11430423-comparative` (offline) missed: “plus bien”
- `syn-tatoeba-12899489-construction` (offline) missed: “cherche pour un”
- `syn-tatoeba-453932-comparative` (offline) missed: “plus bons”
- `syn-tatoeba-12656036-construction` (offline) missed: “à venir”
- `syn-tatoeba-8540507-construction` (offline) missed: “aimerais de rénover”
- `syn-tatoeba-1083805-construction` (offline) missed: “à négocier”
- `syn-tatoeba-3641747-construction` (offline) missed: “adore d'entreprendre”
- `syn-tatoeba-1071975-partitive` (offline) missed: “des mouvements”
- `syn-tatoeba-12657697-partitive` (offline) missed: “des gestes”
- `syn-tatoeba-12101-construction` (offline) missed: “à consentir”
- `syn-tatoeba-9433717-relative` (offline) missed: “que”
- `syn-tatoeba-12190560-construction` (offline) missed: “à trancher”
- `syn-tatoeba-11207692-pronoun` (offline) missed: “leur”
- `syn-tatoeba-5521752-relative` (offline) missed: “que”
- `syn-tatoeba-5521752-construction` (offline) missed: “de financer”
- `syn-tatoeba-13457648-comparative` (offline) missed: “plus bonne”
