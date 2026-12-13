/**
 * Synthetic grading data with labels known by construction (docs/grading.md, "Synthetic data").
 *
 * Each closed item's answer key is correct French. Changing one word in a controlled way (a verb to another tense,
 * a preposition to a confusable one, an accent dropped...) gives a wrong answer whose error, correction and class are
 * known without anyone labelling it. Items with several accepted answers also give correct answers the key leaves
 * out ("paraphrases"), the cases a grader must not mark wrong. No model and no learner text is involved.
 *
 * Limits, kept honest: a change can occasionally produce another acceptable sentence (a tense that also fits the
 * prompt), so these labels are "rule_generated", never "teacher_reviewed"; and each case has one error.
 */
import type { ExerciseContent } from "@/lib/domain/exercise";
import { matchAcceptedAnswer } from "@/lib/domain/validation";
import { locate } from "@/lib/eval/feedback-set";
import type { RawEvaluation } from "@/lib/llm/schemas";
import { analyses, formsOfLemma, verbForm } from "./morphology";

export const SYNTH_VERSION = "synth-v1";

export const SYNTH_CLASSES = [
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
  "paraphrase",
] as const;
export type SynthClass = (typeof SYNTH_CLASSES)[number];

export type ClosedContent = Extract<ExerciseContent, { acceptedAnswers: string[] }>;

export interface SynthItem {
  id: string;
  concept: string;
  cefrLevel: "A1" | "A2" | "B1" | "B2";
  content: ClosedContent;
}

export interface SynthError {
  /** Verbatim fragment of the response; occurs exactly once (widened with neighbouring words when needed). */
  span: string;
  correction: string;
  category: "grammar" | "spelling";
  cls: SynthClass;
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
  content: ClosedContent;
  response: string;
  isCorrect: boolean;
  errors: SynthError[];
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

// --- words ----------------------------------------------------------------------------------------

interface Token {
  word: string;
  start: number;
  end: number;
}

function tokens(text: string): Token[] {
  return [...text.matchAll(/[\p{L}\p{M}]+/gu)].map((m) => ({ word: m[0], start: m.index!, end: m.index! + m[0].length }));
}

const lower = (w: string) => w.toLowerCase();
const keepCase = (like: string, w: string) => (like[0] !== like[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w);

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
const PRONOUNS = [["le", "la", "les", "lui", "leur"], ["y", "en"], ["qui", "que", "dont", "où"]];
const ARTICLES = [["le", "la", "les"], ["un", "une", "des"], ["du", "des", "de"]];
const HOMOPHONES: Record<string, string> = { et: "est", est: "et", son: "sont", sont: "son", on: "ont", ont: "on", ou: "où", où: "ou", ces: "ses", ses: "ces", ce: "se", se: "ce", a: "à", à: "a", peu: "peut", peut: "peu" };
const ACCENTS: Record<string, string> = { é: "e", è: "e", ê: "e", à: "a", â: "a", ù: "u", û: "u", î: "i", ï: "i", ô: "o", ç: "c" };

const HINTS: Record<SynthClass, string> = {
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
  paraphrase: "",
};

interface Change {
  /** Range of the source text that is replaced, and what replaces it. */
  start: number;
  end: number;
  replacement: string;
  cls: SynthClass;
  category: SynthError["category"];
  explanation: string;
}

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
    .sort((a, b) => Number(b.aux) - Number(a.aux));

const VOWEL_START = /^[aeiouyàâäéèêëîïôöùûüœæh]/i;
const ELIDES: Record<string, string> = { je: "j'", me: "m'", te: "t'", se: "s'", le: "l'", la: "l'", ne: "n'", de: "d'", que: "qu'", ce: "c'" };
const UNELIDES: Record<string, string> = { "j'": "je", "m'": "me", "t'": "te", "s'": "se", "n'": "ne", "d'": "de", "qu'": "que", "c'": "ce" };

/**
 * Keep elision consistent after a change, the way a learner would write it: "j'" + "suis" becomes "je suis",
 * "le" + "appelle" becomes "l'appelle", "je" + "ai" becomes "j'ai". Null when it can't be done (an "l'" whose
 * article is unknown).
 */
function withElision(text: string, start: number, end: number, replacement: string): { start: number; end: number; replacement: string } | null {
  const before = text.slice(0, start);
  const clitic = /(?:^|[^\p{L}])((?:qu|[jmtsnlcd])['’])$/iu.exec(before);
  if (clitic && !VOWEL_START.test(replacement)) {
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

/** True when `form` can also be read as `lemma` in `feat`: then the change wouldn't be an error. */
const alsoReads = (form: string, lemma: string, feat: string) => analyses(lower(form)).some((a) => a.lemma === lemma && a.verb.includes(feat));

/** Every single-word change that is wrong by construction, for one sentence. */
export function candidateChanges(text: string): Change[] {
  const out: Change[] = [];
  const toks = tokens(text);
  toks.forEach((t, i) => {
    const w = lower(t.word);
    const next = toks[i + 1] ? lower(toks[i + 1].word) : "";
    const prevWord = toks[i - 1] && /^\s*['’]?\s*$/.test(text.slice(toks[i - 1].end, t.start)) ? lower(toks[i - 1].word) : undefined;
    const add = (replacement: string, cls: SynthClass, category: SynthError["category"], explanation: string) => {
      if (!replacement || lower(replacement) === w) return;
      const fixed = withElision(text, t.start, t.end, keepCase(t.word, replacement));
      if (fixed) out.push({ ...fixed, cls, category, explanation });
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
    const afterPronoun = prevWord !== undefined && (SUBJECT_PERSON[prevWord] !== undefined || CLITICS.has(prevWord));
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

    if (AUX_SWAP[w] && analyses(next).some((a) => a.verb.some((f) => f.startsWith("par:pas")))) {
      add(AUX_SWAP[w], "auxiliary", "grammar", `This verb takes “${analyses(w).find((a) => a.pos === "AUX")?.lemma ?? w}” in compound tenses: “${t.word}”.`);
    }

    // Agreement only on a pure adjective, or on a participle after an auxiliary ("il fait" is not a participle).
    const pureAdj = readings.length > 0 && readings.every((a) => a.pos === "ADJ");
    const adjOrPart = pureAdj || (afterAux && participle) ? readings.find((a) => a.pos === "ADJ" || a.verb.some((f) => f.startsWith("par:pas"))) : undefined;
    if (adjOrPart) {
      const isPart = adjOrPart.pos !== "ADJ";
      const own = isPart ? adjOrPart.verb.find((f) => f.startsWith("par:pas")) : `${adjOrPart.gender}${adjOrPart.number}`;
      const variants = formsOfLemma(adjOrPart.lemma).filter((f) =>
        isPart ? f.verb.some((x) => x.startsWith("par:pas") && x !== own) : f.pos === "ADJ" && `${f.gender}${f.number}` !== own,
      );
      const v = variants.find((f) => lower(f.form) !== w && !analyses(lower(f.form)).some((a) => a.lemma === adjOrPart.lemma && (isPart ? a.verb.includes(own!) : `${a.gender}${a.number}` === own)));
      if (v) add(v.form, "agreement", "grammar", `“${t.word}” agrees in gender and number with the word it describes.`);
    }

    for (const g of PREPOSITIONS) if (g.includes(w)) add(g.find((x) => x !== w)!, "preposition", "grammar", `The preposition here is “${t.word}”.`);
    const nounNext = analyses(next).some((a) => a.pos === "NOM" || a.pos === "ADJ");
    for (const g of nounNext ? ARTICLES : PRONOUNS) {
      if (g.includes(w)) add(g.find((x) => x !== w)!, nounNext ? "article" : "pronoun", "grammar", nounNext ? `The article here is “${t.word}”.` : `The pronoun here is “${t.word}”.`);
    }
    if (HOMOPHONES[w]) add(HOMOPHONES[w], "homophone", "spelling", `“${HOMOPHONES[w]}” and “${t.word}” sound the same; here it is “${t.word}”.`);
    const accented = [...t.word].findIndex((ch) => ACCENTS[ch]);
    if (accented >= 0 && !HOMOPHONES[w]) {
      const chars = [...t.word];
      chars[accented] = ACCENTS[chars[accented]];
      add(chars.join(""), "accent", "spelling", `Accent: “${t.word}”.`);
    }
  });
  return out;
}

/**
 * Apply one change and widen the span with neighbouring words until it occurs once in the new text, so the
 * label points at one place. Null when no unique span exists or the fix already appears in the text.
 */
export function applyChange(text: string, c: Change): { response: string; span: string; correction: string } | null {
  const response = text.slice(0, c.start) + c.replacement + text.slice(c.end);
  const delta = c.replacement.length - (c.end - c.start);
  const toks = tokens(response);
  const changedEnd = c.start + c.replacement.length;
  let lo = toks.findIndex((t) => t.end > c.start);
  let hi = toks.findLastIndex((t) => t.start < changedEnd);
  if (lo < 0 || hi < lo) return null;
  for (let step = 0; step < 6; step++) {
    const a = Math.min(toks[lo].start, c.start);
    const b = Math.max(toks[hi].end, changedEnd);
    const span = response.slice(a, b);
    const correction = text.slice(a, b - delta);
    if (count(response, span) === 1 && count(response, correction) === 0) return { response, span, correction };
    if (step % 2 === 0 && hi + 1 < toks.length) hi++;
    else if (lo > 0) lo--;
    else if (hi + 1 < toks.length) hi++;
    else return null;
  }
  return null;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Every synthetic case for one item: at most one per class, chosen deterministically. */
export function synthesizeItem(item: SynthItem): SynthCase[] {
  const r = rng(`${SYNTH_VERSION}:${item.id}`);
  const split = splitOf(item.id);
  const keys = item.content.acceptedAnswers;
  const source = keys[0];
  const base = { itemId: item.id, split, concept: item.concept, cefrLevel: item.cefrLevel };
  const out: SynthCase[] = [];

  const byClass = new Map<SynthClass, Change[]>();
  for (const c of candidateChanges(source)) byClass.set(c.cls, [...(byClass.get(c.cls) ?? []), c]);
  for (const [cls, changes] of byClass) {
    for (const c of shuffle(changes, r)) {
      const applied = applyChange(source, c);
      if (!applied || matchAcceptedAnswer(item.content, applied.response) === "exact") continue;
      out.push({
        ...base,
        id: `syn-${slug(item.id)}-${cls}`,
        cls,
        content: item.content,
        response: applied.response,
        isCorrect: false,
        errors: [{ span: applied.span, correction: applied.correction, category: c.category, cls, explanation: c.explanation, hint: HINTS[cls] }],
      });
      break;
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

/** The evaluation a perfect grader would return: the training target for a small model. */
export function targetEvaluation(c: SynthCase): RawEvaluation {
  return {
    is_correct: c.isCorrect,
    score: c.isCorrect ? 1 : 0.5,
    confidence: 0.9,
    task_completed: true,
    feedback_summary: c.isCorrect ? "Correct: this is another right way to say it." : `Almost: one ${c.errors[0].cls} mistake to fix.`,
    errors: c.errors.map((e) => ({
      category: e.category,
      concept: c.concept,
      original: e.span,
      correction: e.correction,
      explanation: e.explanation,
      hint: e.hint,
      existing_error_id: null,
    })),
    improved_version: null,
  };
}

