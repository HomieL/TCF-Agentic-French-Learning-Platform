/**
 * Synthetic grading data with labels known by construction (docs/grading.md, "Synthetic data").
 *
 * Each closed item's answer key, and each lesson example, is correct French. Changing it in a controlled way (a
 * verb to another tense, a pronoun to the wrong construction, an article dropped...) gives a wrong answer whose
 * errors, corrections and classes are known without anyone labelling them. Items with several accepted answers
 * also give correct answers the key leaves out ("paraphrases"), the cases a grader must not mark wrong. No model
 * and no learner text is involved.
 *
 * v2 adds structural errors (structural.ts), answers with two errors, and short texts built from three lesson
 * examples with up to three errors (or none).
 *
 * Limits, kept honest: a change can occasionally produce another acceptable sentence (a tense that also fits the
 * prompt), so these labels are "rule_generated", never "teacher_reviewed".
 */
import type { ExerciseContent } from "@/lib/domain/exercise";
import { matchAcceptedAnswer } from "@/lib/domain/validation";
import { locate } from "@/lib/eval/feedback-set";
import type { RawEvaluation } from "@/lib/llm/schemas";
import { analyses, formsOfLemma, verbForm } from "./morphology";
import { keepCase, lower, structuralChanges, tokens, withElision, type StructuralClass } from "./structural";

export const SYNTH_VERSION = "synth-v2";

export const ERROR_CLASSES = [
  "tense",
  "mood",
  "person",
  "auxiliary",
  "agreement",
  "preposition",
  "pronoun",
  "article",
  "accent",
  "homophone",
  "construction",
  "relative",
  "partitive",
  "missing_article",
  "comparative",
  "word_order",
] as const;
export type ErrorClass = (typeof ERROR_CLASSES)[number];
/** Case kinds besides one error: a correct answer the key leaves out, two errors, a short text. */
export const SYNTH_CLASSES = [...ERROR_CLASSES, "paraphrase", "multi", "writing"] as const;
export type SynthClass = (typeof SYNTH_CLASSES)[number];

export type ClosedContent = Extract<ExerciseContent, { acceptedAnswers: string[] }>;
export type WritingContent = Extract<ExerciseContent, { type: "short_writing" }>;

export interface SynthItem {
  id: string;
  /** Split by this key instead of the id (lesson examples are split by lesson, with the lesson's texts). */
  splitKey?: string;
  concept: string;
  cefrLevel: "A1" | "A2" | "B1" | "B2";
  content: ClosedContent;
}

export interface SynthError {
  /** Verbatim fragment of the response; occurs exactly once (widened with neighbouring words when needed). */
  span: string;
  correction: string;
  /** Every right replacement of the span, when there is more than one (the feedback set's `fixes`). */
  fixes?: string[];
  category: "grammar" | "spelling";
  cls: ErrorClass;
  /** Knowledge point the error belongs to (errorConcept), or "other". */
  concept: string;
  explanation: string;
  hint: string;
}

export interface SynthCase {
  id: string;
  itemId: string;
  split: "eval" | "train";
  cls: SynthClass;
  concept: string;
  cefrLevel: SynthItem["cefrLevel"];
  /** The item as graded: for paraphrase cases the key leaves out the response. */
  content: ClosedContent | WritingContent;
  response: string;
  isCorrect: boolean;
  errors: SynthError[];
  /** Short writing: the text with every error fixed (the source the errors were put into). */
  corrected?: string;
}

// --- deterministic randomness and splitting -------------------------------------------------------

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: string): () => number {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Items, not cases, are split, so the eval never contains a variant of an item the model trained on. */
export const splitOf = (itemId: string, evalPercent = 20): "eval" | "train" => (hash(`split:${itemId}`) % 100 < evalPercent ? "eval" : "train");

/** Word-set overlap (Jaccard) of two sentences, ignoring case, punctuation and cues in parentheses. */
export function overlap(a: string, b: string): number {
  const words = (s: string) => new Set(s.replace(/\([^)]*\)/g, " ").toLowerCase().normalize("NFC").match(/\p{L}+/gu) ?? []);
  const x = words(a);
  const y = words(b);
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both || 1);
}
/** Two sentences this close are treated as the same sentence when keeping train and test apart. */
export const NEAR_DUPLICATE = 0.6;

// --- single-word changes (v1) ---------------------------------------------------------------------

function count(text: string, fragment: string): number {
  let n = 0;
  for (let hit = locate(text, fragment); hit; hit = locate(text, fragment, hit[0] + 1)) n++;
  return n;
}

const TENSE_NAME: Record<string, string> = {
  "ind:pre": "present",
  "ind:imp": "imperfect",
  "ind:fut": "future",
  "cnd:pre": "conditional",
  "sub:pre": "subjunctive",
};
const PERSONS = ["1s", "2s", "3s", "1p", "2p", "3p"];
const AUX_SWAP: Record<string, string> = { suis: "ai", ai: "suis", es: "as", as: "es", est: "a", a: "est", sommes: "avons", avons: "sommes", êtes: "avez", avez: "êtes", sont: "ont", ont: "sont" };
const PREPOSITIONS = [["à", "en", "au", "aux", "dans"], ["pour", "par"], ["sur", "dans"], ["depuis", "pendant"], ["avec", "chez"]];
/** Relatives (qui, que, dont, où) are the structural "relative" class, with context checks. */
/**
 * Object pronouns change in number only: from an English "it", « le » and « la » can both be right, but never
 * « les ». (COD/COI swaps are the structural "pronoun" rule, which checks the verb.)
 */
const PRONOUN_SWAP: Record<string, [string, string]> = {
  le: ["les", "pronoms_cod_coi"],
  la: ["les", "pronoms_cod_coi"],
  les: ["le", "pronoms_cod_coi"],
  lui: ["leur", "pronoms_cod_coi"],
  leur: ["lui", "pronoms_cod_coi"],
  y: ["en", "pronoms_y_en"],
  en: ["y", "pronoms_y_en"],
};
/** Article swaps; a gender swap (le/la, un/une) only before a word of one gender (not « collègue », « élève »). */
const ARTICLE_SWAP: Record<string, [string, string, "gender" | "number" | "partitive"]> = {
  le: ["la", "a1_genre_articles", "gender"],
  la: ["le", "a1_genre_articles", "gender"],
  un: ["une", "a1_genre_articles", "gender"],
  une: ["un", "a1_genre_articles", "gender"],
  les: ["le", "a1_genre_articles", "number"],
  des: ["un", "a1_genre_articles", "number"],
  du: ["des", "articles_partitifs", "partitive"],
};
/**
 * Nouns for people that take either gender (« le / la ministre », « un / une collègue »), which the lexicon often
 * lists with one: no gender swap before them. Words in -iste, -aire, -logue, -graphe, -crate are treated the same.
 */
const EITHER_GENDER = new Set([
  "ministre", "collègue", "élève", "secrétaire", "journaliste", "artiste", "juge", "médecin", "professeur", "photographe",
  "architecte", "guide", "membre", "responsable", "propriétaire", "locataire", "camarade", "enfant", "touriste", "cadre",
  "adulte", "partenaire", "concierge", "bibliothécaire", "libraire", "interprète", "psychologue", "comptable", "fonctionnaire",
  "gestionnaire", "stagiaire", "bénévole", "chef", "auteur", "docteur", "ingénieur", "pompier", "policier", "maire",
  "juriste", "notaire", "diplomate", "patient", "client", "élu", "jeune", "malade", "pilote", "athlète", "capitaine",
]);
const eitherGender = (w: string) => EITHER_GENDER.has(w) || /(iste|aire|logue|graphe|crate|ète)s?$/.test(w);
const QUANTITY = new Set(["pas", "plus", "jamais", "beaucoup", "peu", "trop", "assez", "moins", "autant", "combien"]);
const HOMOPHONES: Record<string, string> = { et: "est", est: "et", son: "sont", sont: "son", on: "ont", ont: "on", ou: "où", où: "ou", ces: "ses", ses: "ces", ce: "se", se: "ce", a: "à", à: "a", peu: "peut", peut: "peu" };
const ACCENTS: Record<string, string> = { é: "e", è: "e", ê: "e", à: "a", â: "a", ù: "u", û: "u", î: "i", ï: "i", ô: "o", ç: "c" };

const HINTS: Record<ErrorClass, string> = {
  tense: "Check the tense of the verb.",
  mood: "Check the mood: indicative or subjunctive?",
  person: "Who is the subject of this verb?",
  auxiliary: "Which auxiliary does this verb take?",
  agreement: "Check the agreement with the word it describes.",
  preposition: "Check the preposition.",
  pronoun: "Which pronoun replaces what here?",
  article: "Check the article.",
  accent: "Check the accents.",
  homophone: "Two words sound the same here: which one is it?",
  construction: "How is this verb built: with à, with de, or with nothing?",
  relative: "What does the relative pronoun do in its clause?",
  partitive: "What happens to du / de la / des after a negation?",
  missing_article: "Does this noun need an article?",
  comparative: "Some comparatives are irregular.",
  word_order: "Where does this adjective go?",
};

/** The knowledge point an error class belongs to, whatever item it appears in. */
export const CLASS_CONCEPT: Partial<Record<ErrorClass, string>> = {
  auxiliary: "pc_auxiliary",
  mood: "subjonctif_present",
  relative: "pronoms_relatifs",
  partitive: "articles_partitifs",
  comparative: "comparatifs",
  word_order: "accord_adjectifs",
  accent: "orthographe_accents",
  homophone: "orthographe_accents",
  pronoun: "pronoms_cod_coi",
};

export interface Change {
  /** Range of the source text that is replaced, and what replaces it. */
  start: number;
  end: number;
  replacement: string;
  cls: ErrorClass;
  category: SynthError["category"];
  explanation: string;
  concept?: string;
  /** Other replacements of the source range that are also correct (the other gender after « je »). */
  alternatives?: string[];
}

const ETRE_VERBS = new Set(["aller", "venir", "arriver", "partir", "entrer", "monter", "descendre", "naître", "mourir", "rester", "tomber", "devenir", "revenir", "rentrer", "retourner", "parvenir", "intervenir", "survenir", "décéder", "repartir", "redevenir", "ressortir", "sortir", "passer"]);
const FUTURE_MARKERS = /(?<!\p{L})(demain|bientôt|prochaine?s?|ce soir|cet (?:été|automne|hiver)|ce printemps|dans \d+|plus tard|l'an prochain)(?!\p{L})/iu;
const CLITICS = new Set(["me", "m", "te", "t", "se", "s", "le", "la", "les", "l", "lui", "leur", "y", "en", "ne", "n"]);
const SUBJECT_PERSON: Record<string, string> = { je: "1s", j: "1s", tu: "2s", il: "3s", elle: "3s", on: "3s", nous: "1p", vous: "2p", ils: "3p", elles: "3p" };

/** Finite readings of a verb form, the likeliest first: matching the subject pronoun before it, then auxiliaries. */
const verbReadings = (w: string, subject: string | undefined) =>
  analyses(lower(w))
    .flatMap((a) =>
      a.pos === "VER" || a.pos === "AUX"
        ? a.verb.flatMap((f) => {
            const m = /^(ind:pre|ind:imp|ind:fut|cnd:pre|sub:pre):([123][sp])$/.exec(f);
            return m ? [{ lemma: a.lemma, tense: m[1], person: m[2], feat: f, aux: a.pos === "AUX" }] : [];
          })
        : [],
    )
    .filter((v) => !subject || v.person === subject)
    // With no subject pronoun before it, the subject is a noun phrase: third person first.
    .sort((a, b) => Number(b.aux) - Number(a.aux) || (subject ? 0 : Number(b.person[0] === "3") - Number(a.person[0] === "3")));

/** True when `form` can also be read as `lemma` in `feat`: then the change wouldn't be an error. */
const alsoReads = (form: string, lemma: string, feat: string) => analyses(lower(form)).some((a) => a.lemma === lemma && a.verb.includes(feat));

/** Every single-word change that is wrong by construction, for one sentence. */
export function wordChanges(text: string): Change[] {
  const out: Change[] = [];
  const toks = tokens(text);
  toks.forEach((t, i) => {
    const w = lower(t.word);
    const next = toks[i + 1] ? lower(toks[i + 1].word) : "";
    const prevWord = toks[i - 1] && /^\s*['’]?\s*$/.test(text.slice(toks[i - 1].end, t.start)) ? lower(toks[i - 1].word) : undefined;
    const add = (replacement: string, cls: ErrorClass, category: SynthError["category"], explanation: string, concept?: string) => {
      if (!replacement || lower(replacement) === w) return;
      const fixed = withElision(text, t.start, t.end, keepCase(t.word, replacement));
      if (fixed) out.push({ ...fixed, cls, category, explanation, concept });
    };

    // An elided clitic (the "s" of "s'il") is not a word to change on its own.
    if (/^['’]/.test(text.slice(t.end))) return;
    // After an auxiliary, a form that can be a past participle is one ("j'ai prises"), not a finite verb.
    const afterAux = prevWord !== undefined && analyses(prevWord).some((a) => a.pos === "AUX");
    const participle = analyses(w).some((a) => a.verb.some((f) => f.startsWith("par:pas")));
    // Words joined by a hyphen are compounds ("rendez-vous"), except a verb inverted with its subject ("Pourriez-vous").
    const hyphenAfter = text[t.end] === "-";
    const compound = hyphenAfter && toks[i + 1] !== undefined && analyses(lower(text.slice(t.start, toks[i + 1].end))).some((a) => a.pos === "NOM");
    const inverted = hyphenAfter && !compound && toks[i + 1] !== undefined && SUBJECT_PERSON[next] !== undefined;
    if ((hyphenAfter && !inverted) || text[t.start - 1] === "-") return;
    const readings = analyses(w);
    const onlyVerb = readings.every((a) => a.pos === "VER" || a.pos === "AUX");
    const isAux = readings.some((a) => a.pos === "AUX");
    // After « le / la / les / l' », a word that is also a noun is that noun (« le cours », « la veille »), unless a
    // subject or « ne » comes first (« je le cours », « il ne la veille pas »).
    const beforePrev = toks[i - 2] ? lower(toks[i - 2].word) : undefined;
    const articleLike = prevWord !== undefined && ["le", "la", "les", "l"].includes(prevWord) && readings.some((a) => a.pos === "NOM") && !(beforePrev && (SUBJECT_PERSON[beforePrev] !== undefined || beforePrev === "ne" || beforePrev === "n"));
    const afterPronoun = prevWord !== undefined && !articleLike && (SUBJECT_PERSON[prevWord] !== undefined || CLITICS.has(prevWord));
    const subject = inverted ? SUBJECT_PERSON[next] : prevWord ? SUBJECT_PERSON[prevWord] : undefined;
    // Only words that are verbs here: auxiliaries, words with no other reading, or right after a pronoun.
    const finite = (afterAux && participle) || !(isAux || onlyVerb || afterPronoun) ? [] : verbReadings(t.word, subject);

    for (const v of finite.slice(0, 1)) {
      // With a future time word, present and future are both acceptable ("cet automne, je commence / commencerai").
      const futureWords = FUTURE_MARKERS.test(text);
      const interchangeable = (x: string) => futureWords && ["ind:pre", "ind:fut"].includes(x) && ["ind:pre", "ind:fut"].includes(v.tense);
      for (const target of ["ind:pre", "ind:imp", "ind:fut", "cnd:pre"].filter((x) => x !== v.tense && v.tense !== "sub:pre" && !interchangeable(x))) {
        const f = verbForm(v.lemma, `${target}:${v.person}`);
        if (f && !alsoReads(f, v.lemma, v.feat)) add(f, "tense", "grammar", `Here the verb is in the ${TENSE_NAME[v.tense]}: “${t.word}”.`);
      }
      const otherMood = v.tense === "ind:pre" ? "sub:pre" : v.tense === "sub:pre" ? "ind:pre" : null;
      if (otherMood) {
        const f = verbForm(v.lemma, `${otherMood}:${v.person}`);
        if (f && !alsoReads(f, v.lemma, v.feat)) add(f, "mood", "grammar", `This needs the ${v.tense === "sub:pre" ? "subjunctive" : "indicative"}: “${t.word}”.`);
      }
      for (const p of PERSONS.filter((x) => x !== v.person)) {
        const f = verbForm(v.lemma, `${v.tense}:${p}`);
        if (f && !alsoReads(f, v.lemma, v.feat)) add(f, "person", "grammar", `The verb agrees with its subject: “${t.word}”.`);
      }
    }

    // passer, sortir, monter… take either auxiliary (« elle a sorti le chien », « elle est sortie »): not swapped.
    const eitherAux = analyses(next).some((a) => ["passer", "sortir", "monter", "descendre", "rentrer", "retourner"].includes(a.lemma));
    // « être » + participle is a compound tense only for the verbs of movement and change and for pronominal verbs;
    // otherwise it is a passive or a state (« le bureau est fermé »), and « avoir » would make another sentence.
    const isEtre = analyses(w).some((a) => a.lemma === "être");
    const pronominal = beforePrev !== undefined && ["me", "m", "te", "t", "se", "s", "nous", "vous"].includes(beforePrev) || (prevWord !== undefined && ["me", "m", "te", "t", "se", "s"].includes(prevWord));
    const etreVerb = analyses(next).some((a) => ETRE_VERBS.has(a.lemma) && a.verb.some((f) => f.startsWith("par:pas")));
    if (AUX_SWAP[w] && !eitherAux && (!isEtre || etreVerb || pronominal) && analyses(next).some((a) => a.verb.some((f) => f.startsWith("par:pas")))) {
      add(AUX_SWAP[w], "auxiliary", "grammar", `This verb takes “${analyses(w).find((a) => a.pos === "AUX")?.lemma ?? w}” in compound tenses: “${t.word}”.`);
    }

    // Agreement only on a pure adjective, or on a participle after an auxiliary ("il fait" is not a participle).
    const pureAdj = readings.length > 0 && readings.every((a) => a.pos === "ADJ");
    // After an auxiliary it is the participle (« j'ai rempli »), even if the form is also an adjective.
    const adjOrPart =
      afterAux && participle
        ? readings.find((a) => a.verb.some((f) => f.startsWith("par:pas")))
        : pureAdj
          ? readings.find((a) => a.pos === "ADJ")
          : undefined;
    // Not a name (« des Philippines »).
    const name = i > 0 && t.word[0] !== t.word[0].toLowerCase();
    if (adjOrPart && !name) {
      const isPart = adjOrPart.pos !== "ADJ";
      const own = isPart ? adjOrPart.verb.find((f) => f.startsWith("par:pas")) : `${adjOrPart.gender}${adjOrPart.number}`;
      const variants = formsOfLemma(adjOrPart.lemma).filter((f) =>
        isPart ? f.verb.some((x) => x.startsWith("par:pas") && x !== own) : f.pos === "ADJ" && `${f.gender}${f.number}` !== own,
      );
      // With je / tu / nous / vous / on in the sentence, the gender of the person is unknown (« je suis allé » and
      // « allée » are both right): only a change of number is certainly wrong.
      const personal = /(?<!\p{L})(je|j|tu|nous|vous|on|me|m|te|t|moi|toi)(?!\p{L})/iu.test(text);
      const numberOf = (f: (typeof variants)[number]) => (isPart ? f.verb.filter((x) => x.startsWith("par:pas")).map((x) => x.slice(-1)) : [f.number]);
      const ownNumber = own!.slice(-1);
      const v = variants.find(
        (f) =>
          lower(f.form) !== w &&
          !analyses(lower(f.form)).some((a) => a.lemma === adjOrPart.lemma && (isPart ? a.verb.includes(own!) : `${a.gender}${a.number}` === own)) &&
          (!personal || (["s", "p"].includes(ownNumber) && numberOf(f).every((n) => n !== ownNumber && n !== ""))),
      );
      const withEtre = isPart && analyses(prevWord!).some((a) => a.lemma === "être");
      const explanation = !isPart
        ? `“${t.word}” agrees in gender and number with the noun it describes.`
        : withEtre
          ? `With « être », the participle agrees with the subject: “${t.word}”.`
          : `With « avoir », the participle agrees only with a direct object placed before the verb: “${t.word}”.`;
      // A participle with « être » after « je / tu / nous / vous »: the other gender is right too.
      const alternatives = personal && withEtre ? variants.filter((f) => numberOf(f).includes(ownNumber) && lower(f.form) !== w).map((f) => keepCase(t.word, f.form)) : [];
      if (v) {
        add(v.form, "agreement", "grammar", explanation, isPart ? "pp_agreement" : "accord_adjectifs");
        if (alternatives.length && out.length && out[out.length - 1].cls === "agreement") out[out.length - 1].alternatives = [...new Set(alternatives)];
      }
    }

    for (const g of PREPOSITIONS) {
      const to = g.find((x) => x !== w);
      // « à le » / « à les » would also need the contraction (« au », « aux »): two errors in one.
      if (g.includes(w) && to && !(to === "à" && ["le", "les"].includes(next))) add(to, "preposition", "grammar", `The preposition here is “${t.word}”.`);
    }
    const nextReadings = analyses(next);
    // After a subject pronoun or « ne », « les » before a verb form is a pronoun even if the form is also a noun (« je les aide »).
    const cliticSlot = prevWord !== undefined && (SUBJECT_PERSON[prevWord] !== undefined || prevWord === "ne" || prevWord === "n");
    const nounNext = nextReadings.some((a) => a.pos === "NOM" || a.pos === "ADJ") && !(cliticSlot && nextReadings.some((a) => a.pos === "VER" || a.pos === "AUX"));
    // « du / des » right after a noun is « de » + « le / les » (« la protection des locataires »), not an article.
    const contraction = ["du", "des"].includes(w) && prevWord !== undefined && analyses(prevWord).some((a) => a.pos === "NOM") && !analyses(prevWord).some((a) => a.pos === "VER" || a.pos === "AUX");
    if (nounNext && ARTICLE_SWAP[w] && !contraction) {
      const [to, concept, kind] = ARTICLE_SWAP[w];
      const nominal = nextReadings.filter((a) => a.pos === "NOM" || a.pos === "ADJ");
      const genders = new Set(nominal.map((a) => a.gender));
      // A number swap only before a word that is plural in form (« les repas » → « le repas » is still French).
      const pluralOnly = nominal.every((a) => a.number === "p");
      if (kind === "gender" ? genders.size === 1 && !genders.has("") && !eitherGender(next) : kind === "number" ? pluralOnly : true) add(to, "article", "grammar", `The article here is “${t.word}”.`, concept);
    }
    // « de » as an article after a quantity or a negation (« beaucoup de pain »), not the preposition (« le prix de »).
    if (nounNext && w === "de" && prevWord && QUANTITY.has(prevWord)) add("du", "article", "grammar", `After “${prevWord}”, the article is “de”.`, "articles_partitifs");
    // A pronoun only in front of its verb, never after a preposition (« avec lui », « en l'avenir »).
    // (and « en » before a present participle is the gerund: « en faisant »)
    const beforeVerb = !nounNext && nextReadings.some((a) => a.pos === "VER" || a.pos === "AUX") && !(w === "en" && nextReadings.some((a) => a.verb.includes("par:pre")));
    const afterPreposition = prevWord !== undefined && analyses(prevWord).some((a) => a.pos === "PRE");
    if (beforeVerb && !afterPreposition && PRONOUN_SWAP[w]) {
      const [to, concept] = PRONOUN_SWAP[w];
      add(to, "pronoun", "grammar", `The pronoun here is “${t.word}”.`, concept);
    }
    // Not right after an elided word (« c'est » → « c'et » is not the confusion learners make).
    const afterElision = /['’]$/.test(text.slice(0, t.start));
    if (HOMOPHONES[w] && !afterElision) add(HOMOPHONES[w], "homophone", "spelling", `“${HOMOPHONES[w]}” and “${t.word}” sound the same; here it is “${t.word}”.`);
    const accented = [...t.word].findIndex((ch) => ACCENTS[ch]);
    if (accented >= 0 && !HOMOPHONES[w]) {
      const chars = [...t.word];
      chars[accented] = ACCENTS[chars[accented]];
      add(chars.join(""), "accent", "spelling", `Accent: “${t.word}”.`);
    }
  });
  return out;
}

const STRUCTURAL_CONCEPT: Partial<Record<StructuralClass, string>> = { pronoun: "pronoms_cod_coi" };

/** Every change that is wrong by construction, for one sentence: single words, then structure. Distinct results only. */
export function candidateChanges(text: string): Change[] {
  const all: Change[] = [...wordChanges(text), ...structuralChanges(text).map((c) => ({ ...c, concept: c.concept ?? STRUCTURAL_CONCEPT[c.cls] }))];
  const seen = new Set<string>();
  return all.filter((c) => {
    const result = text.slice(0, c.start) + c.replacement + text.slice(c.end);
    if (result === text || seen.has(result)) return false;
    seen.add(result);
    return true;
  });
}

// --- applying changes and labelling them ----------------------------------------------------------

export interface Applied {
  response: string;
  /** One per change, in text order: a span that occurs once in the response, its correction, and other right fixes. */
  labels: { span: string; correction: string; fixes?: string[]; change: Change }[];
}

/**
 * Apply changes that are at least one word apart, and give each a span that occurs exactly once in the response
 * (widened with neighbouring words when needed), never reaching another change, with a correction that fixes only
 * that change. Null when the changes are too close or no such span exists.
 */
export function applyChanges(text: string, changes: Change[]): Applied | null {
  const sorted = [...changes].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let k = 1; k < sorted.length; k++) {
    if (sorted[k].start < sorted[k - 1].end || tokens(text.slice(sorted[k - 1].end, sorted[k].start)).length === 0) return null;
  }
  let response = "";
  let pos = 0;
  const regions: { rs: number; re: number; c: Change }[] = [];
  for (const c of sorted) {
    response += text.slice(pos, c.start);
    const rs = response.length;
    response += c.replacement;
    regions.push({ rs, re: response.length, c });
    pos = c.end;
  }
  response += text.slice(pos);
  const toks = tokens(response);
  if (!toks.length) return null;

  const labels: Applied["labels"] = [];
  for (const [k, { rs, re, c }] of regions.entries()) {
    // The words the change touches (for a pure deletion, the words on both sides of it).
    let lo0 = toks.findIndex((t) => t.end > rs);
    let hi0 = toks.findLastIndex((t) => t.start < re);
    if (lo0 < 0) lo0 = toks.length - 1;
    if (hi0 < 0) hi0 = 0;
    if (hi0 < lo0) [lo0, hi0] = [hi0, lo0];
    // The narrowest span (fewest added words, rightwards first) that occurs once, whose correction does not occur
    // in the response, with no space at either edge and no other change inside.
    const tryWords = (lo: number, hi: number) => {
      const a = Math.min(toks[lo].start, rs);
      const b = Math.max(toks[hi].end, re);
      if (regions.some((r, j) => j !== k && (r.rs === r.re ? a <= r.rs && r.rs <= b : r.rs < b && a < r.re))) return null;
      const span = response.slice(a, b);
      const correction = response.slice(a, rs) + text.slice(c.start, c.end) + response.slice(re, b);
      if (/^\s|\s$/.test(span) || /^\s|\s$/.test(correction) || !span.trim() || !correction.trim()) return null;
      return count(response, span) === 1 && count(response, correction) === 0 ? { span, correction } : null;
    };
    let found: { span: string; correction: string } | null = null;
    for (let extra = 0; extra <= 6 && !found; extra++) {
      for (let left = 0; left <= extra && !found; left++) {
        const lo = lo0 - left;
        const hi = hi0 + extra - left;
        if (lo >= 0 && hi < toks.length) found = tryWords(lo, hi);
      }
    }
    if (!found) return null;
    const at = response.indexOf(found.span);
    const fixes = c.alternatives?.length ? [found.correction, ...c.alternatives.map((alt) => response.slice(at, rs) + alt + response.slice(re, at + found!.span.length))] : undefined;
    labels.push({ ...found, ...(fixes ? { fixes } : {}), change: c });
  }
  // Sanity: the corrections, applied to their spans, give back the source exactly.
  let restored = response;
  for (const l of [...labels].reverse()) {
    const at = locate(restored, l.span);
    if (!at) return null;
    restored = restored.slice(0, at[0]) + l.correction + restored.slice(at[1]);
  }
  return restored === text ? { response, labels } : null;
}

/** Back-compatible single change. */
export function applyChange(text: string, c: Change): { response: string; span: string; correction: string } | null {
  const a = applyChanges(text, [c]);
  return a ? { response: a.response, span: a.labels[0].span, correction: a.labels[0].correction } : null;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Item concepts an error of these classes can belong to; otherwise its concept is "other". */
const VERB_CONCEPTS = new Set([
  "pc_auxiliary", "pp_agreement", "imparfait_vs_pc", "subjonctif_present", "conditionnel_present", "si_clauses", "futur_simple",
  "a1_etre", "a1_avoir", "a1_verbes_er", "a1_aller_venir", "a1_vouloir_pouvoir", "a1_pronominaux", "a1_verbes_irreguliers",
  "a1_futur_proche", "a1_passe_compose", "a1_imperatif", "a2_imparfait", "a2_conseils", "b1_plus_que_parfait", "b1_gerondif",
  "b1_discours_rapporte", "b2_subjonctif_conjonctions", "b2_conditionnel_passe", "b2_passif",
]);
export const CLASS_ITEM_CONCEPTS: Partial<Record<ErrorClass, ReadonlySet<string>>> = {
  tense: VERB_CONCEPTS,
  person: VERB_CONCEPTS,
  preposition: new Set(["prepositions_lieux", "a1_aller_venir", "a1_ou_est"]),
  construction: new Set(["a1_gouts", "a1_vouloir_pouvoir", "a2_conseils"]),
};

/** The knowledge point of an error: its rule's or class's own, or the item's when the class can belong to it, else "other". */
export function errorConcept(cls: ErrorClass, itemConcept: string, ruleConcept?: string): string {
  return ruleConcept ?? CLASS_CONCEPT[cls] ?? (CLASS_ITEM_CONCEPTS[cls]?.has(itemConcept) ? itemConcept : "other");
}

const toError = (l: Applied["labels"][number], itemConcept: string): SynthError => ({
  span: l.span,
  correction: l.correction,
  ...(l.fixes ? { fixes: l.fixes } : {}),
  category: l.change.category,
  cls: l.change.cls,
  concept: errorConcept(l.change.cls, itemConcept, l.change.concept),
  explanation: l.change.explanation,
  hint: HINTS[l.change.cls],
});

/**
 * Changes for a closed item, in the coordinates of `source`. Fill-in items are changed inside the whole sentence
 * (the subject and the verb's context are there) and only changes inside the blank are kept.
 */
function itemChanges(content: ClosedContent, source: string): Change[] {
  if (content.type !== "fill_blank" || !content.prompt.includes("___")) return candidateChanges(source);
  const prompt = content.prompt.replace(/___\s*\([^)]*\)/, "___");
  const at = prompt.indexOf("___");
  const full = prompt.replace("___", source);
  return candidateChanges(full)
    .filter((c) => c.start >= at && c.end <= at + source.length)
    .map((c) => ({ ...c, start: c.start - at, end: c.end - at }));
}

export const STRUCTURAL_CLASSES: ReadonlySet<ErrorClass> = new Set(["construction", "pronoun", "relative", "partitive", "missing_article", "comparative", "word_order"]);
const RARE_CLASSES: ReadonlySet<ErrorClass> = new Set(["relative", "partitive", "comparative", "word_order", "construction"]);
const structuralFirst = (cs: Change[]) => [...cs.filter((c) => STRUCTURAL_CLASSES.has(c.cls)), ...cs.filter((c) => !STRUCTURAL_CLASSES.has(c.cls))];

/**
 * Every synthetic case for one item: at most one per error class (from the first accepted answer that allows it),
 * one with two errors (one of them structural when possible), one paraphrase. With `only`, single errors are of
 * those classes and the two-error case has at least one.
 */
export function synthesizeItem(item: SynthItem, only?: ReadonlySet<ErrorClass>): SynthCase[] {
  const r = rng(`${SYNTH_VERSION}:${item.id}`);
  const split = splitOf(item.splitKey ?? item.id);
  const keys = item.content.acceptedAnswers;
  const source = keys[0];
  const base = { itemId: item.id, split, concept: item.concept, cefrLevel: item.cefrLevel };
  const out: SynthCase[] = [];
  const wrong = (a: Applied | null) => a !== null && matchAcceptedAnswer(item.content, a.response) !== "exact";

  const allowed = (c: Change) => !only || only.has(c.cls);
  const changes = itemChanges(item.content, source);
  const byClass = new Map<ErrorClass, { key: string; change: Change }[]>();
  keys.forEach((key, k) => {
    for (const c of k === 0 ? changes : itemChanges(item.content, key)) {
      const list = byClass.get(c.cls) ?? [];
      // Another accepted answer only for a class the first one can't show.
      if (k === 0 || list.every((x) => x.key === key)) byClass.set(c.cls, [...list, { key, change: c }]);
    }
  });
  for (const [cls, list] of byClass) {
    if (only && !only.has(cls)) continue;
    // The rare structural classes take up to three different changes of one item, the others one.
    const most = RARE_CLASSES.has(cls) ? 3 : 1;
    let made = 0;
    for (const { key, change } of shuffle(list, r)) {
      const applied = applyChanges(key, [change]);
      if (!wrong(applied) || out.some((o) => o.response === applied!.response)) continue;
      made++;
      out.push({ ...base, id: `syn-${slug(item.id)}-${slug(cls)}${made > 1 ? `-${made}` : ""}`, cls, content: item.content, response: applied!.response, isCorrect: false, errors: applied!.labels.map((l) => toError(l, item.concept)) });
      if (made >= most) break;
    }
  }

  // Two errors of different classes, in sentences long enough to hold them apart.
  if (item.content.type !== "fill_blank" && tokens(source).length >= 6 && new Set(changes.map((c) => c.cls)).size >= 2) {
    const shuffled = structuralFirst(shuffle(changes, r));
    search: for (let i = 0; i < shuffled.length; i++) {
      for (let j = i + 1; j < shuffled.length && j < i + 12; j++) {
        if (shuffled[i].cls === shuffled[j].cls || !(allowed(shuffled[i]) || allowed(shuffled[j]))) continue;
        const applied = applyChanges(source, [shuffled[i], shuffled[j]]);
        if (!wrong(applied)) continue;
        out.push({ ...base, id: `syn-${slug(item.id)}-multi`, cls: "multi", content: item.content, response: applied!.response, isCorrect: false, errors: applied!.labels.map((l) => toError(l, item.concept)) });
        break search;
      }
    }
  }

  if (keys.length > 1) {
    const k = 1 + Math.floor(r() * (keys.length - 1));
    const content = { ...item.content, acceptedAnswers: keys.filter((_, i) => i !== k) };
    if (matchAcceptedAnswer(content, keys[k]) !== "exact") {
      out.push({ ...base, id: `syn-${slug(item.id)}-paraphrase`, cls: "paraphrase", content, response: keys[k], isCorrect: true, errors: [] });
    }
  }
  return out;
}

// --- short writing from lesson examples -----------------------------------------------------------

export interface WritingSource {
  /** Lesson key (a knowledge point). */
  key: string;
  title: string;
  level: SynthItem["cefrLevel"];
  examples: string[];
}

/**
 * Example sentences usable in a written text: statements (or exclamations) of 4+ words, no dialogue, no cues,
 * no spoken-only forms (« J'ai pas le temps », a negation without « ne »).
 */
export function usableSentence(s: string): boolean {
  const t = s.trim();
  if (!/[.!]$/.test(t) || /[—–:;()[\]{}«»/$…]|\d|^-/.test(t)) return false;
  return t.split(/\s+/).length >= 4 && writtenFrench(t);
}

/** Not spoken-only French: a negation keeps its « ne » (lessons show « J'ai pas le temps » as spoken usage). */
export function writtenFrench(s: string): boolean {
  const toks = tokens(s).map((x) => x.lw);
  const negation = toks.findIndex((w) => ["pas", "jamais"].includes(w));
  return negation < 0 || toks.slice(0, negation).some((w) => w === "ne" || w === "n");
}

const WRITING_INSTRUCTIONS = "Écrivez un court texte en français.";

/**
 * Up to three short texts per lesson, each three of its example sentences: one with two or three errors (one per
 * sentence, different classes), one with one error, one with none. `allow` filters sentences (e.g. to keep test
 * sentences out of training).
 */
export function synthesizeWriting(src: WritingSource, allow: (sentence: string) => boolean = () => true): SynthCase[] {
  const r = rng(`${SYNTH_VERSION}:writing:${src.key}`);
  const itemId = `writing:${src.key}`;
  const split = splitOf(`lesson:${src.key}`);
  const pool = shuffle([...new Set(src.examples.map((s) => s.trim()))].filter((s) => usableSentence(s) && allow(s)), r);
  if (pool.length < 3) return [];
  const content = (text: string): WritingContent => {
    const n = text.split(/\s+/).length;
    return {
      type: "short_writing",
      instructions: WRITING_INSTRUCTIONS,
      prompt: `Écrivez trois phrases qui utilisent ce point de la leçon : « ${src.title} ».`,
      minWords: Math.max(5, Math.floor(n * 0.6)),
      maxWords: Math.ceil(n * 1.6),
      requiredElements: ["trois phrases", `le point « ${src.title} »`],
      hint: null,
    };
  };
  const out: SynthCase[] = [];
  const plans = [2 + (r() < 0.4 ? 1 : 0), 1, 0];
  plans.forEach((nErrors, v) => {
    const sentences = [0, 1, 2].map((k) => pool[(v * 2 + k) % pool.length]);
    if (new Set(sentences).size < 3) return;
    const text = sentences.join(" ");
    const id = `syn-writing-${slug(src.key)}-${v + 1}`;
    const base = { id, itemId, split, cls: "writing" as const, concept: src.key, cefrLevel: src.level, content: content(text) };
    if (nErrors === 0) {
      out.push({ ...base, response: text, isCorrect: true, errors: [], corrected: text });
      return;
    }
    // Candidate changes per sentence, in the text's coordinates.
    let offset = 0;
    const perSentence = sentences.map((s) => {
      const at = text.indexOf(s, offset);
      offset = at + s.length;
      // No key to compare with: another tense or mood is often still correct French (« ils auront eu un bébé »).
      return candidateChanges(s)
        .filter((c) => c.cls !== "tense" && c.cls !== "mood")
        .map((c) => ({ ...c, start: c.start + at, end: c.end + at }));
    });
    for (let attempt = 0; attempt < 12; attempt++) {
      const hosts = shuffle([0, 1, 2], r).slice(0, nErrors);
      const used = new Set<ErrorClass>();
      const picked: Change[] = [];
      for (const h of hosts) {
        const options = perSentence[h].filter((c) => !used.has(c.cls));
        const classes = [...new Set(options.map((c) => c.cls))];
        if (!classes.length) break;
        // Structural errors are rarer in the items, so a text takes one when its sentence allows it (60%).
        const structural = classes.filter((c) => STRUCTURAL_CLASSES.has(c));
        const from = structural.length && r() < 0.6 ? structural : classes;
        const cls = from[Math.floor(r() * from.length)];
        const choices = options.filter((c) => c.cls === cls);
        picked.push(choices[Math.floor(r() * choices.length)]);
        used.add(cls);
      }
      if (picked.length !== nErrors) continue;
      const applied = applyChanges(text, picked);
      if (!applied) continue;
      out.push({ ...base, response: applied.response, isCorrect: false, errors: applied.labels.map((l) => toError(l, src.key)), corrected: text });
      return;
    }
  });
  return out;
}

// --- training target -------------------------------------------------------------------------------

const NUMBER_WORDS = ["no", "one", "two", "three", "four"];

/** The evaluation a perfect grader would return: the training target for a small model. */
export function targetEvaluation(c: SynthCase): RawEvaluation {
  const n = c.errors.length;
  const writing = c.content.type === "short_writing";
  const classes = [...new Set(c.errors.map((e) => e.cls.replace("_", " ")))].join(", ");
  return {
    is_correct: c.isCorrect,
    score: c.isCorrect ? 1 : writing ? Math.max(0.4, 1 - 0.15 * n) : n === 1 ? 0.5 : 0.25,
    confidence: 0.9,
    task_completed: true,
    feedback_summary: c.isCorrect
      ? writing
        ? "Well done: no language errors, and the task is done."
        : "Correct: this is another right way to say it."
      : `Almost: ${NUMBER_WORDS[n] ?? n} mistake${n > 1 ? "s" : ""} to fix (${classes}).`,
    errors: c.errors.map((e) => ({
      category: e.category,
      concept: e.concept,
      original: e.span,
      correction: e.correction,
      explanation: e.explanation,
      hint: e.hint,
      existing_error_id: null,
    })),
    improved_version: writing ? (c.corrected ?? c.response) : null,
  };
}
