import { desc, sql } from "drizzle-orm";
import type { Db } from "./client";

import { ALL_KNOWLEDGE_POINTS } from "@/lib/content/knowledge";
import { OFFICIAL_RULE_LIST } from "@/lib/content/official-rules";
import { kbBuilds, kbItems, kbLinks, kbSources, knowledgePoints, officialRules } from "./schema";

/**
 * Idempotent upsert of reference content: official rules, knowledge points and, unless turned off, the knowledge
 * base (in-memory test databases leave it out: tests that need it seed it themselves).
 */
export async function seedReferenceData(db: Db, opts: { knowledgeBase?: boolean } = {}): Promise<void> {
  await seedOfficialRules(db);
  await seedKnowledgePoints(db);
  if (opts.knowledgeBase ?? true) await seedKnowledgeBase(db);
}

async function seedKnowledgePoints(db: Db): Promise<void> {
  await db
    .insert(knowledgePoints)
    .values(
      ALL_KNOWLEDGE_POINTS.map((k) => ({
        key: k.key,
        title: k.title,
        category: k.category,
        skill: k.skill,
        cefrLevel: k.cefrLevel,
        ruleSummary: k.ruleSummary,
        examples: k.examples,
        sourceType: "curated",
        provenance: k.provenance,
        version: 1,
      })),
    )
    .onConflictDoUpdate({
      target: knowledgePoints.key,
      set: {
        title: sql`excluded.title`,
        category: sql`excluded.category`,
        skill: sql`excluded.skill`,
        cefrLevel: sql`excluded.cefr_level`,
        ruleSummary: sql`excluded.rule_summary`,
        examples: sql`excluded.examples`,
        provenance: sql`excluded.provenance`,
      },
    });
}

/** Idempotent upsert of Layer 1 official rules: the code file is the reviewed source of truth. */
export async function seedOfficialRules(db: Db): Promise<void> {
  await db
    .insert(officialRules)
    .values(OFFICIAL_RULE_LIST.map((r) => ({ ...r, value: r.value as unknown })))
    .onConflictDoUpdate({
      target: officialRules.key,
      set: {
        summary: sql`excluded.summary`,
        value: sql`excluded.value`,
        publisher: sql`excluded.publisher`,
        sourceUrl: sql`excluded.source_url`,
        sourceDate: sql`excluded.source_date`,
        lastVerifiedAt: sql`excluded.last_verified_at`,
        version: sql`excluded.version`,
      },
    });
}

export interface KbSeedResult {
  hash: string;
  skipped: boolean;
  counts: Record<string, number>;
}

/**
 * Store the knowledge base built from the content files (src/lib/content/kb). Refuses a base that fails its
 * integrity checks; does nothing when the last stored build has the same hash; otherwise replaces every record
 * and link in one transaction, so readers see the old base or the new one, never a mix.
 */
export async function seedKnowledgeBase(db: Db, opts: { force?: boolean } = {}): Promise<KbSeedResult> {
  // Loaded here, not at the top: the build reads the vocabulary files, which most requests never need.
  const [{ buildKnowledgeBase, KB_SCHEMA_VERSION }, { checkKnowledgeBase }, { ALL_KNOWLEDGE_POINT_KEYS }] = await Promise.all([
    import("@/lib/content/kb"),
    import("@/lib/content/kb/integrity"),
    import("@/lib/content/knowledge"),
  ]);
  const kb = buildKnowledgeBase();
  const problems = checkKnowledgeBase(kb, { knowledgePointKeys: ALL_KNOWLEDGE_POINT_KEYS });
  if (problems.length) throw new Error(`The knowledge base fails ${problems.length} integrity check(s): ${problems.slice(0, 5).join(" ")}`);

  const counts: Record<string, number> = { sources: kb.sources.length, items: kb.items.length, links: kb.links.length };
  for (const it of kb.items) counts[`kind:${it.kind}`] = (counts[`kind:${it.kind}`] ?? 0) + 1;
  for (const l of kb.links) counts[`rel:${l.rel}`] = (counts[`rel:${l.rel}`] ?? 0) + 1;

  const [latest] = await db.select({ hash: kbBuilds.hash }).from(kbBuilds).orderBy(desc(kbBuilds.builtAt)).limit(1);
  if (!opts.force && latest?.hash === kb.hash) return { hash: kb.hash, skipped: true, counts };

  await db.transaction(async (tx) => {
    await tx.delete(kbLinks);
    await tx.delete(kbItems);
    await tx.delete(kbSources);
    await tx.insert(kbSources).values(kb.sources);
    for (let i = 0; i < kb.items.length; i += 500) await tx.insert(kbItems).values(kb.items.slice(i, i + 500));
    for (let i = 0; i < kb.links.length; i += 2000) await tx.insert(kbLinks).values(kb.links.slice(i, i + 2000));
    await tx
      .insert(kbBuilds)
      .values({ hash: kb.hash, schemaVersion: KB_SCHEMA_VERSION, counts, builtAt: new Date() })
      .onConflictDoUpdate({ target: kbBuilds.hash, set: { builtAt: new Date(), counts } });
  });
  return { hash: kb.hash, skipped: false, counts };
}
