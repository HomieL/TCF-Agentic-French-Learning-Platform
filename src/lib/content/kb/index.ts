import { createHash } from "node:crypto";

import { CURRICULUM_BANK, CURRICULUM_PROVENANCE, CURRICULUM_VERSION, PATH } from "@/lib/content/curriculum";
import { DRILL_BANK, READING_BANK, WRITING_BANK, type BankExercise } from "@/lib/content/exercise-bank";
import { ALL_KNOWLEDGE_POINTS } from "@/lib/content/knowledge";
import { KNOWLEDGE_POINT_PROVENANCE } from "@/lib/content/knowledge-points";
import { CORE_WORDS, LESSON_WORDS, VOCAB_PROVENANCE } from "@/lib/content/vocab";
import { CLASS_CONCEPT, CLASS_ITEM_CONCEPTS, ERROR_CLASSES, type ErrorClass } from "@/lib/grading/synthetic";
import reviewedExamples from "../../../../scripts/vocab/review/reviewed-examples.json";
import { ERROR_TYPES, OFFLINE_TYPES } from "./error-types";

/**
 * The language knowledge base (Layer 2): every curated item the app teaches or grades with, as one set of
 * records with provenance, plus the links between them. The content files stay the reviewed source of truth;
 * this module derives the records from them, deterministically, and `seedKnowledgeBase` stores them in
 * Postgres (kb_sources, kb_items, kb_links) for structured lookup. See docs/knowledge-base.md.
 */

/** Bump when the shape of the records changes (not when content changes: the build hash covers that). */
export const KB_SCHEMA_VERSION = 1;

export const KB_LAYERS = ["curated", "synthetic"] as const;
export type KbLayer = (typeof KB_LAYERS)[number];

/**
 * author: written for this project, not reviewed by anyone else · automated_review: checked by the review passes
 * in scripts/vocab/review (not a teacher) · unreviewed · teacher_reviewed: reserved for #34; nothing has it yet.
 */
export const REVIEW_STATUSES = ["author", "automated_review", "unreviewed", "teacher_reviewed"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const KB_KINDS = ["concept", "lesson", "word", "example", "exercise", "error_type"] as const;
export type KbKind = (typeof KB_KINDS)[number];

/** Link types, read "from <rel> to". Each one allows only certain kinds at each end (LINK_ENDS). */
export const LINK_ENDS = {
  /** lesson → concept: the lesson teaches this knowledge point. */
  teaches: ["lesson", "concept"],
  /** lesson → word: the word is in the lesson's vocabulary. */
  introduces: ["lesson", "word"],
  /** word (lesson) → word (core): the same head word in the core list. */
  same_word_as: ["word", "word"],
  /** example → concept: the sentence shows the rule. */
  illustrates: ["example", "concept"],
  /** example / exercise → lesson: it is part of the lesson. */
  appears_in: ["example|exercise", "lesson"],
  /** example → word: a usage example of the word. */
  example_of: ["example", "word"],
  /** exercise → concept: the item practises this knowledge point. */
  practises: ["exercise", "concept"],
  /** exercise → example: a listening item made from the sentence. */
  derived_from: ["exercise", "example"],
  /** error_type → concept: errors of this type always belong to the concept. */
  belongs_to: ["error_type", "concept"],
  /** error_type → concept: errors of this type can belong to the concept (when the item practises it). */
  occurs_in: ["error_type", "concept"],
} as const satisfies Record<string, readonly [string, string]>;
export type KbRel = keyof typeof LINK_ENDS;
export const KB_RELS = Object.keys(LINK_ENDS) as KbRel[];

export interface KbSource {
  key: string;
  title: string;
  /** Where it comes from: a URL for third-party data, the repo path for the project's own content. */
  origin: string;
  licence: string;
  layer: KbLayer;
  version: number;
  description: string;
}

export interface KbItem {
  id: string;
  kind: KbKind;
  /** The key the app uses elsewhere (knowledge-point key, lesson key, word key, bank id, error class). */
  key: string;
  level: string | null;
  /** Short readable label: a title, a word, a sentence. */
  label: string;
  data: Record<string, unknown>;
  tags: string[];
  sourceKey: string;
  /** Other sources a record also draws on (e.g. a core word's level comes from FLELex). */
  extraSources: string[];
  layer: KbLayer;
  reviewStatus: ReviewStatus;
  version: number;
  /** sha256 of the record's content (label, level, data, tags), to see what changed between builds. */
  contentHash: string;
}

export interface KbLink {
  fromId: string;
  rel: KbRel;
  toId: string;
}

export interface KnowledgeBase {
  sources: KbSource[];
  items: KbItem[];
  links: KbLink[];
  /** sha256 of the whole build: the seed skips work when the stored build has the same hash. */
  hash: string;
}

const PROJECT = "Original content written for this project";

export const KB_SOURCES: KbSource[] = [
  {
    key: "tcf:curriculum",
    title: "Learning path (63 lessons, A1–B2)",
    origin: "src/lib/content/curriculum/",
    licence: PROJECT,
    layer: "curated",
    version: CURRICULUM_VERSION,
    description: CURRICULUM_PROVENANCE,
  },
  {
    key: "tcf:knowledge-points",
    title: "Knowledge-point rule summaries",
    origin: "src/lib/content/knowledge-points.ts",
    licence: PROJECT,
    layer: "curated",
    version: 1,
    description: KNOWLEDGE_POINT_PROVENANCE,
  },
  {
    key: "tcf:exercise-bank",
    title: "Seed exercise bank",
    origin: "src/lib/content/exercise-bank.ts",
    licence: PROJECT,
    layer: "curated",
    version: 1,
    description: "Original drill, reading and writing items written for this project (curated layer).",
  },
  {
    key: "tcf:grading",
    title: "Error types of the grading code",
    origin: "src/lib/grading/",
    licence: PROJECT,
    layer: "curated",
    version: 1,
    description: "Error classes of the offline analyzer and the synthetic error generator, with the knowledge points their rules assign.",
  },
  {
    key: "vocab:lesson",
    title: "Lesson vocabulary",
    origin: "src/lib/content/curriculum/",
    licence: PROJECT,
    layer: "curated",
    version: CURRICULUM_VERSION,
    description: VOCAB_PROVENANCE.lesson,
  },
  {
    key: "vocab:core",
    title: "Core words: forms, glosses and recordings",
    origin: "src/lib/content/vocab/words.json (scripts/vocab/build_vocab.py)",
    licence: "CC BY-SA 4.0 (Lexique 3.83, WikDict/Wiktionary, Lingua Libre)",
    layer: "curated",
    version: 1,
    description: VOCAB_PROVENANCE.core,
  },
  {
    key: "flelex",
    title: "FLELex CEFR levels",
    origin: "https://cental.uclouvain.be/cefrlex/flelex/",
    licence: "CC BY-NC-SA 4.0",
    layer: "curated",
    version: 1,
    description: "The level and rank of each core word (src/lib/content/vocab/levels.json), corrected by the review passes.",
  },
  {
    key: "tatoeba",
    title: "Tatoeba example sentences",
    origin: "https://tatoeba.org/",
    licence: "CC BY 2.0 FR",
    layer: "curated",
    version: 1,
    description: "Native speakers' sentences with English translations, kept only after the review passes (scripts/vocab/review/reviewed-examples.json).",
  },
];

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** JSON with sorted keys, so the same content always hashes the same. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

/** Example ids come from the sentence, so a sentence used by two lessons is one record with two links. */
export const exampleId = (fr: string) => `example:${sha(fr.normalize("NFC").trim()).slice(0, 16)}`;

let cached: KnowledgeBase | null = null;

export function buildKnowledgeBase(): KnowledgeBase {
  if (cached) return cached;
  const items = new Map<string, KbItem>();
  const links: KbLink[] = [];
  const sourceOf = new Map(KB_SOURCES.map((s) => [s.key, s]));

  const add = (it: Omit<KbItem, "contentHash" | "layer" | "version" | "extraSources" | "tags"> & Partial<Pick<KbItem, "extraSources" | "tags">>) => {
    if (items.has(it.id)) return items.get(it.id)!;
    const src = sourceOf.get(it.sourceKey);
    if (!src) throw new Error(`Unknown source ${it.sourceKey} for ${it.id}`);
    const tags = [...new Set(it.tags ?? [])].filter(Boolean).sort();
    const item: KbItem = {
      ...it,
      tags,
      extraSources: it.extraSources ?? [],
      layer: src.layer,
      version: src.version,
      contentHash: sha(canonical({ label: it.label, level: it.level, data: it.data, tags })),
    };
    items.set(item.id, item);
    return item;
  };
  const link = (fromId: string, rel: KbRel, toId: string) => links.push({ fromId, rel, toId });

  // Concepts: every knowledge point, as seeded into knowledge_points (mastery and errors point there).
  const lessonKeys = new Set(PATH.map((l) => l.key));
  for (const k of ALL_KNOWLEDGE_POINTS) {
    const id = `concept:${k.key}`;
    add({
      id,
      kind: "concept",
      key: k.key,
      level: k.cefrLevel,
      label: k.title,
      data: { ruleSummary: k.ruleSummary, category: k.category, skill: k.skill },
      tags: [k.category, k.skill],
      sourceKey: k.provenance === CURRICULUM_PROVENANCE ? "tcf:curriculum" : "tcf:knowledge-points",
      reviewStatus: "author",
    });
    // The rule summary's own examples, unless a lesson teaches the concept (its examples come below).
    if (!lessonKeys.has(k.key)) {
      for (const fr of k.examples) {
        const ex = add({ id: exampleId(fr), kind: "example", key: exampleId(fr).slice(8), level: k.cefrLevel, label: fr, data: { fr, en: null }, sourceKey: "tcf:knowledge-points", reviewStatus: "author" });
        link(ex.id, "illustrates", id);
      }
    }
  }

  // Lessons, their examples and their vocabulary.
  for (const l of PATH) {
    const id = `lesson:${l.key}`;
    add({
      id,
      kind: "lesson",
      key: l.key,
      level: l.level,
      label: l.title,
      data: { titleEn: l.titleEn, goal: l.goal, unitKey: l.unitKey, unitTitle: l.unitTitle, order: l.order, ruleCount: l.explanation.length },
      tags: [l.category, `unit:${l.unitKey}`],
      sourceKey: "tcf:curriculum",
      reviewStatus: "author",
    });
    link(id, "teaches", `concept:${l.key}`);
    for (const e of l.examples) {
      const ex = add({ id: exampleId(e.fr), kind: "example", key: exampleId(e.fr).slice(8), level: l.level, label: e.fr, data: { fr: e.fr, en: e.en }, sourceKey: "tcf:curriculum", reviewStatus: "author" });
      link(ex.id, "illustrates", `concept:${l.key}`);
      link(ex.id, "appears_in", id);
    }
  }

  // Words. Core words carry their reviewed Tatoeba examples; lesson words point at the core word with the same head word.
  const reviewed = reviewedExamples as unknown as Record<string, number[]>;
  for (const w of CORE_WORDS) {
    const id = `word:${w.key}`;
    add({
      id,
      kind: "word",
      key: w.key,
      level: w.level,
      label: w.display,
      data: { lemma: w.lemma, pos: w.pos, gender: w.gender, gloss: w.gloss, rank: w.rank, audio: w.audio ? { file: w.audio.page, speaker: w.audio.speaker } : null },
      tags: [w.pos ?? "", w.topic ? `topic:${w.topic}` : "", w.audio ? "audio" : ""],
      sourceKey: "vocab:core",
      extraSources: ["flelex"],
      reviewStatus: "automated_review",
    });
    const ok = new Set(reviewed[w.lemma] ?? []);
    for (const e of w.examples) {
      if (!e.source) continue;
      const ex = add({
        id: `example:tatoeba:${e.source.id}`,
        kind: "example",
        key: `tatoeba:${e.source.id}`,
        level: null,
        label: e.fr,
        data: { fr: e.fr, en: e.en, tatoebaId: e.source.id, author: e.source.author },
        sourceKey: "tatoeba",
        reviewStatus: ok.has(e.source.id) ? "automated_review" : "unreviewed",
      });
      link(ex.id, "example_of", id);
    }
  }
  const coreByLemma = new Map(CORE_WORDS.map((w) => [w.lemma, w.key]));
  for (const w of LESSON_WORDS) {
    const id = `word:${w.key}`;
    add({
      id,
      kind: "word",
      key: w.key,
      level: w.level,
      label: w.display,
      data: { lemma: w.lemma, gloss: w.gloss, note: w.note },
      tags: ["lesson"],
      sourceKey: "vocab:lesson",
      reviewStatus: "author",
    });
    link(`lesson:${w.lessonKey}`, "introduces", id);
    const core = coreByLemma.get(w.lemma);
    if (core) link(id, "same_word_as", `word:${core}`);
  }

  // Exercises: the seed bank and every lesson's practice and listening items.
  const exampleByText = new Map([...items.values()].filter((i) => i.kind === "example").map((i) => [i.label, i.id]));
  const bank = (b: BankExercise, sourceKey: string) => {
    const id = `exercise:${b.id}`;
    add({
      id,
      kind: "exercise",
      key: b.id,
      level: b.cefrLevel,
      label: exerciseLabel(b),
      data: { type: b.content.type, difficulty: b.difficulty, content: b.content },
      tags: [b.content.type],
      sourceKey,
      reviewStatus: "author",
    });
    link(id, "practises", `concept:${b.concept}`);
    return id;
  };
  for (const b of [...DRILL_BANK, ...READING_BANK, ...WRITING_BANK]) bank(b, "tcf:exercise-bank");
  for (const b of CURRICULUM_BANK) {
    const id = bank(b, "tcf:curriculum");
    link(id, "appears_in", `lesson:${b.concept}`);
    // Listening items replay one of the lesson's sentences.
    if (/-l\d+$/.test(b.id)) {
      const text = "audioText" in b.content ? b.content.audioText : "";
      const ex = exampleByText.get(text);
      if (ex) link(id, "derived_from", ex);
    }
  }

  // Error types, and the concepts their rules assign.
  const synthetic = new Set<string>(ERROR_CLASSES);
  for (const t of ERROR_TYPES) {
    const id = `error_type:${t.key}`;
    const by = [OFFLINE_TYPES.has(t.key) ? "offline" : "", synthetic.has(t.key) ? "synthetic" : ""].filter(Boolean);
    add({ id, kind: "error_type", key: t.key, level: null, label: t.key.replace(/_/g, " "), data: { category: t.category, description: t.description, detectedBy: by }, tags: [t.category, ...by.map((b) => `grader:${b}`)], sourceKey: "tcf:grading", reviewStatus: "author" });
    const always = new Set([...(t.concepts ?? []), ...(CLASS_CONCEPT[t.key as ErrorClass] ? [CLASS_CONCEPT[t.key as ErrorClass]!] : [])]);
    for (const c of [...always].sort()) link(id, "belongs_to", `concept:${c}`);
    for (const c of [...(CLASS_ITEM_CONCEPTS[t.key as ErrorClass] ?? [])].sort()) if (!always.has(c)) link(id, "occurs_in", `concept:${c}`);
  }

  const itemList = [...items.values()].sort((a, b) => a.id.localeCompare(b.id));
  const seen = new Set<string>();
  const linkList = links
    .filter((l) => {
      const k = `${l.fromId}|${l.rel}|${l.toId}`;
      return seen.has(k) ? false : (seen.add(k), true);
    })
    .sort((a, b) => a.fromId.localeCompare(b.fromId) || a.rel.localeCompare(b.rel) || a.toId.localeCompare(b.toId));
  const hash = sha(canonical({ v: KB_SCHEMA_VERSION, sources: KB_SOURCES, items: itemList.map((i) => [i.id, i.contentHash, i.sourceKey, i.extraSources, i.reviewStatus, i.version]), links: linkList }));
  cached = { sources: KB_SOURCES, items: itemList, links: linkList, hash };
  return cached;
}

function exerciseLabel(b: BankExercise): string {
  const c = b.content as Record<string, unknown>;
  const text = [c.audioText, c.prompt].find((v) => typeof v === "string" && v.trim()) as string | undefined;
  return (text ?? b.id).replace(/\s+/g, " ").slice(0, 160);
}
