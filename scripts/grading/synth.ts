/**
 * Build synthetic grading data from the curated closed items and lesson examples (docs/grading.md, "Synthetic data"):
 *   npm run synth
 *
 * Writes
 * - evals/feedback/cases.synthetic.v2.json: the eval split as a feedback set (labels: rule_generated), committed.
 * - data/training/grading-synth.v2.jsonl: the train split as chat examples for fine-tuning a small grader, in the
 *   exact prompt format the OpenAI-compatible provider sends. Not committed: rebuild it with this script.
 *
 * Keeping test data out of training:
 * - Items (and lessons, for short writing) are split, so no eval case shares an item with a training example.
 * - No training example contains a sentence close to a test sentence (word overlap >= NEAR_DUPLICATE): neither the
 *   synthetic eval split nor the hand-written set (evals/feedback/cases.v1.json), whose sentences also resemble
 *   some bank items.
 *
 * Deterministic: the same content gives the same files. No model and no learner text is involved.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { PATH } from "../../src/lib/content/curriculum";
import { ALL_BANK } from "../../src/lib/content/exercise-bank";
import { CORE_WORDS } from "../../src/lib/content/vocab";
import { ALL_KNOWLEDGE_POINTS, ALL_KNOWLEDGE_POINT_KEYS } from "../../src/lib/content/knowledge";
import { FeedbackSet, checkFeedbackSet, type FeedbackCase } from "../../src/lib/eval/feedback-set";
import {
  NEAR_DUPLICATE,
  SYNTH_VERSION,
  overlap,
  synthesizeItem,
  synthesizeWriting,
  targetEvaluation,
  type ClosedContent,
  type SynthCase,
  type SynthItem,
  STRUCTURAL_CLASSES,
  writtenFrench,
} from "../../src/lib/grading/synthetic";
import { buildSmallAnalyzePrompt } from "../../src/lib/llm/openai-compatible";
import { ANALYZE_SMALL_SYSTEM, PROMPT_VERSIONS } from "../../src/lib/llm/prompts";
import type { AnalyzeRequest } from "../../src/lib/llm/provider";

const EVAL_PATH = "evals/feedback/cases.synthetic.v2.json";
const HAND_SET_PATH = "evals/feedback/cases.v1.json";
const TRAIN_DIR = "data/training";
const TRAIN_PATH = join(TRAIN_DIR, "grading-synth.v2.jsonl");

const isClosed = (c: (typeof ALL_BANK)[number]["content"]): c is ClosedContent => "acceptedAnswers" in c && c.type !== "dictation";
const bankItems: SynthItem[] = ALL_BANK.flatMap((b) => (isClosed(b.content) ? [{ id: b.id, concept: b.concept, cefrLevel: b.cefrLevel, content: b.content }] : []));
/**
 * Lesson examples as translation items (English prompt, the French as the key): curated sentences with the
 * structures the bank's short answers rarely have. Split by lesson, with the lesson's short texts.
 */
const exampleItems: SynthItem[] = PATH.flatMap((l) =>
  l.examples.flatMap((e, i) =>
    /[()]/.test(e.fr) || !writtenFrench(e.fr)
      ? []
      : [{ id: `ex-${l.key}-${i + 1}`, splitKey: `lesson:${l.key}`, concept: l.key, cefrLevel: l.level, content: { type: "translation" as const, instructions: "Traduisez en français.", prompt: e.en, acceptedAnswers: [e.fr], hint: null } }],
  ),
);
const items = [...bankItems, ...exampleItems];
/**
 * Tatoeba sentences from the reviewed word examples (CC BY 2.0 FR; native authors; id and author kept for
 * attribution), as translation items for structural errors only: they add verb constructions, relatives and
 * partitives without adding more of the word-form classes the bank already covers well.
 */
const tatoeba = new Map<number, SynthItem & { author: string }>();
for (const w of CORE_WORDS) {
  for (const e of w.examples) {
    if (!e.source || tatoeba.has(e.source.id) || /[()«»"—]/.test(e.fr) || !writtenFrench(e.fr)) continue;
    tatoeba.set(e.source.id, {
      id: `tatoeba-${e.source.id}`,
      concept: "other",
      cefrLevel: w.level,
      author: e.source.author,
      content: { type: "translation", instructions: "Traduisez en français.", prompt: e.en, acceptedAnswers: [e.fr], hint: null },
    });
  }
}
const tatoebaItems = [...tatoeba.values()];
const known = (k: string | null | undefined): k is string => !!k && ALL_KNOWLEDGE_POINT_KEYS.has(k);

// Sentences of the hand-written set: responses and answer keys.
const handSet = FeedbackSet.parse(JSON.parse(readFileSync(HAND_SET_PATH, "utf8")));
const handSentences = handSet.cases.flatMap((c) => [c.response, ...(c.exercise.acceptedAnswers ?? [])]);
const nearHand = (s: string) => handSentences.some((h) => overlap(s, h) >= NEAR_DUPLICATE);

const closedCases = [...items.flatMap((i) => synthesizeItem(i)), ...tatoebaItems.flatMap((i) => synthesizeItem(i, STRUCTURAL_CLASSES))];
const writingCases = PATH.flatMap((l) => synthesizeWriting({ key: l.key, title: l.title, level: l.level, examples: l.examples.map((e) => e.fr) }, (s) => !nearHand(s)));
const all = [...closedCases, ...writingCases];

/** The French sentences a case is built from (what a model would memorise). */
function sourceSentences(c: SynthCase): string[] {
  if (c.content.type === "short_writing") return (c.corrected ?? c.response).split(/(?<=[.!?])\s+/);
  const keys = c.content.acceptedAnswers.map((k) => (c.content.type === "fill_blank" ? c.content.prompt.replace(/___\s*\([^)]*\)/, k).replace("___", k) : k));
  return c.content.type === "sentence_correction" ? [...keys, c.content.prompt] : keys;
}

/**
 * Balance: at most CAP cases of one kind (the class of a single error; "multi" for two errors), the app's own
 * sentences first, then Tatoeba, in a fixed hashed order. Short texts and paraphrases are all kept. Without this,
 * missing articles (common in Tatoeba) and tense/person (common in the bank) would drown the rarer classes.
 */
const TRAIN_CAP = 250;
const EVAL_CAP = 25;
const EVAL_MULTI_CAP = 50;
const rank = (c: SynthCase) => (c.itemId.startsWith("tatoeba-") ? 1 : 0);
const hashed = (s: string) => [...s].reduce((h, ch) => (Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0), 2166136261);
function balance(cases: SynthCase[], cap: (cls: string) => number): SynthCase[] {
  const byKind = new Map<string, SynthCase[]>();
  for (const c of cases) byKind.set(c.cls, [...(byKind.get(c.cls) ?? []), c]);
  const kept = new Set<SynthCase>();
  for (const [cls, list] of byKind) {
    list.sort((a, b) => rank(a) - rank(b) || hashed(a.id) - hashed(b.id));
    for (const c of list.slice(0, cap(cls))) kept.add(c);
  }
  return cases.filter((c) => kept.has(c));
}
const uncapped = (cls: string) => cls === "writing" || cls === "paraphrase";

const evalAll = balance(
  all.filter((c) => c.split === "eval"),
  (cls) => (uncapped(cls) ? Infinity : cls === "multi" ? EVAL_MULTI_CAP : EVAL_CAP),
);
const evalSentences = [...new Set(evalAll.flatMap(sourceSentences))];
const leaks = (c: SynthCase) => sourceSentences(c).some((s) => nearHand(s) || evalSentences.some((e) => overlap(s, e) >= NEAR_DUPLICATE));
const trainAll = all.filter((c) => c.split === "train");
const evalResponses = new Set(evalAll.map((c) => c.response));
const seenPairs = new Set<string>();
// No sentence close to a test sentence, no response that is also an eval response, no repeated (prompt, response).
const clean = trainAll.filter((c) => {
  const pair = `${c.content.prompt}\u0000${c.response}`;
  if (leaks(c) || evalResponses.has(c.response) || seenPairs.has(pair)) return false;
  seenPairs.add(pair);
  return true;
});
const quarantined = trainAll.length - clean.length;
const TRAIN_MULTI_CAP = 400;
const train = balance(clean, (cls) => (uncapped(cls) ? Infinity : cls === "multi" ? TRAIN_MULTI_CAP : TRAIN_CAP));

function toFeedbackCase(c: SynthCase): FeedbackCase {
  const concept = known(c.concept) ? c.concept : null;
  const writing = c.content.type === "short_writing";
  return {
    id: c.id,
    kind: writing ? "short_writing" : "sentence",
    tags: [c.cls, `item:${c.itemId}`, ...(c.cls === "multi" || writing ? c.errors.map((e) => `error:${e.cls}`) : [])],
    exercise: {
      type: c.content.type as FeedbackCase["exercise"]["type"],
      instructions: c.content.instructions,
      prompt: c.content.prompt,
      conceptKey: concept,
      cefrLevel: c.cefrLevel,
      ...(writing ? {} : { acceptedAnswers: (c.content as ClosedContent).acceptedAnswers }),
    },
    response: c.response,
    labels: {
      errors: c.errors.map((e) => ({ span: e.span, correction: e.correction, ...(e.fixes ? { fixes: e.fixes } : {}), category: e.category, concept: known(e.concept) ? e.concept : "other", note: e.cls })),
      correctSpans: [],
      ignoreSpans: [],
      isCorrect: c.isCorrect,
      taskCompleted: true,
      rubricScore: null,
    },
    review: { status: "rule_generated" },
    note:
      c.cls === "paraphrase"
        ? "A correct answer the key leaves out."
        : writing
          ? `Three lesson examples with ${c.errors.length || "no"} error${c.errors.length === 1 ? "" : "s"} put in.`
          : c.cls === "multi"
            ? `Two changes to the key's answer: ${c.errors.map((e) => e.cls).join(", ")}.`
            : `One ${c.cls} change to the key's answer.`,
  };
}

const evalCases = evalAll.map(toFeedbackCase);
const draft: FeedbackSet = {
  name: "tcf-feedback-synthetic",
  version: 2,
  description:
    "Closed items (translation, fill_blank, sentence_correction) whose answers were changed in controlled ways (word forms: tense, mood, person, auxiliary, agreement, preposition, pronoun, article, accent, homophone; structure: verb construction, COD/COI pronoun, relative pronoun, partitive after negation, missing article, irregular comparative, adjective position), one or two changes per answer, plus correct answers the key leaves out; and short texts of three lesson examples with zero to three such errors. The held-out split of lib/grading/synthetic.ts.",
  provenance: `Generated by scripts/grading/synth.ts (${SYNTH_VERSION}) from the curated exercise bank, learning-path items and lesson examples; labels are known by construction and not teacher-reviewed. Word forms from Lexique 3.83 (CC BY-SA 4.0).`,
  cases: evalCases,
};
// Drop any case the label checks reject (e.g. a fix that already occurs elsewhere in the answer).
const problems = checkFeedbackSet(FeedbackSet.parse(draft));
const bad = new Set(problems.map((p) => p.split(":")[0]));
const set = FeedbackSet.parse({ ...draft, cases: evalCases.filter((c) => !bad.has(c.id)) });
if (checkFeedbackSet(set).length) throw new Error(`Synthetic set still has problems:\n${checkFeedbackSet(set).join("\n")}`);
writeFileSync(EVAL_PATH, JSON.stringify(set, null, 2) + "\n");

const kps = ALL_KNOWLEDGE_POINTS.map((k) => ({ key: k.key, title: k.title }));
const ruleOf = (key: string) => {
  const k = ALL_KNOWLEDGE_POINTS.find((x) => x.key === key);
  return k ? { found: true as const, title: k.title, rule: k.ruleSummary, examples: k.examples, provenance: k.provenance } : { found: false as const };
};
mkdirSync(TRAIN_DIR, { recursive: true });
const lines = train.map((c) => {
  const conceptKey = known(c.concept) ? c.concept : null;
  const ex = c.content;
  const req: AnalyzeRequest = {
    exercise:
      ex.type === "short_writing"
        ? { type: ex.type, instructions: ex.instructions, prompt: ex.prompt, conceptKey, cefrLevel: c.cefrLevel, requiredElements: ex.requiredElements, minWords: ex.minWords, maxWords: ex.maxWords }
        : { type: ex.type, instructions: ex.instructions, prompt: ex.prompt, conceptKey, cefrLevel: c.cefrLevel, acceptedAnswers: ex.acceptedAnswers },
    response: c.response,
    nativeLanguages: [],
    knownConcepts: kps,
  };
  const target = targetEvaluation({ ...c, concept: conceptKey ?? "other", errors: c.errors.map((e) => ({ ...e, concept: known(e.concept) ? e.concept : "other" })) });
  return JSON.stringify({
    messages: [
      { role: "system", content: ANALYZE_SMALL_SYSTEM },
      { role: "user", content: buildSmallAnalyzePrompt(req, conceptKey ? ruleOf(conceptKey) : { found: false }, []) },
      { role: "assistant", content: JSON.stringify(target) },
    ],
    meta: { id: c.id, itemId: c.itemId, cls: c.cls, errors: c.errors.map((e) => e.cls), type: c.content.type, prompt: PROMPT_VERSIONS.analyzeSmall, synth: SYNTH_VERSION },
  });
});
writeFileSync(TRAIN_PATH, lines.join("\n") + "\n");

const tally = (xs: string[]) =>
  Object.entries(xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
console.log(`${bankItems.length} bank items, ${exampleItems.length} lesson examples, ${tatoebaItems.length} Tatoeba sentences and ${PATH.length} lessons → ${all.length} cases (${writingCases.length} short writing).`);
console.log(`Eval: ${set.cases.length} cases in ${EVAL_PATH} (${bad.size} dropped by the label checks).`);
console.log(`  cases: ${tally(set.cases.map((c) => c.tags[0]))}`);
console.log(`  errors: ${tally(set.cases.flatMap((c) => (c.labels.errors ?? []).map((e) => e.note ?? "")))}`);
console.log(`Train: ${train.length} examples in ${TRAIN_PATH} (${quarantined} dropped: a sentence close to a test sentence; then at most ${TRAIN_CAP} of a kind, from ${clean.length}).`);
console.log(`  cases: ${tally(train.map((c) => c.cls))}`);
console.log(`  errors: ${tally(train.flatMap((c) => c.errors.map((e) => e.cls)))}`);
