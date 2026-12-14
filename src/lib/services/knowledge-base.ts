import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";

import type { Tx } from "@/lib/db/client";
import { kbBuilds, kbItems, kbLinks, kbSources } from "@/lib/db/schema";

/**
 * Deterministic lookup over the knowledge base (Layer 2, see docs/knowledge-base.md): by key, kind, level, tag,
 * head word and typed link. Plain SQL over indexed columns, no embeddings, and every result carries its source,
 * licence and review status. Every list has a fixed order, so the same question always gets the same answer.
 */

export interface KbRecord {
  id: string;
  kind: string;
  key: string;
  level: string | null;
  label: string;
  data: Record<string, unknown>;
  tags: string[];
  reviewStatus: string;
  version: number;
  source: { key: string; title: string; licence: string; layer: string };
}

const RECORD = {
  id: kbItems.id,
  kind: kbItems.kind,
  key: kbItems.key,
  level: kbItems.level,
  label: kbItems.label,
  data: kbItems.data,
  tags: kbItems.tags,
  reviewStatus: kbItems.reviewStatus,
  version: kbItems.version,
  sourceKey: kbSources.key,
  sourceTitle: kbSources.title,
  licence: kbSources.licence,
  layer: kbSources.layer,
};

interface Row {
  id: string;
  kind: string;
  key: string;
  level: string | null;
  label: string;
  data: Record<string, unknown>;
  tags: string[];
  reviewStatus: string;
  version: number;
  sourceKey: string;
  sourceTitle: string;
  licence: string;
  layer: string;
}
const toRecord = (r: Row): KbRecord => ({
  id: r.id,
  kind: r.kind,
  key: r.key,
  level: r.level,
  label: r.label,
  data: r.data,
  tags: r.tags,
  reviewStatus: r.reviewStatus,
  version: r.version,
  source: { key: r.sourceKey, title: r.sourceTitle, licence: r.licence, layer: r.layer },
});

/** Shorter sentences first: they are the easiest to read as an example of a rule. */
const BY_LENGTH = [asc(sql`length(${kbItems.label})`), asc(kbItems.id)];

export async function getItem(db: Tx, id: string): Promise<KbRecord | null> {
  const [row] = await db.select(RECORD).from(kbItems).innerJoin(kbSources, eq(kbSources.key, kbItems.sourceKey)).where(eq(kbItems.id, id));
  return row ? toRecord(row) : null;
}

/** Records linked to `id`: `out` follows links that start at it, `in` those that end at it. */
export async function linked(db: Tx, id: string, rel: string, direction: "out" | "in", opts: { limit?: number; order?: SQL[] } = {}): Promise<KbRecord[]> {
  const [here, there] = direction === "out" ? [kbLinks.fromId, kbLinks.toId] : [kbLinks.toId, kbLinks.fromId];
  const rows = await db
    .select(RECORD)
    .from(kbLinks)
    .innerJoin(kbItems, eq(kbItems.id, there))
    .innerJoin(kbSources, eq(kbSources.key, kbItems.sourceKey))
    .where(and(eq(here, id), eq(kbLinks.rel, rel)))
    .orderBy(...(opts.order ?? [asc(kbItems.id)]))
    .limit(opts.limit ?? 200);
  return rows.map(toRecord);
}

export interface ConceptView {
  concept: KbRecord;
  lessons: KbRecord[];
  examples: KbRecord[];
  words: KbRecord[];
  /** Error types whose rules put errors under this concept: always (belongs_to) or when the item practises it (occurs_in). */
  errorTypes: { type: KbRecord; rel: "belongs_to" | "occurs_in" }[];
  exerciseCount: number;
}

/** Everything the base knows about one knowledge point. */
export async function conceptView(db: Tx, key: string, opts: { examples?: number } = {}): Promise<ConceptView | null> {
  const id = `concept:${key}`;
  const concept = await getItem(db, id);
  if (!concept) return null;
  const [lessons, examples, belongs, occurs, [{ n }]] = await Promise.all([
    linked(db, id, "teaches", "in", { order: [asc(sql`(${kbItems.data}->>'order')::int`)] }),
    linked(db, id, "illustrates", "in", { limit: opts.examples ?? 12, order: BY_LENGTH }),
    linked(db, id, "belongs_to", "in"),
    linked(db, id, "occurs_in", "in"),
    db.select({ n: sql<number>`count(*)::int` }).from(kbLinks).where(and(eq(kbLinks.toId, id), eq(kbLinks.rel, "practises"))),
  ]);
  const words = (await Promise.all(lessons.map((l) => linked(db, l.id, "introduces", "out", { order: [asc(sql`(${kbItems.data}->>'rank')::int`), asc(kbItems.id)] })))).flat();
  return {
    concept,
    lessons,
    examples,
    words,
    errorTypes: [...belongs.map((type) => ({ type, rel: "belongs_to" as const })), ...occurs.map((type) => ({ type, rel: "occurs_in" as const }))],
    exerciseCount: n,
  };
}

/**
 * Example sentences for several knowledge points at once (the error library shows a few under each error):
 * shortest first, without the sentences in `exclude` (e.g. the learner's own context).
 */
export async function examplesForConcepts(db: Tx, keys: string[], opts: { perConcept?: number; exclude?: string[] } = {}): Promise<Record<string, KbRecord[]>> {
  const ids = [...new Set(keys)].map((k) => `concept:${k}`);
  if (!ids.length) return {};
  const exclude = new Set((opts.exclude ?? []).map(normalize));
  const rows = await db
    .select({ ...RECORD, conceptId: kbLinks.toId })
    .from(kbLinks)
    .innerJoin(kbItems, eq(kbItems.id, kbLinks.fromId))
    .innerJoin(kbSources, eq(kbSources.key, kbItems.sourceKey))
    .where(and(inArray(kbLinks.toId, ids), eq(kbLinks.rel, "illustrates")))
    .orderBy(asc(kbLinks.toId), ...BY_LENGTH);
  const out: Record<string, KbRecord[]> = {};
  for (const r of rows) {
    const key = r.conceptId.slice("concept:".length);
    const list = (out[key] ??= []);
    if (list.length < (opts.perConcept ?? 3) && !exclude.has(normalize(r.label))) list.push(toRecord(r));
  }
  return out;
}

const normalize = (s: string) => s.normalize("NFC").trim().toLowerCase();

export interface WordView {
  /** Every record of the head word: the core word(s) and the lesson words. */
  words: KbRecord[];
  /** Lessons that teach it, in path order. */
  lessons: KbRecord[];
  examples: KbRecord[];
}

/** Everything about a head word ("mois", "travail"): which lessons teach it, its levels, its example sentences. */
export async function wordView(db: Tx, lemma: string, opts: { examples?: number } = {}): Promise<WordView> {
  const words = (
    await db
      .select(RECORD)
      .from(kbItems)
      .innerJoin(kbSources, eq(kbSources.key, kbItems.sourceKey))
      .where(and(eq(kbItems.kind, "word"), sql`${kbItems.data}->>'lemma' = ${normalize(lemma)}`))
      .orderBy(asc(kbItems.level), asc(kbItems.id))
  ).map(toRecord);
  const lessonById = new Map<string, KbRecord>();
  const examples: KbRecord[] = [];
  for (const w of words) {
    for (const l of await linked(db, w.id, "introduces", "in")) lessonById.set(l.id, l);
    examples.push(...(await linked(db, w.id, "example_of", "in", { order: BY_LENGTH })));
  }
  const lessons = [...lessonById.values()].sort((a, b) => Number(a.data.order) - Number(b.data.order));
  return { words, lessons, examples: examples.slice(0, opts.examples ?? 10) };
}

/** Records by kind, optionally filtered by level and tag (e.g. every A2 word tagged topic:canada). */
export async function findItems(db: Tx, q: { kind: string; level?: string; tag?: string; limit?: number; offset?: number }): Promise<KbRecord[]> {
  const where = [eq(kbItems.kind, q.kind)];
  if (q.level) where.push(eq(kbItems.level, q.level));
  if (q.tag) where.push(sql`${kbItems.tags} @> ${JSON.stringify([q.tag])}::jsonb`);
  const rows = await db
    .select(RECORD)
    .from(kbItems)
    .innerJoin(kbSources, eq(kbSources.key, kbItems.sourceKey))
    .where(and(...where))
    .orderBy(asc(kbItems.id))
    .limit(Math.min(q.limit ?? 50, 500))
    .offset(q.offset ?? 0);
  return rows.map(toRecord);
}

/** The build currently stored, with its counts; null before the first seed. */
export async function kbBuildInfo(db: Tx) {
  const [b] = await db.select().from(kbBuilds).orderBy(desc(kbBuilds.builtAt)).limit(1);
  return b ?? null;
}

/** Sources with how many records each one supplies, as their main source or as an extra one (FLELex levels). */
export async function kbSourceSummary(db: Tx) {
  const extraKey = sql<string>`jsonb_array_elements_text(${kbItems.extraSources})`;
  const [main, extra, sources] = await Promise.all([
    db.select({ key: kbItems.sourceKey, n: sql<number>`count(*)::int` }).from(kbItems).groupBy(kbItems.sourceKey),
    db.select({ key: extraKey, n: sql<number>`count(*)::int` }).from(kbItems).groupBy(extraKey),
    db.select().from(kbSources).orderBy(asc(kbSources.key)),
  ]);
  const mainBy = new Map(main.map((c) => [c.key, c.n]));
  const extraBy = new Map(extra.map((c) => [c.key, c.n]));
  return sources.map((s) => ({ ...s, items: mainBy.get(s.key) ?? 0, extraItems: extraBy.get(s.key) ?? 0 }));
}
