/**
 * Structural changes for synthetic grading data (docs/grading.md, "Synthetic data"): errors that change how a
 * sentence is built rather than the form of one word. Each rule fires only where the lexicon and a short
 * context window show that the change is wrong in French, not just different, and stays silent otherwise:
 * a missed opportunity costs one training example, a wrong label teaches the grader a false rule.
 *
 * Classes:
 * - construction: a verb's preposition (« téléphoner à », « essayer de » + infinitive, « aimer » + infinitive,
 *   « attendre » with no « pour », « entrer dans »)
 * - pronoun: a direct object pronoun for a verb built with « à » and the reverse (« je lui téléphone », « je l'aide »)
 * - relative: qui / que / dont / où
 * - partitive: « du / de la / des » kept after a negation
 * - missing_article: an object noun without its article
 * - comparative: « plus bon », « plus bien »
 * - word_order: an adjective on the wrong side of its noun
 */
import { analyses } from "./morphology";

export interface Token {
  word: string;
  lw: string;
  start: number;
  end: number;
}

export function tokens(text: string): Token[] {
  return [...text.matchAll(/[\p{L}\p{M}]+/gu)].map((m) => ({ word: m[0], lw: m[0].toLowerCase(), start: m.index!, end: m.index! + m[0].length }));
}

export const lower = (w: string) => w.toLowerCase();
export const keepCase = (like: string, w: string) => (like[0] !== like[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w);

export const VOWEL_START = /^[aeiouyàâäéèêëîïôöùûüœæh]/i;
export const ELIDES: Record<string, string> = { je: "j'", me: "m'", te: "t'", se: "s'", le: "l'", la: "l'", ne: "n'", de: "d'", que: "qu'", ce: "c'" };
const UNELIDES: Record<string, string> = { "j'": "je", "m'": "me", "t'": "te", "s'": "se", "n'": "ne", "d'": "de", "qu'": "que", "c'": "ce" };

/**
 * Keep elision consistent after a change, the way a learner would write it: "j'" + "suis" becomes "je suis",
 * "le" + "appelle" becomes "l'appelle", "je" + "ai" becomes "j'ai". Null when it can't be done (an "l'" whose
 * article is unknown).
 */
export function withElision(text: string, start: number, end: number, replacement: string): { start: number; end: number; replacement: string } | null {
  const before = text.slice(0, start);
  const clitic = /(?:^|[^\p{L}])((?:qu|[jmtsnlcd])['’])$/iu.exec(before);
  if (clitic && replacement && !VOWEL_START.test(replacement)) {
    const full = UNELIDES[lower(clitic[1]).replace("’", "'")];
    if (!full) return null;
    const at = start - clitic[1].length;
    return { start: at, end, replacement: keepCase(clitic[1], full) + " " + replacement };
  }
  const after = text.slice(end);
  const elided = ELIDES[lower(replacement)];
  if (elided && /^ \p{L}/u.test(after) && VOWEL_START.test(after.slice(1))) {
    return { start, end: end + 1, replacement: keepCase(replacement, elided) };
  }
  const prev = /(?:^|[^\p{L}'’])(\p{L}+) $/u.exec(before);
  if (prev && ELIDES[lower(prev[1])] && VOWEL_START.test(replacement)) {
    const at = start - prev[1].length - 1;
    return { start: at, end, replacement: keepCase(prev[1], ELIDES[lower(prev[1])]) + replacement };
  }
  return { start, end, replacement };
}

export type StructuralClass = "construction" | "pronoun" | "relative" | "partitive" | "missing_article" | "comparative" | "word_order";

export interface StructuralChange {
  start: number;
  end: number;
  replacement: string;
  cls: StructuralClass;
  category: "grammar";
  explanation: string;
  /** Knowledge point, when the rule knows it better than its class does. */
  concept?: string;
}

// --- lexicon helpers -------------------------------------------------------------------------------

const isVerbPos = (pos: string) => pos === "VER" || pos === "AUX";
const FINITE = /^(ind|sub|cnd|imp):/;
const finiteLemmas = (w: string) => [...new Set(analyses(w).filter((a) => isVerbPos(a.pos) && a.verb.some((f) => FINITE.test(f))).map((a) => a.lemma))];
const isAuxFinite = (w: string) => analyses(w).some((a) => a.pos === "AUX" && a.verb.some((f) => FINITE.test(f)));
const participleLemmas = (w: string) => [...new Set(analyses(w).filter((a) => isVerbPos(a.pos) && a.verb.some((f) => f.startsWith("par:pas"))).map((a) => a.lemma))];
/** Infinitive by form and lexicon both (the table lists "inf" on a few finite forms, e.g. "viens"). */
const infinitiveLemmas = (w: string) =>
  /(er|ir|re|oir|ïr)$/.test(w) ? [...new Set(analyses(w).filter((a) => isVerbPos(a.pos) && a.verb.includes("inf")).map((a) => a.lemma))] : [];
const isNoun = (w: string) => analyses(w).some((a) => a.pos === "NOM");
const isAdjOnly = (w: string) => analyses(w).length > 0 && analyses(w).every((a) => a.pos === "ADJ");

/** Number of a noun, and its gender when the lexicon agrees on one (plurals don't need it). */
function nounFeatures(w: string): { gender: "m" | "f" | null; number: "s" | "p" } {
  const nouns = analyses(w).filter((a) => a.pos === "NOM");
  const genders = new Set(nouns.map((a) => a.gender).filter(Boolean));
  const numbers = new Set(nouns.map((a) => a.number).filter(Boolean));
  const number = numbers.size === 1 ? [...numbers][0] : /[sx]$/.test(w) ? "p" : "s";
  return { gender: genders.size === 1 ? ([...genders][0] as "m" | "f") : null, number: number as "s" | "p" };
}

const SUBJECTS = new Set(["je", "j", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles"]);
const DETERMINERS = new Set([
  "le", "la", "les", "l", "un", "une", "des", "du", "ce", "cet", "cette", "ces",
  "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "nos", "votre", "vos", "leur", "leurs",
]);
const CLITIC_OBJECTS = new Set(["me", "m", "te", "t", "se", "s", "le", "la", "les", "l", "lui", "leur", "y", "en", "nous", "vous", "ne", "n"]);
const isName = (t: Token | undefined) => !!t && t.word[0] !== t.word[0].toLowerCase();

// --- verb lists (curated; each verb's construction checked against standard usage) ------------------

/** Built with « à » + person and never with a direct object person: the pronoun is lui / leur. */
const INDIRECT_ONLY = new Set(["téléphoner", "ressembler", "obéir", "désobéir", "sourire", "plaire", "mentir", "succéder"]);
/** Built with a direct object person: the pronoun is le / la / l' / les, never lui / leur. */
const DIRECT_ONLY = new Set([
  "aider", "appeler", "inviter", "voir", "connaître", "écouter", "attendre", "regarder", "remercier", "rencontrer",
  "accompagner", "retrouver", "féliciter", "encourager", "aimer", "adorer", "détester", "emmener", "contacter",
  "consulter", "prévenir", "embrasser", "chercher", "accueillir", "soigner", "comprendre",
]);
/** « verbe + de + infinitif ». */
const DE_INF = new Set(["essayer", "oublier", "refuser", "accepter", "décider", "arrêter", "finir", "choisir", "éviter", "promettre", "regretter", "rêver"]);
/** « verbe + à + infinitif ». (commencer / continuer take both, so they are left out.) */
const A_INF = new Set(["apprendre", "réussir", "hésiter", "aider", "inviter", "chercher", "arriver", "s'habituer", "habituer", "encourager"]);
/** « verbe + infinitif » with no preposition, where learners add « de » (« j'aime de lire »). */
const BARE_INF = new Set(["aimer", "préférer", "détester", "adorer", "espérer"]);
/** Built with « à » before a person or a thing: dropping it is wrong. */
const A_OBJECT = new Set(["téléphoner", "ressembler", "obéir", "répondre", "parler", "plaire", "sourire"]);
/** Direct object verbs English speakers build with "for": attendre / chercher + pour. */
const NO_POUR = new Set(["attendre", "chercher"]);
/** Verbs whose negated object takes « de » (direct objects); être and its kind keep their article. */
const NEG_DE = new Set([
  "avoir", "manger", "boire", "acheter", "prendre", "faire", "trouver", "recevoir", "porter", "commander", "cuisiner",
  "écrire", "lire", "voir", "utiliser", "vouloir", "mettre", "vendre", "gagner", "offrir", "chercher", "conduire",
  "louer", "payer", "ajouter", "envoyer", "préparer", "consommer", "garder", "connaître", "rencontrer", "visiter",
]);
/** Verbs after which an article may legitimately be missing (attributes, languages, names). */
const ARTICLE_OPTIONAL = new Set(["être", "devenir", "rester", "sembler", "paraître", "parler", "appeler", "nommer", "élire", "changer", "avoir"]);
/**
 * Nouns that can follow a verb with no article: days and months (« je travaille lundi »), and the nouns of
 * verb + noun phrases (« prendre rendez-vous », « porter plainte », « faire attention », « avoir faim »).
 */
const NO_ARTICLE_NOUNS = new Set([
  "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "janvier", "février", "mars", "avril", "mai",
  "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre", "midi", "minuit",
  "rendez", "plainte", "conseil", "attention", "contact", "visite", "confiance", "part", "partie", "lieu", "congé", "feu",
  "soin", "place", "fin", "peur", "envie", "besoin", "faim", "soif", "mal", "froid", "chaud", "raison", "tort", "honte",
  "cours", "connaissance", "note", "parole", "sens", "face", "appel", "naissance", "position", "service",
  // prendre / faire / avoir / donner + noun idioms, and quantity nouns (« quantité de gens »)
  "vigueur", "forme", "racine", "goût", "conscience", "parti", "possession", "effet", "acte", "garde", "refuge",
  "semblant", "fortune", "signe", "défaut", "usage", "preuve", "honneur", "pitié", "horreur", "hâte", "affaire",
  "quantité", "nombre", "assez", "rapport", "suite", "cause", "faillite", "patience", "courage", "vie",
]);
/** Nouns followed by a « que » that introduces a clause, not a relative (« l'idée que », « le fait que »). */
const COMPLETIVE_NOUNS = new Set([
  "impression", "idée", "fait", "peur", "sentiment", "espoir", "nouvelle", "preuve", "certitude", "chance", "possibilité",
  "risque", "condition", "sorte", "façon", "manière", "pensée", "avis", "opinion", "conviction", "crainte", "doute", "hypothèse",
]);
/** Words that make « que » a conjunction or a comparison (« parce que », « avant que », « plus… que »). */
const QUE_CONJ = new Set(["parce", "pour", "bien", "alors", "tandis", "avant", "après", "depuis", "pendant", "dès", "sans", "afin", "ainsi", "tant", "si", "sauf", "lors", "jusqu", "même"]);
/** Before the noun (BAGS core) and wrong or very marked after it. */
const BEFORE_NOUN = new Set(["petit", "joli", "beau", "bon", "mauvais"]);
/** After the noun and wrong before it: colours and nationalities. */
const AFTER_NOUN = new Set([
  "rouge", "bleu", "vert", "noir", "blanc", "jaune", "gris", "rose", "violet", "marron", "brun",
  "français", "anglais", "canadien", "chinois", "américain", "italien", "japonais", "québécois", "espagnol", "allemand",
  "mexicain", "marocain", "algérien", "indien", "vietnamien", "coréen", "brésilien", "haïtien", "libanais", "syrien",
  "ukrainien", "philippin", "sénégalais", "iranien", "tunisien", "camerounais", "colombien", "portugais", "russe",
]);
/** Places, and the verbs that take a place as a direct object (« la ville que j'habite » is grammatical). */
const PLACE_OBJECT_VERBS = new Set(["habiter", "visiter", "quitter", "connaître", "aimer", "choisir", "préférer", "trouver", "adorer", "détester", "découvrir", "voir"]);
/** « le jour où », « le moment où »: « que » is also found there, so où → que is not generated. */
const TIME_NOUNS = new Set(["jour", "moment", "année", "an", "fois", "matin", "soir", "époque", "mois", "semaine", "heure", "instant", "période", "saison", "été", "hiver", "printemps", "automne", "siècle", "nuit", "soirée", "journée", "temps"]);

const ADJ_LEMMA = (w: string) => analyses(w).find((a) => a.pos === "ADJ")?.lemma;

// --- the rules -------------------------------------------------------------------------------------

/** Every structural change for one sentence that is wrong by construction. */
export function structuralChanges(text: string): StructuralChange[] {
  const out: StructuralChange[] = [];
  const toks = tokens(text);
  /** Text between token i and the next one. */
  const gap = (i: number) => (i + 1 < toks.length ? text.slice(toks[i].end, toks[i + 1].start) : text.slice(toks[i].end));
  /** Token i is followed by i+1 in the same phrase: a space or an elision apostrophe, no punctuation. */
  const joined = (i: number) => i + 1 < toks.length && /^(\s+|['’])$/.test(gap(i));
  const elided = (i: number) => /^['’]$/.test(gap(i));
  const hyphenated = (i: number) => text[toks[i].start - 1] === "-" || text[toks[i].end] === "-";
  const add = (start: number, end: number, replacement: string, cls: StructuralClass, explanation: string, elide = true, concept?: string) => {
    const fixed = elide ? withElision(text, start, end, replacement) : { start, end, replacement };
    if (fixed && text.slice(fixed.start, fixed.end) !== fixed.replacement) out.push({ ...fixed, cls, category: "grammar", explanation, ...(concept ? { concept } : {}) });
  };
  /** Lemmas of the verb that a clitic at i belongs to: the next word, or the participle after an auxiliary. */
  const verbAfter = (i: number): string[] => {
    const j = i + 1;
    if (!joined(i) || j >= toks.length || hyphenated(j)) return [];
    const w = toks[j].lw;
    if (isAuxFinite(w) && joined(j) && toks[j + 1]) {
      const p = participleLemmas(toks[j + 1].lw);
      if (p.length) return p;
    }
    return [...finiteLemmas(w), ...infinitiveLemmas(w)];
  };
  /** A clitic object position: after a subject pronoun or « ne », or between a verb and its infinitive. */
  const cliticPosition = (i: number) => {
    const prev = toks[i - 1];
    if (!prev || !joined(i - 1)) return false;
    if (SUBJECTS.has(prev.lw) || prev.lw === "ne" || prev.lw === "n") return true;
    return finiteLemmas(prev.lw).length > 0 && toks[i + 1] !== undefined && infinitiveLemmas(toks[i + 1].lw).length > 0;
  };

  toks.forEach((t, i) => {
    const w = t.lw;
    const next = toks[i + 1];
    const prev = toks[i - 1];
    if (hyphenated(i)) return;

    // pronoun: lui / leur for a verb built with « à », le / la / l' / les for a direct object verb.
    if ((w === "lui" || w === "leur") && cliticPosition(i) && next && !DETERMINERS.has(next.lw)) {
      const lemma = verbAfter(i).find((l) => INDIRECT_ONLY.has(l));
      if (lemma) add(t.start, t.end, keepCase(t.word, w === "lui" ? "le" : "les"), "pronoun", `« ${lemma} » is built with « à » (${lemma} à quelqu'un), so its pronoun is « ${w} », not « ${w === "lui" ? "le / la" : "les"} ».`);
    }
    if (["le", "la", "les", "l"].includes(w) && cliticPosition(i) && (w !== "l" || elided(i)) && (w === "l" || !elided(i))) {
      const lemma = verbAfter(i).find((l) => DIRECT_ONLY.has(l));
      if (lemma) {
        const pro = w === "les" ? "leur" : "lui";
        const explanation = `« ${lemma} » takes a direct object (${lemma} quelqu'un), so its pronoun is « ${w === "l" ? "l'" : w} », not « ${pro} ».`;
        if (w === "l") add(t.start, next!.start, keepCase(t.word, pro) + " ", "pronoun", explanation, false);
        else add(t.start, t.end, keepCase(t.word, pro), "pronoun", explanation);
      }
    }

    // relative: qui / que / dont / où after a noun (or « ce »).
    // The antecedent is a noun with its determiner (« les photos que »), or « ce / celui… » (« ce que »), never the
    // « ce » of « est-ce que » or « jusqu'à ce que »: there « que » is a conjunction.
    const before = toks[i - 2];
    const antecedent =
      prev &&
      before &&
      joined(i - 1) &&
      !elided(i - 1) &&
      joined(i - 2) &&
      ((["ce", "celui", "celle", "ceux", "celles"].includes(prev.lw) && !hyphenated(i - 1) && before.lw !== "à") ||
        (isNoun(prev.lw) && !isName(prev) && DETERMINERS.has(before.lw)));
    if (antecedent && ["qui", "que", "qu", "dont", "où"].includes(w) && next && joined(i)) {
      const comparative =
        toks.slice(0, i).some((x) => ["plus", "moins", "autant", "aussi", "même", "tel", "telle", "autre", "autres", "meilleur", "meilleure", "meilleurs", "meilleures", "mieux", "pire"].includes(x.lw)) ||
        // « C'est pendant la tempête que… »: a cleft on an adverbial, « que » is not a relative.
        /^c['’]est (pendant|à|au|en|dans|avec|pour|depuis|grâce|après|avant|lors|par|sur|sous|chez)\b/i.test(text.trim()) ||
        QUE_CONJ.has(prev.lw) ||
        COMPLETIVE_NOUNS.has(prev.lw) ||
        TIME_NOUNS.has(prev.lw);
      const subjectNext = SUBJECTS.has(next.lw) || DETERMINERS.has(next.lw) || isName(next);
      if (w === "qui" && !subjectNext && (finiteLemmas(next.lw).length > 0 || ["ne", "n", "me", "m", "te", "t", "se", "s", "lui", "leur", "y", "en"].includes(next.lw))) {
        add(t.start, t.end, keepCase(t.word, "que"), "relative", "The relative pronoun is the subject of the verb that follows, so it is « qui ».");
      }
      if ((w === "que" || w === "qu") && !comparative && subjectNext) {
        const explanation = "The verb that follows already has its subject; the relative pronoun is its object, so it is « que ».";
        if (w === "qu" && elided(i)) add(t.start, next.start, keepCase(t.word, "qui") + " ", "relative", explanation, false);
        else if (w === "que") add(t.start, t.end, keepCase(t.word, "qui"), "relative", explanation);
      }
      if (w === "dont" && subjectNext) add(t.start, t.end, keepCase(t.word, "que"), "relative", "The verb is built with « de » (parler de, avoir besoin de…), so the relative pronoun is « dont ».");
      if (w === "où" && subjectNext && !TIME_NOUNS.has(prev.lw)) {
        const clause = toks.slice(i + 1, i + 5).flatMap((x) => [...finiteLemmas(x.lw), ...participleLemmas(x.lw)]);
        if (clause.length && !clause.some((l) => PLACE_OBJECT_VERBS.has(l))) add(t.start, t.end, keepCase(t.word, "que"), "relative", "For a place, the relative pronoun is « où » (the verb is not built with a direct object).");
      }
    }

    // partitive: ne … pas / plus / jamais + de, kept as du / de la / des.
    if (["pas", "plus", "jamais"].includes(w) && toks.slice(0, i).some((x) => x.lw === "ne" || x.lw === "n")) {
      const neAt = toks.slice(0, i).findLastIndex((x) => x.lw === "ne" || x.lw === "n");
      let d = i + 1;
      let governing = toks.slice(neAt + 1, i).flatMap((x) => finiteLemmas(x.lw));
      // « je ne veux pas manger de viande », « je n'ai pas acheté de pain »
      if (toks[d] && joined(i) && (infinitiveLemmas(toks[d].lw).length || participleLemmas(toks[d].lw).length)) {
        governing = [...infinitiveLemmas(toks[d].lw), ...participleLemmas(toks[d].lw)];
        d++;
      }
      const de = toks[d];
      const noun = toks[d + 1];
      if (de && noun && joined(d - 1) && joined(d) && (de.lw === "de" ? !elided(d) : de.lw === "d" && elided(d)) && !isName(noun) && isNoun(noun.lw) && !isAdjOnly(noun.lw)) {
        const f = nounFeatures(noun.lw);
        const verb = governing.find((l) => NEG_DE.has(l));
        const blocked = governing.some((l) => ["être", "devenir", "rester", "sembler"].includes(l));
        if ((f.number === "p" || f.gender) && verb && !blocked) {
          const vowel = VOWEL_START.test(noun.lw);
          const art = f.number === "p" ? "des " : vowel ? "de l'" : f.gender === "f" ? "de la " : "du ";
          add(de.start, noun.start, keepCase(de.word, art), "partitive", `After a negation (ne… ${w}), « du / de la / des » becomes « de » (« d' » before a vowel).`, false);
        }
      }
    }

    // missing_article: an object noun right after its verb, without its article.
    if (["le", "la", "les", "un", "une", "des", "du", "l"].includes(w) && prev && next && joined(i - 1) && joined(i) && (w === "l") === elided(i)) {
      const verbsOf = (k: number) => [
        ...finiteLemmas(toks[k].lw),
        ...infinitiveLemmas(toks[k].lw),
        ...(toks[k - 1] && isAuxFinite(toks[k - 1].lw) ? participleLemmas(toks[k].lw) : []),
      ];
      const verbs = verbsOf(i - 1);
      const verbHere = verbs.length > 0 && (!isNoun(prev.lw) || (toks[i - 2] && SUBJECTS.has(toks[i - 2].lw)));
      // « du / des » are also « de » + « le / les » (« je rentre du travail »): only after a direct object verb
      // are they the article.
      const partitiveOk = (vs: string[]) => vs.some((l) => NEG_DE.has(l) && l !== "avoir");
      const nounNext =
        isNoun(next.lw) &&
        !isName(next) &&
        !hyphenated(i + 1) &&
        infinitiveLemmas(next.lw).length === 0 &&
        !analyses(next.lw).some((a) => a.pos === "ADV") &&
        !NO_ARTICLE_NOUNS.has(next.lw);
      if (verbHere && nounNext && !verbs.some((l) => ARTICLE_OPTIONAL.has(l)) && !["de", "d"].includes(prev.lw) && (!["du", "des"].includes(w) || partitiveOk(verbs))) {
        // Keep « de la » / « de l' » together: « je bois de la bière » → « je bois bière ».
        add(t.start, next.start, "", "missing_article", `Here the noun needs its article: « ${t.word}${elided(i) ? "'" : " "}${next.word} ».`, false, ["du", "des"].includes(w) ? "articles_partitifs" : "a1_genre_articles");
      }
      if ((w === "la" || w === "l") && prev.lw === "de" && toks[i - 2] && joined(i - 2)) {
        const v = verbsOf(i - 2);
        if (partitiveOk(v) && !v.some((l) => ARTICLE_OPTIONAL.has(l)) && nounNext) {
          add(prev.start, next.start, "", "missing_article", `Here the noun needs its article: « de ${t.word}${elided(i) ? "'" : " "}${next.word} ».`, false, "articles_partitifs");
        }
      }
    }

    // comparative: meilleur → plus bon, mieux → plus bien.
    if (/^meilleure?s?$/.test(w) && !(prev && /^(de|d)$/.test(prev.lw))) {
      const bon = { meilleur: "bon", meilleure: "bonne", meilleurs: "bons", meilleures: "bonnes" }[w]!;
      add(t.start, t.end, keepCase(t.word, `plus ${bon}`), "comparative", "« bon » has an irregular comparative: « meilleur », not « plus bon ».");
    }
    if (w === "mieux" && !(prev && ["tant", "au", "son", "mon", "ton", "leur", "notre", "votre", "en"].includes(prev.lw)) && !(prev && prev.lw === "de" && next?.lw === "en")) {
      add(t.start, t.end, keepCase(t.word, "plus bien"), "comparative", "« bien » has an irregular comparative: « mieux », not « plus bien ».");
    }

    // word_order: petit / joli / beau / bon / mauvais after the noun; a colour or nationality before it.
    if (prev && next && DETERMINERS.has(prev.lw) && !elided(i - 1) && joined(i - 1) && joined(i) && !hyphenated(i + 1)) {
      // A swap that would put a vowel after « le / la / ce / ma… » needs another determiner (« l' », « cet », « mon »):
      // two errors in one, so it is not made.
      const needsOtherDet = (first: string) => ["le", "la", "ce", "ma", "ta", "sa"].includes(prev.lw) && VOWEL_START.test(first);
      const adj = ADJ_LEMMA(w);
      if (adj && BEFORE_NOUN.has(adj) && w !== "bel" && isNoun(next.lw) && !isAdjOnly(next.lw) && !isName(next) && !elided(i) && !needsOtherDet(next.lw)) {
        add(t.start, next.end, `${next.word} ${t.word}`, "word_order", `« ${adj} » is one of the short adjectives that go before the noun: « ${t.word} ${next.word} ».`, false);
      }
      const after = toks[i + 1];
      const adj2 = after ? ADJ_LEMMA(after.lw) : undefined;
      if (after && adj2 && AFTER_NOUN.has(adj2) && isNoun(w) && !isAdjOnly(w) && !isName(t) && !isName(after) && !hyphenated(i + 1) && !(toks[i + 2] && hyphenated(i + 2)) && !needsOtherDet(after.lw)) {
        add(t.start, after.end, `${after.word} ${t.word}`, "word_order", `Colour and nationality adjectives go after the noun: « ${t.word} ${after.word} ».`, false);
      }
    }

    // construction: the verb's preposition.
    // A verb here: a word with only verb readings, or one right after its subject, a clitic or an auxiliary
    // (« plus » is also a form of « plaire », « aide » also a noun).
    const verbLike = analyses(w).every((a) => isVerbPos(a.pos)) || (prev !== undefined && joined(i - 1) && (SUBJECTS.has(prev.lw) || CLITIC_OBJECTS.has(prev.lw) || isAuxFinite(prev.lw)));
    const lemmas = verbLike ? [...finiteLemmas(w), ...infinitiveLemmas(w), ...participleLemmas(w)] : [];
    if (lemmas.length && next && joined(i)) {
      const nextInf = infinitiveLemmas(next.lw).length > 0 && !elided(i);
      const bare = lemmas.find((l) => BARE_INF.has(l));
      if (bare && nextInf && !isNoun(w)) {
        const explanation = `« ${bare} » is followed directly by the infinitive, with no « de »: « ${t.word} ${next.word} ».`;
        // « d' » glues to the infinitive, so it replaces the space.
        if (VOWEL_START.test(next.lw)) add(t.end, next.start, " d'", "construction", explanation, false);
        else add(t.end, t.end, " de", "construction", explanation, false);
      }
      const after = toks[i + 2];
      const prepInf = after && joined(i + 1) && infinitiveLemmas(after.lw).length > 0;
      const deVerb = lemmas.find((l) => DE_INF.has(l));
      if (deVerb && prepInf && ((next.lw === "de" && !elided(i + 1)) || (next.lw === "d" && elided(i + 1)))) {
        add(next.start, after.start, "à ", "construction", `« ${deVerb} » is followed by « de » before an infinitive: « ${deVerb} de… ».`, false);
      }
      const aVerb = lemmas.find((l) => A_INF.has(l));
      if (aVerb && prepInf && next.lw === "à") add(next.start, next.end, "de", "construction", `« ${aVerb} » is followed by « à » before an infinitive: « ${aVerb} à… ».`);
      const objVerb = lemmas.find((l) => A_OBJECT.has(l));
      if (objVerb && ["à", "au", "aux"].includes(next.lw) && after && joined(i + 1) && (DETERMINERS.has(after.lw) || isName(after))) {
        if (next.lw === "à") add(next.start, after.start, "", "construction", `« ${objVerb} » is built with « à »: ${objVerb} à quelqu'un.`, false);
        else add(next.start, next.end, next.lw === "au" ? "le" : "les", "construction", `« ${objVerb} » is built with « à » (« ${next.lw} » = à + ${next.lw === "au" ? "le" : "les"}).`);
      }
      const pourVerb = lemmas.find((l) => NO_POUR.has(l));
      // Not before a length of time (« attendez un instant » / « pour un instant »).
      if (pourVerb && DETERMINERS.has(next.lw) && after && isNoun(after.lw) && after.lw !== "tout" && !TIME_NOUNS.has(after.lw) && !["minute", "seconde", "minutes", "secondes", "jours", "mois", "ans", "années", "heures"].includes(after.lw) && !isNoun(w)) {
        add(t.end, t.end, " pour", "construction", `« ${pourVerb} » takes a direct object, with no « pour »: « ${pourVerb} quelque chose ».`, false);
      }
      if (lemmas.includes("entrer") && next.lw === "dans" && after && joined(i + 1) && DETERMINERS.has(after.lw)) {
        add(next.start, after.start, "", "construction", "« entrer » is built with « dans » before a place: « entrer dans… ».", false);
      }
    }
  });
  return out;
}
