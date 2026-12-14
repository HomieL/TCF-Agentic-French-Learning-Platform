import type { EditClass } from "@/lib/grading/offline";
import type { ErrorClass } from "@/lib/grading/synthetic";

/**
 * The error types the grading code knows: the offline analyzer's edit classes (lib/grading/offline.ts) and the
 * synthetic generator's error classes (lib/grading/synthetic.ts). Both name the same thing in places
 * (auxiliary, agreement, accent…), so the knowledge base keeps one record per name, with who uses it.
 *
 * `concepts`: knowledge points the offline analyzer assigns for this type when its rule is certain
 * (the synthetic generator's own map, CLASS_CONCEPT / CLASS_ITEM_CONCEPTS, is added when the base is built).
 */
export interface ErrorTypeSeed {
  key: ErrorClass | Exclude<EditClass, "other">;
  category: "grammar" | "spelling";
  description: string;
  concepts?: string[];
}

export const ERROR_TYPES: ErrorTypeSeed[] = [
  { key: "tense", category: "grammar", description: "A verb in another tense than the sentence needs." },
  { key: "mood", category: "grammar", description: "Indicative where the subjunctive is required, or the reverse." },
  { key: "person", category: "grammar", description: "A verb form that does not match its subject, or a conjugated form where French conjugates differently." },
  { key: "auxiliary", category: "grammar", description: "Avoir and être swapped in a compound tense.", concepts: ["pc_auxiliary"] },
  { key: "participle", category: "grammar", description: "An infinitive where the past participle belongs (after an auxiliary)." },
  { key: "infinitive", category: "grammar", description: "A conjugated form or participle where the verb stays in the infinitive." },
  { key: "agreement", category: "grammar", description: "Gender or number agreement of a participle, adjective or verb.", concepts: ["pp_agreement"] },
  { key: "determiner", category: "grammar", description: "A determiner of the wrong gender or number, or the wrong form before a vowel." },
  { key: "article", category: "grammar", description: "The wrong article (definite, indefinite, partitive)." },
  { key: "missing_article", category: "grammar", description: "A noun without the article French requires." },
  { key: "partitive", category: "grammar", description: "Du / de la / des kept after a negation, where French uses de." },
  { key: "contraction", category: "grammar", description: "À le / de les not contracted to au / des, or a wrong contraction." },
  { key: "elision", category: "spelling", description: "Je, le, ne, que… not shortened before a vowel sound, or shortened before a consonant." },
  { key: "negation", category: "grammar", description: "A missing or misplaced part of the negation (ne … pas)." },
  { key: "preposition", category: "grammar", description: "The wrong preposition, or one missing." },
  { key: "pronoun", category: "grammar", description: "The wrong object pronoun (le / lui, les / leur, y / en)." },
  { key: "relative", category: "grammar", description: "The wrong relative pronoun (qui, que, dont, où)." },
  { key: "construction", category: "grammar", description: "A verb built with the wrong complement (direct object, à, de, infinitive)." },
  { key: "comparative", category: "grammar", description: "A regular comparative where French uses an irregular one (meilleur, mieux)." },
  { key: "word_order", category: "grammar", description: "An adjective on the wrong side of its noun." },
  { key: "accent", category: "spelling", description: "A missing, extra or wrong accent.", concepts: ["orthographe_accents"] },
  { key: "homophone", category: "spelling", description: "A word that sounds the same as the right one but is another word (a / à, ou / où, ces / ses)." },
  { key: "hyphen", category: "spelling", description: "A missing or extra hyphen (est-ce que, inversion, compound numbers)." },
  { key: "misspelling", category: "spelling", description: "A misspelled word that is not one of the cases above." },
];

/** Which grading components produce each type (kept in sync with the code by tests/unit/knowledge-base.test.ts). */
export const OFFLINE_TYPES: ReadonlySet<string> = new Set<Exclude<EditClass, "other">>([
  "auxiliary",
  "person",
  "participle",
  "infinitive",
  "agreement",
  "determiner",
  "contraction",
  "elision",
  "negation",
  "homophone",
  "hyphen",
  "accent",
  "misspelling",
]);
