import { describe, expect, it } from "vitest";

import { CURRICULUM_BANK, PATH } from "@/lib/content/curriculum";
import { buildKnowledgeBase, exampleId, KB_RELS, type KnowledgeBase } from "@/lib/content/kb";
import { ERROR_TYPES, OFFLINE_TYPES } from "@/lib/content/kb/error-types";
import { checkKnowledgeBase } from "@/lib/content/kb/integrity";
import { ALL_KNOWLEDGE_POINT_KEYS } from "@/lib/content/knowledge";
import { CORE_WORDS, LESSON_WORDS } from "@/lib/content/vocab";
import { ERROR_CLASSES } from "@/lib/grading/synthetic";

const kb = buildKnowledgeBase();
const byId = new Map(kb.items.map((i) => [i.id, i]));
const linksFrom = (id: string, rel: string) => kb.links.filter((l) => l.fromId === id && l.rel === rel).map((l) => l.toId);
/** A copy of the base with one thing changed, to show that the checks catch it. */
const broken = (f: (k: KnowledgeBase) => void): string[] => {
  const copy = structuredClone({ ...kb }) as KnowledgeBase;
  f(copy);
  return checkKnowledgeBase(copy, { knowledgePointKeys: ALL_KNOWLEDGE_POINT_KEYS });
};

describe("knowledge base build", () => {
  it("passes every integrity check", () => {
    expect(checkKnowledgeBase(kb, { knowledgePointKeys: ALL_KNOWLEDGE_POINT_KEYS })).toEqual([]);
  });

  it("has one concept per knowledge point and one record per lesson, word and bank item", () => {
    expect(kb.items.filter((i) => i.kind === "concept").map((i) => i.key).sort()).toEqual([...ALL_KNOWLEDGE_POINT_KEYS].sort());
    expect(kb.items.filter((i) => i.kind === "lesson")).toHaveLength(PATH.length);
    expect(kb.items.filter((i) => i.kind === "word")).toHaveLength(CORE_WORDS.length + LESSON_WORDS.length);
    for (const b of CURRICULUM_BANK) expect(byId.has(`exercise:${b.id}`), b.id).toBe(true);
  });

  it("links every lesson to its concept, examples and words", () => {
    for (const l of PATH) {
      expect(linksFrom(`lesson:${l.key}`, "teaches")).toEqual([`concept:${l.key}`]);
      for (const e of l.examples) {
        expect(linksFrom(exampleId(e.fr), "illustrates"), e.fr).toContain(`concept:${l.key}`);
        expect(linksFrom(exampleId(e.fr), "appears_in")).toContain(`lesson:${l.key}`);
      }
      expect(linksFrom(`lesson:${l.key}`, "introduces")).toHaveLength(l.vocabulary.length);
    }
  });

  it("links a lesson word to the core word with the same head word", () => {
    const coreLemmas = new Set(CORE_WORDS.map((w) => w.lemma));
    for (const w of LESSON_WORDS) {
      const same = linksFrom(`word:${w.key}`, "same_word_as");
      expect(same.length, w.key).toBe(coreLemmas.has(w.lemma) ? 1 : 0);
      if (same.length) expect(byId.get(same[0])!.data.lemma).toBe(w.lemma);
    }
  });

  it("ties every listening item to the sentence it plays", () => {
    const listening = CURRICULUM_BANK.filter((b) => /-l\d+$/.test(b.id));
    expect(listening.length).toBeGreaterThan(0);
    for (const b of listening) {
      const [ex] = linksFrom(`exercise:${b.id}`, "derived_from");
      expect(ex, b.id).toBeDefined();
      expect(byId.get(ex)!.label).toBe((b.content as { audioText: string }).audioText);
    }
  });

  it("knows every error class of the offline analyzer and the synthetic generator", () => {
    const keys = new Set(ERROR_TYPES.map((t) => t.key));
    for (const c of ERROR_CLASSES) expect(keys.has(c), c).toBe(true);
    for (const c of OFFLINE_TYPES) expect(keys.has(c as never), c).toBe(true);
    expect(linksFrom("error_type:auxiliary", "belongs_to")).toEqual(["concept:pc_auxiliary"]);
    expect(linksFrom("error_type:mood", "belongs_to")).toEqual(["concept:subjonctif_present"]);
    expect(linksFrom("error_type:tense", "occurs_in")).toContain("concept:imparfait_vs_pc");
  });

  it("keeps attribution and review status on Tatoeba sentences", () => {
    const tatoeba = kb.items.filter((i) => i.sourceKey === "tatoeba");
    expect(tatoeba.length).toBeGreaterThan(6000);
    for (const t of tatoeba) {
      expect(t.data.author).toBeTruthy();
      expect(t.reviewStatus).toBe("automated_review");
      expect(linksFrom(t.id, "example_of").length).toBeGreaterThan(0);
    }
  });

  it("marks nothing teacher-reviewed and everything curated", () => {
    expect(kb.items.some((i) => i.reviewStatus === "teacher_reviewed")).toBe(false);
    expect(new Set(kb.items.map((i) => i.layer))).toEqual(new Set(["curated"]));
  });

  it("is deterministic: sorted records, stable content hashes", () => {
    expect(kb.items.map((i) => i.id)).toEqual([...kb.items.map((i) => i.id)].sort((a, b) => a.localeCompare(b)));
    expect(kb.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(kb.links.map((l) => l.rel))).toEqual(new Set(KB_RELS));
  });
});

describe("knowledge base integrity checks", () => {
  it("catches a link to a missing record", () => {
    expect(broken((k) => k.links.push({ fromId: "lesson:pc_auxiliary", rel: "teaches", toId: "concept:nope" }))).toContain(
      "Link lesson:pc_auxiliary teaches concept:nope: concept:nope does not exist.",
    );
  });

  it("catches a link between the wrong kinds", () => {
    const p = broken((k) => k.links.push({ fromId: "concept:pc_auxiliary", rel: "teaches", toId: "concept:pp_agreement" }));
    expect(p.some((x) => x.includes("teaches cannot start at a concept"))).toBe(true);
  });

  it("catches a record whose layer differs from its source's", () => {
    const p = broken((k) => {
      k.sources.push({ ...k.sources[0], key: "gen:exercises", layer: "synthetic" });
      const it = k.items.find((i) => i.kind === "exercise")!;
      it.sourceKey = "gen:exercises";
    });
    expect(p.some((x) => x.includes("layer curated differs from its source's (synthetic)"))).toBe(true);
    expect(p.some((x) => x.includes("synthetic content must stay unreviewed"))).toBe(true);
  });

  it("catches a teacher_reviewed status before any teacher review", () => {
    const p = broken((k) => (k.items[0].reviewStatus = "teacher_reviewed"));
    expect(p.some((x) => x.includes("marked teacher_reviewed"))).toBe(true);
  });

  it("catches a Tatoeba sentence without its author, and an unknown source", () => {
    const p = broken((k) => {
      const t = k.items.find((i) => i.sourceKey === "tatoeba")!;
      delete t.data.author;
      k.items.find((i) => i.kind === "word")!.extraSources = ["nowhere"];
    });
    expect(p.some((x) => x.includes("needs its id and author"))).toBe(true);
    expect(p.some((x) => x.includes("unknown extra source nowhere"))).toBe(true);
  });

  it("catches a knowledge point without a concept record, and a lesson that teaches nothing", () => {
    const p = broken((k) => {
      k.items = k.items.filter((i) => i.id !== "concept:pp_agreement");
      k.links = k.links.filter((l) => l.toId !== "concept:pp_agreement" && !(l.fromId === "lesson:pc_auxiliary" && l.rel === "teaches"));
    });
    expect(p).toContain("Knowledge point pp_agreement has no concept record.");
    expect(p).toContain("lesson:pc_auxiliary teaches no concept.");
  });
});
