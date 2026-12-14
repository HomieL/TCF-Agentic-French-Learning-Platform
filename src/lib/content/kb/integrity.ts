import { KB_KINDS, KB_LAYERS, LINK_ENDS, REVIEW_STATUSES, type KnowledgeBase } from "./index";

/**
 * Integrity rules of the knowledge base. Every problem is a readable sentence; an empty list means the base can
 * be stored. Run by the unit tests, by `npm run kb -- check`, and by the seed before it writes anything.
 */
export function checkKnowledgeBase(kb: KnowledgeBase, opts: { knowledgePointKeys?: ReadonlySet<string> } = {}): string[] {
  const problems: string[] = [];
  const sources = new Map(kb.sources.map((s) => [s.key, s]));
  const items = new Map<string, KnowledgeBase["items"][number]>();

  if (sources.size !== kb.sources.length) problems.push("Two sources share a key.");
  for (const s of kb.sources) {
    if (!s.licence.trim()) problems.push(`Source ${s.key} has no licence.`);
    if (!s.origin.trim()) problems.push(`Source ${s.key} has no origin.`);
    if (!KB_LAYERS.includes(s.layer)) problems.push(`Source ${s.key} has an unknown layer ${s.layer}.`);
  }

  for (const it of kb.items) {
    if (items.has(it.id)) problems.push(`Two items share the id ${it.id}.`);
    items.set(it.id, it);
    if (!KB_KINDS.includes(it.kind)) problems.push(`${it.id}: unknown kind ${it.kind}.`);
    if (!it.id.startsWith(`${it.kind}:`)) problems.push(`${it.id}: the id does not start with its kind.`);
    if (!it.label.trim()) problems.push(`${it.id}: empty label.`);
    if (!REVIEW_STATUSES.includes(it.reviewStatus)) problems.push(`${it.id}: unknown review status ${it.reviewStatus}.`);
    const src = sources.get(it.sourceKey);
    if (!src) {
      problems.push(`${it.id}: unknown source ${it.sourceKey}.`);
      continue;
    }
    for (const x of it.extraSources) if (!sources.has(x)) problems.push(`${it.id}: unknown extra source ${x}.`);
    // The layers stay apart: a record takes its source's layer, and only curated content may be reviewed curated content.
    if (it.layer !== src.layer) problems.push(`${it.id}: layer ${it.layer} differs from its source's (${src.layer}).`);
    if (src.layer === "synthetic" && it.reviewStatus !== "unreviewed") problems.push(`${it.id}: synthetic content must stay unreviewed until a person promotes it.`);
    if (it.version !== src.version) problems.push(`${it.id}: version ${it.version} differs from its source's (${src.version}).`);
    // No teacher has reviewed anything yet (#34): the status must not appear before that happens.
    if (it.reviewStatus === "teacher_reviewed") problems.push(`${it.id}: marked teacher_reviewed, but no teacher review has been recorded.`);
    if (it.sourceKey === "tatoeba" && !(it.data.author && it.data.tatoebaId)) problems.push(`${it.id}: a Tatoeba sentence needs its id and author for attribution.`);
    if (it.kind === "example" && typeof it.data.fr !== "string") problems.push(`${it.id}: an example needs its French text.`);
  }

  const seen = new Set<string>();
  for (const l of kb.links) {
    const key = `${l.fromId} ${l.rel} ${l.toId}`;
    if (seen.has(key)) problems.push(`Duplicate link ${key}.`);
    seen.add(key);
    const ends = LINK_ENDS[l.rel];
    if (!ends) {
      problems.push(`Unknown link type in ${key}.`);
      continue;
    }
    const from = items.get(l.fromId);
    const to = items.get(l.toId);
    if (!from) problems.push(`Link ${key}: ${l.fromId} does not exist.`);
    if (!to) problems.push(`Link ${key}: ${l.toId} does not exist.`);
    if (from && !ends[0].split("|").includes(from.kind)) problems.push(`Link ${key}: ${l.rel} cannot start at a ${from.kind}.`);
    if (to && !ends[1].split("|").includes(to.kind)) problems.push(`Link ${key}: ${l.rel} cannot end at a ${to.kind}.`);
  }

  // Coverage: every lesson teaches its concept, every concept is a knowledge point, every example says something.
  const outgoing = new Set(kb.links.map((l) => `${l.fromId}|${l.rel}`));
  const out = (id: string, rel: string) => outgoing.has(`${id}|${rel}`);
  const linkedTo = new Set(kb.links.map((l) => l.toId));
  const linkedFrom = new Set(kb.links.map((l) => l.fromId));
  for (const it of kb.items) {
    if (it.kind === "lesson" && !out(it.id, "teaches")) problems.push(`${it.id} teaches no concept.`);
    if (it.kind === "exercise" && !out(it.id, "practises")) problems.push(`${it.id} practises no concept.`);
    if (it.kind === "example" && !linkedFrom.has(it.id)) problems.push(`${it.id} is linked to nothing.`);
    if (it.kind === "concept" && !linkedTo.has(it.id)) problems.push(`${it.id}: nothing teaches, illustrates or practises it.`);
    if (it.kind === "concept" && opts.knowledgePointKeys && !opts.knowledgePointKeys.has(it.key)) problems.push(`${it.id} is not a knowledge point.`);
  }
  if (opts.knowledgePointKeys) {
    for (const k of opts.knowledgePointKeys) if (!items.has(`concept:${k}`)) problems.push(`Knowledge point ${k} has no concept record.`);
  }
  return problems;
}
