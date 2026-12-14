# Feedback eval: offline (answer key + French dictionary, no model)

Set tcf-feedback-synthetic v1, 328 cases, run 2026-12-14T00:41:00.887Z at ba67ba1 with uncommitted changes.

**Labels: 0 of 328 cases are teacher-reviewed.** Every label is rule-generated (a known change to a correct answer, lib/grading/synthetic.ts), so these numbers measure agreement with the generator, not with teachers.

Graded 328 cases. Paths: offline 328.

| Metric | Value |
| --- | --- |
| Error recall | 51.7% (154/298) |
| Correction accuracy | 99.4% (153/154) |
| False correction rate | 3.1% (5/159) |
| Clean-response flag rate | 13.3% (4/30) |
| Trap flag rate | n/a |
| Verdict agreement | 90.9% (298/328) |
| Task agreement | 100.0% (328/328) |
| Unsupported-claim rate | 0.0% (0/159) |
| Rubric (teacher-scored texts) | none scored yet |

By item type (a grader is promoted per type, so each type needs enough cases to judge):

| Type | Cases | Graded | Error recall | False corrections | Verdict agreement | Unsupported claims | p50 / p95 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fill_blank | 53 | 53 | 45.8% (22/48) | 0.0% (0/22) | 90.6% (48/53) | 0.0% (0/22) | 0 / 0 |
| sentence_correction | 148 | 148 | 51.4% (74/144) | 2.6% (2/76) | 97.3% (144/148) | 0.0% (0/76) | 0 / 0 |
| translation | 127 | 127 | 54.7% (58/106) | 4.9% (3/61) | 83.5% (106/127) | 0.0% (0/61) | 0 / 0 |

Offline analyzer, on closed answers that did not match a key exactly:

| Metric | Value |
| --- | --- |
| Coverage (explained without a model) | 46.0% (151/328) |
| Error recall on covered answers | 99.3% (150/151) |
| False correction rate on covered answers | 0.7% (1/151) |

Latency: per case p50 0 ms, p95 0 ms.
Usage: 0 model calls, 0 input and 0 output tokens, $0.0000.

## Misses and false corrections

- `syn-pc2-tense` (offline) missed: “avais travaillé”
- `syn-pc2-mood` (offline) missed: “aie travaillé”
- `syn-pc2-preposition` (offline) missed: “en”
- `syn-pp2-tense` (offline) missed: “aurais prises”
- `syn-pp2-mood` (offline) missed: “aie prises”
- `syn-ip3-tense` (offline) missed: “téléphone aura sonné”
- `syn-ip3-mood` (offline) missed: “ait sonné”
- `syn-sj2-tense` (offline) missed: “voudrai”
- `syn-sj2-mood` (offline) missed: “viens”
- `syn-sj2-preposition` (offline) missed: “chez”
- `syn-si2-tense` (offline) missed: “aurai”
- `syn-po2-tense` (offline) missed: “J'irais”
- `syn-po2-mood` (offline) missed: “J'aille”
- `syn-po3-tense` (offline) missed: “appelais”
- `syn-pr2-pronoun` (offline) missed: “qui”
- `syn-pl1-preposition` (offline) missed: “à”
- `syn-aa3-homophone` (offline) missed: “Se”
- `syn-aa3-tense` (offline) missed: “seraient”
- `syn-aa3-mood` (offline) missed: “soient”
- `syn-aa3-article` (offline) missed: “du”
- `syn-fs2-tense` (offline) missed: “envoies”
- `syn-cp3-tense` (offline) missed: “serait”
- `syn-cp3-mood` (offline) missed: “soit”
- `syn-cp3-pronoun` (offline) missed: “qui”
- `syn-cp3-paraphrase` (offline) false: “grand” → “grande”
- `syn-a1-se-presenter-p8-tense` (offline) missed: “habiterais à”
- `syn-a1-se-presenter-p8-preposition` (offline) missed: “en Brossard”
- `syn-a1-se-presenter-p8-homophone` (offline) missed: “a Brossard”
- `syn-a1-etre-p4-tense` (offline) missed: “serais”
- `syn-a1-avoir-p7-tense` (offline) missed: “y aura quatre”
- `syn-a1-avoir-p7-mood` (offline) missed: “ait quatre”
- `syn-a1-avoir-p7-preposition` (offline) missed: “sur”
- `syn-a1-nombres-p7-tense` (offline) missed: “aurait quatre”
- `syn-a1-nombres-p7-mood` (offline) missed: “ait quatre”
- `syn-a1-cest-il-est-p4-tense` (offline) missed: “seront”
- `syn-a1-cest-il-est-p4-mood` (offline) missed: “soient”
- `syn-a1-verbes-er-p6-tense` (offline) missed: “chercherions”
- `syn-a1-verbes-er-p6-mood` (offline) missed: “cherchions”
- `syn-a1-gouts-p7-tense` (offline) missed: “aimaient”
- `syn-a1-gouts-p7-article` (offline) missed: “des”
- `syn-a1-gouts-p8-tense` (offline) missed: “aimerions”
- `syn-a1-gouts-p8-mood` (offline) missed: “aimions”
- `syn-a1-aller-venir-p2-preposition` (offline) missed: “à”
- `syn-prepositions-lieux-p5-tense` (offline) missed: “habiteront”
- `syn-prepositions-lieux-p5-preposition` (offline) missed: “à”
- `syn-a1-imperatif-p7-tense` (offline) missed: “continuiez”
- `syn-a1-vouloir-pouvoir-p3-tense` (offline) missed: “Pourrez”
- `syn-a1-vouloir-pouvoir-p3-mood` (offline) missed: “Puissiez”
- `syn-a1-vouloir-pouvoir-p3-person` (offline) missed: “Peut”
- `syn-a1-vouloir-pouvoir-p6-tense` (offline) missed: “voulait”
- `syn-a1-vouloir-pouvoir-p6-mood` (offline) missed: “veuille”
- `syn-a1-vouloir-pouvoir-p6-homophone` (offline) missed: “se”
- `syn-a1-vouloir-pouvoir-p8-tense` (offline) missed: “pouvions”
- `syn-a1-vouloir-pouvoir-p8-mood` (offline) missed: “puissions”
- `syn-a1-commander-p8-tense` (offline) missed: “voudrai”
- `syn-a1-commander-p8-preposition` (offline) missed: “pour”
- `syn-articles-partitifs-p6-tense` (offline) missed: “avait beaucoup”
- `syn-articles-partitifs-p6-mood` (offline) missed: “ait beaucoup”
- `syn-articles-partitifs-p6-homophone` (offline) missed: “a Québec” false: “a” → “à”
- `syn-articles-partitifs-p6-article` (offline) missed: “du”
- `syn-articles-partitifs-p6-preposition` (offline) missed: “à été”
- `syn-a1-demonstratifs-p7-tense` (offline) missed: “serait”
- `syn-a1-demonstratifs-p7-mood` (offline) missed: “soit”
- `syn-a1-demonstratifs-p8-tense` (offline) missed: “seront”
- `syn-a1-demonstratifs-p8-mood` (offline) missed: “soient”
- `syn-a1-demonstratifs-p8-paraphrase` (offline) false: “petits” → “petites”
- `syn-a1-pronominaux-p2-homophone` (offline) missed: “ce”
- `syn-a1-pronominaux-p7-homophone` (offline) missed: “ce”
- `syn-a1-pronominaux-p7-tense` (offline) missed: “lèverais et”
- `syn-a1-pronominaux-p8-tense` (offline) missed: “reposions”
- `syn-a1-pronominaux-p8-paraphrase` (offline) false: “le samedi” → “les samedis”
- `syn-a1-verbes-irreguliers-p2-tense` (offline) missed: “apprenaient”
- `syn-a1-verbes-irreguliers-p3-tense` (offline) missed: “choisissions”
- `syn-a1-meteo-p3-tense` (offline) missed: “pleuvra”
- `syn-a1-meteo-p3-mood` (offline) missed: “pleuve”
- `syn-a1-futur-proche-p2-tense` (offline) missed: “iront”
- `syn-a1-futur-proche-p2-mood` (offline) missed: “aillent”
- `syn-a1-futur-proche-p7-tense` (offline) missed: “allions”
- `syn-a1-futur-proche-p8-tense` (offline) missed: “viendrais”
- `syn-a1-futur-proche-p8-mood` (offline) missed: “j'aille”
- `syn-a1-passe-compose-p3-tense` (offline) missed: “avais”
- `syn-a1-passe-compose-p3-mood` (offline) missed: “aies”
- `syn-a2-marqueurs-temps-p4-preposition` (offline) missed: “depuis”
- `syn-accord-adjectifs-p8-tense` (offline) missed: “Ce serait”
- `syn-accord-adjectifs-p8-mood` (offline) missed: “Ce soit”
- `syn-accord-adjectifs-p8-article` (offline) missed: “du”
- `syn-accord-adjectifs-p8-preposition` (offline) missed: “chez”
- `syn-comparatifs-p5-tense` (offline) missed: “sera”
- `syn-comparatifs-p5-mood` (offline) missed: “soit”
- `syn-comparatifs-p5-pronoun` (offline) missed: “qui”
- `syn-comparatifs-p8-tense` (offline) missed: “gagnait”
- `syn-a2-sante-p2-preposition` (offline) missed: “à”
- `syn-a2-sante-p5-tense` (offline) missed: “toussais”
- `syn-a2-sante-p5-preposition` (offline) missed: “pendant”
- `syn-futur-simple-p6-tense` (offline) missed: “pouvons”
- `syn-a2-conseils-p6-preposition` (offline) missed: “En”
- `syn-a2-conseils-p6-tense` (offline) missed: “appellerai”
- `syn-a2-conseils-p8-tense` (offline) missed: “deviez”
- `syn-a2-conseils-p8-mood` (offline) missed: “deviez”
- `syn-a2-conseils-p8-homophone` (offline) missed: “se”
- `syn-a2-courriel-p7-person` (offline) missed: “pourrions”
- `syn-a2-courriel-p7-preposition` (offline) missed: “pour courriel”
- `syn-a2-connecteurs-simples-p7-tense` (offline) missed: “ferait”
- `syn-a2-connecteurs-simples-p7-mood` (offline) missed: “fasse”
- `syn-a2-connecteurs-simples-p8-tense` (offline) missed: “était très”
- `syn-a2-connecteurs-simples-p8-mood` (offline) missed: “soit raisonnable”
- `syn-orthographe-accents-p7-tense` (offline) missed: “aurons”
- `syn-orthographe-accents-p7-mood` (offline) missed: “ayons”
- `syn-orthographe-accents-p7-preposition` (offline) missed: “en”
- `syn-orthographe-accents-p8-tense` (offline) missed: “aurais téléphoné”
- `syn-orthographe-accents-p8-mood` (offline) missed: “aie téléphoné”
- `syn-orthographe-accents-p8-preposition` (offline) missed: “par”
- `syn-imparfait-vs-pc-p2-tense` (offline) missed: “remplirai”
- `syn-imparfait-vs-pc-p5-tense` (offline) missed: “ferait”
- `syn-imparfait-vs-pc-p5-mood` (offline) missed: “sois”
- `syn-imparfait-vs-pc-p5-article` (offline) missed: “des”
- `syn-imparfait-vs-pc-p5-paraphrase` (offline) false: “sortie” → “sorti”
- `syn-si-clauses-p6-tense` (offline) missed: “ferait”
- `syn-si-clauses-p6-mood` (offline) missed: “fasse”
- `syn-si-clauses-p6-preposition` (offline) missed: “à parc”
- `syn-subjonctif-present-p1-mood` (offline) missed: “remplis”
- `syn-subjonctif-present-p6-tense` (offline) missed: “faudrait”
- `syn-subjonctif-present-p6-pronoun` (offline) missed: “qui”
- `syn-subjonctif-present-p6-preposition` (offline) missed: “en”
- `syn-b1-opinion-p7-tense` (offline) missed: “était”
- `syn-b1-opinion-p7-mood` (offline) missed: “croie”
- `syn-b1-opinion-p7-pronoun` (offline) missed: “qui”
- `syn-b1-opinion-p7-homophone` (offline) missed: “se”
- `syn-b1-opinion-p7-preposition` (offline) missed: “par”
- `syn-b1-opinion-p8-tense` (offline) missed: “penserai pas”
- `syn-b1-opinion-p8-mood` (offline) missed: “sois”
- `syn-b1-opinion-p8-preposition` (offline) missed: “chez”
- `syn-b1-opinion-p8-pronoun` (offline) missed: “qui”
- `syn-b1-opinion-p8-homophone` (offline) missed: “se soit”
- `syn-pronoms-relatifs-p3-pronoun` (offline) missed: “qui”
- `syn-pronoms-relatifs-p6-pronoun` (offline) missed: “qu'”
- `syn-pronoms-relatifs-p6-tense` (offline) missed: “habiterai au”
- `syn-pronoms-relatifs-p6-preposition` (offline) missed: “à”
- `syn-pronoms-relatifs-p6-mood` (offline) missed: “soit”
- `syn-connecteurs-logiques-p4-preposition` (offline) missed: “pour”
- `syn-b1-gerondif-p7-preposition` (offline) missed: “à”
- `syn-b1-gerondif-p7-article` (offline) missed: “des”
- `syn-b2-concession-p7-tense` (offline) missed: “répondra jamais”
- `syn-b2-concession-p7-mood` (offline) missed: “ayons”
- `syn-b2-subjonctif-conjonctions-p8-tense` (offline) missed: “elle aura appelé”
- `syn-b2-subjonctif-conjonctions-p8-mood` (offline) missed: “ait appelé”
- `syn-b2-conditionnel-passe-p5-tense` (offline) missed: “sont”
- `syn-b2-conditionnel-passe-p8-tense` (offline) missed: “avait réussi”
