/**
 * Quality checks on the synthetic grading data (docs/grading.md, "Synthetic data"):
 *   npx tsx scripts/grading/synth-audit.ts [--sample N] [--class name]
 *
 * Run after `npm run synth`. Checks every training example and eval case:
 * - the target reply parses with the provider's schema and passes the same validator as a model's reply (every
 *   "original" quotes the response; a wrong answer has errors; a correct one none);
 * - no response equals an accepted answer; no duplicate (prompt, response) pair; no training response is an
 *   eval response;
 * - an independent check on closed items: the offline grader (word alignment + Lexique, no shared code with the
 *   generator's rules) grades each response against the key. Where it explains every difference ("confident"),
 *   each of its corrections must touch a labelled span. A disagreement is printed: it is either a label bug or a
 *   limit of the offline grader, and is read by hand.
 * With --sample N, prints N examples per class (fixed order) to read. With --spot, prints the hand-read sample of
 * evals/feedback/synthetic-v2-spot-check.json: per class, the lowest FNV hashes of "spot:" + id (6 per error class,
 * 12 two-error answers and 12 texts), with prompt, key, response and labels.
 */
import { readFileSync } from "node:fs";

import { ALL_KNOWLEDGE_POINT_KEYS } from "../../src/lib/content/knowledge";
import { matchAcceptedAnswer } from "../../src/lib/domain/validation";
import { FeedbackSet, locate } from "../../src/lib/eval/feedback-set";
import { gradeOffline } from "../../src/lib/grading";
import type { ClosedContent } from "../../src/lib/grading/synthetic";
import { EvaluationSchema, validateEvaluation } from "../../src/lib/llm/schemas";

const args = process.argv.slice(2);
const sampleN = args.includes("--sample") ? Number(args[args.indexOf("--sample") + 1]) : 0;
const onlyClass = args.includes("--class") ? args[args.indexOf("--class") + 1] : null;
const spot = args.includes("--spot");

interface Example {
  id: string;
  cls: string;
  split: "train" | "eval";
  content: ClosedContent | { type: "short_writing"; prompt: string; instructions: string };
  response: string;
  isCorrect: boolean;
  errors: { original: string; correction: string; fixes?: string[]; cls?: string }[];
  target?: unknown;
}

const unquote = (s: string) => [...s.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string);
const train: Example[] = readFileSync("data/training/grading-synth.v2.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((line) => {
    const row = JSON.parse(line);
    const user: string = row.messages[1].content;
    const target = JSON.parse(row.messages[2].content);
    const type = /^Exercise type: (\S+)/m.exec(user)![1];
    const prompt = /^Prompt: (.*)$/m.exec(user)![1];
    const keys = /^Reference answers: (.*)$/m.exec(user);
    const response = /<learner_response>\n([\s\S]*?)\n<\/learner_response>/.exec(user)![1];
    return {
      id: row.meta.id,
      cls: row.meta.cls,
      split: "train" as const,
      content: (type === "short_writing" ? { type, prompt, instructions: "" } : { type, prompt, instructions: "", acceptedAnswers: unquote(keys![1]), hint: null }) as Example["content"],
      response,
      isCorrect: target.is_correct,
      errors: target.errors.map((e: { original: string; correction: string }, i: number) => ({ ...e, cls: row.meta.errors[i] })),
      target,
    };
  });
const evalSet = FeedbackSet.parse(JSON.parse(readFileSync("evals/feedback/cases.synthetic.v2.json", "utf8")));
const evals: Example[] = evalSet.cases.map((c) => ({
  id: c.id,
  cls: c.tags[0],
  split: "eval",
  content: (c.exercise.acceptedAnswers ? { ...c.exercise, acceptedAnswers: c.exercise.acceptedAnswers, hint: null } : { type: "short_writing", prompt: c.exercise.prompt, instructions: c.exercise.instructions }) as Example["content"],
  response: c.response,
  isCorrect: c.labels.isCorrect!,
  errors: (c.labels.errors ?? []).map((e) => ({ original: e.span, correction: e.correction, fixes: e.fixes, cls: e.note })),
}));
const all = [...train, ...evals];

const problems: string[] = [];
const p = (e: Example, msg: string) => problems.push(`${e.split} ${e.id}: ${msg}`);

// 1. Targets: schema and validator (the same checks a model reply goes through).
for (const e of train) {
  const parsed = EvaluationSchema.safeParse(e.target);
  if (!parsed.success) {
    p(e, `target fails the schema: ${parsed.error.issues[0]?.message}`);
    continue;
  }
  const v = validateEvaluation(parsed.data, { response: e.response, knownConcepts: ALL_KNOWLEDGE_POINT_KEYS, existingErrorIds: new Set(), closedAnswer: e.content.type !== "short_writing", provider: "synthetic" });
  if (v.errors.length !== parsed.data.errors.length) p(e, `validator dropped ${parsed.data.errors.length - v.errors.length} error(s)`);
}
// 2. Consistency.
const seen = new Map<string, string>();
for (const e of all) {
  if (e.isCorrect !== (e.errors.length === 0)) p(e, "is_correct disagrees with the error list");
  for (const err of e.errors) if (!locate(e.response, err.original)) p(e, `"${err.original}" is not in the response`);
  if (e.content.type !== "short_writing" && !e.isCorrect && matchAcceptedAnswer(e.content, e.response) === "exact") p(e, "a wrong answer matches the key");
  const k = `${e.content.prompt}\u0000${e.response}`;
  if (seen.has(k)) p(e, `same prompt and response as ${seen.get(k)}`);
  seen.set(k, `${e.split} ${e.id}`);
}
const evalResponses = new Set(evals.map((e) => e.response));
for (const e of train) if (evalResponses.has(e.response)) p(e, "the same response is in the eval set");

// 3. Independent check with the offline grader.
let confident = 0;
let agree = 0;
const disagreements: string[] = [];
for (const e of all) {
  if (e.content.type === "short_writing") continue;
  const g = gradeOffline(e.content as ClosedContent, e.response);
  if (!g || !g.confident) continue;
  confident++;
  // Any occurrence of the offline grader's fragment that overlaps a labelled span (a short fragment like « a »
  // can occur several times).
  const occurrences = (f: string) => {
    const hits: [number, number][] = [];
    for (let h = locate(e.response, f); h; h = locate(e.response, f, h[0] + 1)) hits.push(h);
    return hits;
  };
  const touches = (fix: { original: string }) =>
    occurrences(fix.original).some((at) => e.errors.some((l) => occurrences(l.original).some((span) => at[0] < span[1] && span[0] < at[1])));
  const offlineErrors = g.evaluation.errors;
  if (e.isCorrect ? offlineErrors.length === 0 : offlineErrors.length > 0 && offlineErrors.every(touches)) agree++;
  else disagreements.push(`${e.split} ${e.id} [${e.cls}] "${e.response}"\n    labels: ${e.errors.map((l) => `«${l.original}»→«${l.correction}»`).join(", ") || "(correct)"}\n    offline: ${offlineErrors.map((o) => `«${o.original}»→«${o.correction}»`).join(", ") || "(correct)"}`);
}

const tally = (xs: string[]) => Object.entries(xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ");
console.log(`Checked ${train.length} training examples and ${evals.length} eval cases.`);
console.log(`Structural problems: ${problems.length}`);
for (const x of problems.slice(0, 30)) console.log(`  ${x}`);
console.log(`Offline grader confident on ${confident} closed answers; agrees with the labels on ${agree}; disagrees on ${disagreements.length}.`);
for (const d of disagreements.slice(0, 40)) console.log(`  ${d}`);
console.log(`Training error classes: ${tally(train.flatMap((e) => e.errors.map((x) => x.cls ?? "?")))}`);

if (spot) {
  const fnv = (x: string) => [...x].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const byClass = new Map<string, Example[]>();
  for (const e of all) byClass.set(e.cls, [...(byClass.get(e.cls) ?? []), e]);
  let n = 0;
  for (const [cls, list] of byClass) {
    list.sort((a, b) => fnv(`spot:${a.id}`) - fnv(`spot:${b.id}`));
    for (const e of list.slice(0, cls === "multi" || cls === "writing" ? 12 : 6)) {
      const key = "acceptedAnswers" in e.content ? e.content.acceptedAnswers.map((k) => JSON.stringify(k)).join(", ") : "";
      console.log(`${++n}. [${cls}] ${e.split} ${e.id}\n   P: ${e.content.prompt}\n   K: ${key}\n   R: ${e.response}\n   L: ${e.errors.map((l) => `«${l.original}»→«${l.correction}»`).join("; ") || "(correct)"}`);
    }
  }
}

if (sampleN > 0) {
  const byClass = new Map<string, Example[]>();
  for (const e of all) if (!onlyClass || e.cls === onlyClass) byClass.set(e.cls, [...(byClass.get(e.cls) ?? []), e]);
  for (const [cls, list] of byClass) {
    console.log(`\n== ${cls} (${list.length})`);
    for (const e of list.filter((_, i) => i % Math.max(1, Math.floor(list.length / sampleN)) === 0).slice(0, sampleN)) {
      const key = "acceptedAnswers" in e.content ? e.content.acceptedAnswers[0] : e.content.prompt;
      console.log(`- ${e.split} ${e.id}\n  key  ${key}\n  resp ${e.response}\n  ${e.errors.map((l) => `«${l.original}» → «${l.correction}»`).join("; ") || "(correct)"}`);
    }
  }
}
process.exitCode = problems.length ? 1 : 0;
