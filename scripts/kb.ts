/**
 * Look things up in the knowledge base, or check it.
 *
 *   npm run kb -- check                         build from the content files and run the integrity checks (no database)
 *   npm run kb -- concept <key>                 a knowledge point: lessons, examples, words, error types
 *   npm run kb -- word <head word>              which lessons teach it, its levels, its example sentences
 *   npm run kb -- find <kind> [level] [tag]     records by kind, level and tag (e.g. find word A2 topic:canada)
 *   npm run kb -- sources                       sources, licences and record counts
 *
 * Lookups read DATABASE_URL when set, else the local PGlite database (seeded on open).
 */
import { buildKnowledgeBase } from "@/lib/content/kb";
import { checkKnowledgeBase } from "@/lib/content/kb/integrity";
import { ALL_KNOWLEDGE_POINT_KEYS } from "@/lib/content/knowledge";
import { getDb } from "@/lib/db/client";
import { conceptView, findItems, kbBuildInfo, kbSourceSummary, wordView, type KbRecord } from "@/lib/services/knowledge-base";

const line = (r: KbRecord) => `  ${r.id}${r.level ? ` [${r.level}]` : ""}  ${r.label}  (${r.source.key}, ${r.reviewStatus})`;

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "check") {
    const kb = buildKnowledgeBase();
    const problems = checkKnowledgeBase(kb, { knowledgePointKeys: ALL_KNOWLEDGE_POINT_KEYS });
    const count = (xs: string[]) => Object.entries(xs.reduce<Record<string, number>>((a, x) => ((a[x] = (a[x] ?? 0) + 1), a), {})).map(([k, n]) => `${k} ${n}`).join(", ");
    console.log(`Build ${kb.hash.slice(0, 12)}: ${kb.items.length} records (${count(kb.items.map((i) => i.kind))}), ${kb.links.length} links (${count(kb.links.map((l) => l.rel))}).`);
    console.log(`Review status: ${count(kb.items.map((i) => i.reviewStatus))}.`);
    if (problems.length) {
      problems.slice(0, 50).forEach((p) => console.log(`  ✗ ${p}`));
      throw new Error(`${problems.length} integrity problem(s).`);
    }
    console.log("All integrity checks pass.");
    return;
  }

  const db = await getDb();
  if (cmd === "concept" && args[0]) {
    const v = await conceptView(db, args[0]);
    if (!v) throw new Error(`No concept ${args[0]}.`);
    console.log(`${v.concept.label} [${v.concept.level}]  ${String(v.concept.data.ruleSummary)}`);
    console.log(`Lessons:\n${v.lessons.map(line).join("\n") || "  none"}`);
    console.log(`Examples:\n${v.examples.map(line).join("\n") || "  none"}`);
    console.log(`Words taught with it: ${v.words.map((w) => w.label).join(", ") || "none"}`);
    console.log(`Error types: ${v.errorTypes.map((e) => `${e.type.key} (${e.rel === "belongs_to" ? "always" : "when practised here"})`).join(", ") || "none"}`);
    console.log(`Exercises practising it: ${v.exerciseCount}`);
  } else if (cmd === "word" && args[0]) {
    const v = await wordView(db, args.join(" "));
    if (!v.words.length) throw new Error(`No word with head word « ${args.join(" ")} ».`);
    console.log(`Records:\n${v.words.map(line).join("\n")}`);
    console.log(`Taught in:\n${v.lessons.map(line).join("\n") || "  no lesson (core list only)"}`);
    console.log(`Examples:\n${v.examples.map((e) => `${line(e)}${e.data.author ? ` by ${String(e.data.author)}` : ""}`).join("\n") || "  none"}`);
  } else if (cmd === "find" && args[0]) {
    const [kind, ...rest] = args;
    const level = rest.find((a) => /^[ABC][12]$/.test(a));
    const tag = rest.find((a) => a !== level);
    const rows = await findItems(db, { kind, level, tag, limit: 100 });
    console.log(rows.map(line).join("\n") || "Nothing found.");
  } else if (cmd === "sources") {
    const build = await kbBuildInfo(db);
    console.log(build ? `Stored build ${build.hash.slice(0, 12)} (${build.builtAt.toISOString()}).` : "No build stored yet.");
    for (const s of await kbSourceSummary(db)) console.log(`  ${s.key.padEnd(22)} ${String(s.items).padStart(6)}${s.extraItems ? ` (+${s.extraItems} as extra source)` : ""}  ${s.layer}  ${s.licence}  ← ${s.origin}`);
  } else {
    console.log("Usage: npm run kb -- check | concept <key> | word <head word> | find <kind> [level] [tag] | sources");
    process.exitCode = 1;
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
