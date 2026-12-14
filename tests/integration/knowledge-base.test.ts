import { count, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import { buildKnowledgeBase } from "@/lib/content/kb";
import { createDb, type Db } from "@/lib/db/client";
import { kbBuilds, kbItems, kbLinks, kbSources } from "@/lib/db/schema";
import { seedKnowledgeBase } from "@/lib/db/seed";
import { conceptView, examplesForConcepts, findItems, getItem, kbSourceSummary, wordView } from "@/lib/services/knowledge-base";

let db: Db;
const kb = buildKnowledgeBase();

beforeAll(async () => {
  db = await createDb(undefined, { knowledgeBase: true });
}, 60_000);

const item = (over: Partial<typeof kbItems.$inferInsert> = {}): typeof kbItems.$inferInsert => ({
  id: "exercise:test-1",
  kind: "exercise",
  key: "test-1",
  level: "A1",
  label: "test",
  data: {},
  tags: [],
  sourceKey: "tcf:exercise-bank",
  extraSources: [],
  layer: "curated",
  reviewStatus: "author",
  version: 1,
  contentHash: "x",
  ...over,
});

/** The Postgres error behind a Drizzle query error, which wraps it. */
async function pgError(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as { cause?: { message?: string }; message: string };
    return `${err.message} ${err.cause?.message ?? ""}`;
  }
  return "no error";
}

describe("knowledge base in Postgres", () => {
  it("stores every record and link of the build", async () => {
    const [[items], [links], [sources], builds] = await Promise.all([
      db.select({ n: count() }).from(kbItems),
      db.select({ n: count() }).from(kbLinks),
      db.select({ n: count() }).from(kbSources),
      db.select().from(kbBuilds),
    ]);
    expect(items.n).toBe(kb.items.length);
    expect(links.n).toBe(kb.links.length);
    expect(sources.n).toBe(kb.sources.length);
    expect(builds.map((b) => b.hash)).toEqual([kb.hash]);
    expect(builds[0].counts.items).toBe(kb.items.length);
  });

  it("skips the seed when the stored build has the same hash, and rewrites it when forced", async () => {
    expect((await seedKnowledgeBase(db)).skipped).toBe(true);
    const forced = await seedKnowledgeBase(db, { force: true });
    expect(forced.skipped).toBe(false);
    const [{ n }] = await db.select({ n: count() }).from(kbItems);
    expect(n).toBe(kb.items.length);
  });

  it("refuses a curated record from a synthetic source", async () => {
    await db.insert(kbSources).values({ key: "test:generated", title: "t", origin: "t", licence: "t", layer: "synthetic", version: 1, description: "t" });
    expect(await pgError(db.insert(kbItems).values(item({ sourceKey: "test:generated", layer: "curated", reviewStatus: "unreviewed" })))).toMatch(/kb_items_source_layer_fk/);
    expect(await pgError(db.insert(kbItems).values(item({ sourceKey: "test:generated", layer: "synthetic", reviewStatus: "author" })))).toMatch(/kb_items_synthetic_unreviewed_check/);
    // Allowed: synthetic, from a synthetic source, unreviewed.
    await db.insert(kbItems).values(item({ sourceKey: "test:generated", layer: "synthetic", reviewStatus: "unreviewed" }));
    await db.delete(kbItems).where(eq(kbItems.id, "exercise:test-1"));
    await db.delete(kbSources).where(eq(kbSources.key, "test:generated"));
  });

  it("refuses unknown review statuses and links to missing records", async () => {
    expect(await pgError(db.insert(kbItems).values(item({ reviewStatus: "approved" })))).toMatch(/kb_items_review_status_check/);
    expect(await pgError(db.insert(kbLinks).values({ fromId: "lesson:pc_auxiliary", rel: "teaches", toId: "concept:nope" }))).toMatch(/kb_links_to_id_kb_items_id_fk/);
  });
});

describe("knowledge base lookup", () => {
  it("returns a concept with its lesson, examples, words and error types", async () => {
    const v = (await conceptView(db, "pc_auxiliary"))!;
    expect(v.concept.label).toBe("Passé composé : avoir ou être");
    expect(v.concept.source.key).toBe("tcf:knowledge-points");
    expect(v.lessons.map((l) => l.key)).toEqual(["pc_auxiliary"]);
    expect(v.examples.length).toBeGreaterThan(3);
    // Shortest first, then by id: the same answer every time.
    const lengths = v.examples.map((e) => e.label.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(v.words.map((w) => w.label)).toContain("naître");
    expect(v.errorTypes).toContainEqual(expect.objectContaining({ rel: "belongs_to", type: expect.objectContaining({ key: "auxiliary" }) }));
    expect(v.exerciseCount).toBeGreaterThan(0);
    expect(await conceptView(db, "nope")).toBeNull();
  });

  it("finds which lessons teach a word, with attributed example sentences", async () => {
    const v = await wordView(db, "mois");
    expect(v.lessons.map((l) => l.key)).toEqual(["a1_heure_dates", "a2_marqueurs_temps"]);
    expect(v.words.map((w) => w.source.key)).toEqual(["vocab:core", "vocab:lesson", "vocab:lesson"]);
    expect(v.examples.length).toBeGreaterThan(0);
    for (const e of v.examples) {
      expect(e.source).toMatchObject({ key: "tatoeba", licence: "CC BY 2.0 FR" });
      expect(e.data.author).toBeTruthy();
    }
    expect((await wordView(db, "pas-un-mot")).words).toEqual([]);
  });

  it("gives a few examples per concept, leaving out given sentences", async () => {
    const all = await examplesForConcepts(db, ["pc_auxiliary", "pronoms_relatifs", "nope"], { perConcept: 2 });
    expect(Object.keys(all).sort()).toEqual(["pc_auxiliary", "pronoms_relatifs"]);
    expect(all.pc_auxiliary).toHaveLength(2);
    const without = await examplesForConcepts(db, ["pc_auxiliary"], { perConcept: 2, exclude: [all.pc_auxiliary[0].label.toUpperCase()] });
    expect(without.pc_auxiliary.map((e) => e.label)).not.toContain(all.pc_auxiliary[0].label);
    expect(await examplesForConcepts(db, [])).toEqual({});
  });

  it("filters by kind, level and tag", async () => {
    const canada = await findItems(db, { kind: "word", level: "A2", tag: "topic:canada", limit: 500 });
    expect(canada.length).toBeGreaterThan(0);
    for (const w of canada) {
      expect(w.level).toBe("A2");
      expect(w.tags).toContain("topic:canada");
    }
    const offline = await findItems(db, { kind: "error_type", tag: "grader:offline" });
    expect(offline.map((t) => t.key)).toContain("homophone");
    expect(await getItem(db, "error_type:homophone")).toMatchObject({ reviewStatus: "author", source: { key: "tcf:grading" } });
  });

  it("counts records per source, including extra sources", async () => {
    const s = await kbSourceSummary(db);
    const by = new Map(s.map((x) => [x.key, x]));
    expect(by.get("flelex")).toMatchObject({ items: 0, extraItems: kb.items.filter((i) => i.extraSources.includes("flelex")).length });
    expect(by.get("tatoeba")!.items).toBe(kb.items.filter((i) => i.sourceKey === "tatoeba").length);
  });
});
