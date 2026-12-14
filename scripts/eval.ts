/**
 * Run the fixed feedback set and write a report (docs/grading.md, "Evaluation").
 *
 *   npm run eval -- --grader offline [--set synthetic|synthetic2]
 *   npm run eval -- --grader routed --provider mock
 *   npm run eval -- --grader model --provider anthropic [--model claude-haiku-5-5] --allow-spend
 *   npm run eval -- --grader routed --provider openai-compatible --model qwen2.5:3b [--base-url http://localhost:11434/v1]
 *     [--extra-body '{"chat_template_kwargs":{"enable_thinking":false}}'] [--served-by "SGLang 0.5.19, bf16, RTX 4090"]
 *
 * Reports go to evals/feedback/reports/<date>-<grader>-<provider/model>.{json,md}; pass --no-write to only
 * print the summary. Calls to a paid provider need --allow-spend. The run uses its own in-memory database,
 * so it never touches learner data.
 */
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createDb } from "../src/lib/db/client";
import { loadFeedbackSet } from "../src/lib/eval/feedback-set";
import { GRADERS, reportMarkdown, runFeedbackEval, type GraderName } from "../src/lib/eval/runner";
import { AnthropicProvider } from "../src/lib/llm/anthropic";
import { DEFAULT_ANTHROPIC_MODEL, estimateCostUsd, parseExtraBody } from "../src/lib/llm/index";
import { MockProvider } from "../src/lib/llm/mock";
import { OpenAICompatibleProvider } from "../src/lib/llm/openai-compatible";
import type { LlmProvider } from "../src/lib/llm/provider";

const REPORT_DIR = "evals/feedback/reports";
const SETS = { v1: "evals/feedback/cases.v1.json", synthetic: "evals/feedback/cases.synthetic.v1.json", synthetic2: "evals/feedback/cases.synthetic.v2.json" } as const;
/** Rough size of one analysis call, only for the estimate printed before a paid run. */
const EST_TOKENS = { input: 3000, output: 600 };

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

async function main() {
  const grader = (arg("grader") ?? "offline") as GraderName;
  if (!GRADERS.includes(grader)) throw new Error(`--grader must be one of ${GRADERS.join(", ")}`);
  const providerName = arg("provider") ?? (grader === "offline" ? "none" : "anthropic");

  // --set v1 (default): the author-labeled set; --set synthetic / synthetic2: the rule-generated held-out sets
  // (synth-v1, frozen; synth-v2, rebuilt by npm run synth).
  const setName = arg("set") ?? "v1";
  if (!(setName in SETS)) throw new Error(`--set must be one of ${Object.keys(SETS).join(", ")}`);
  const setPath = SETS[setName as keyof typeof SETS];
  const set = await loadFeedbackSet(setPath);
  let provider: LlmProvider | null = null;
  let serving: { server: string | null; extraBody: Record<string, unknown> | null } | null = null;
  if (grader !== "offline") {
    if (providerName === "mock") provider = new MockProvider();
    else if (providerName === "anthropic") {
      const model = arg("model") ?? process.env.ANTHROPIC_MODEL ?? DEFAULT_ANTHROPIC_MODEL;
      const maxCalls = set.cases.length;
      const estimate = maxCalls * estimateCostUsd(model, EST_TOKENS.input, EST_TOKENS.output);
      console.log(`Up to ${maxCalls} calls to ${model}, roughly $${estimate.toFixed(2)} (estimate).`);
      if (!flag("allow-spend")) throw new Error("This run calls a paid model: add --allow-spend to proceed.");
      provider = new AnthropicProvider({ model });
    } else if (providerName === "openai-compatible") {
      // A local server (Ollama, llama.cpp, vLLM) costs nothing; a hosted one is paid and needs --allow-spend.
      const baseUrl = arg("base-url") ?? process.env.SMALL_MODEL_BASE_URL ?? "http://localhost:11434/v1";
      const model = arg("model") ?? process.env.SMALL_MODEL_NAME;
      if (!model) throw new Error("--model (or SMALL_MODEL_NAME) is required for --provider openai-compatible");
      const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(baseUrl + "/");
      if (!local && !flag("allow-spend")) throw new Error(`${baseUrl} is not local: add --allow-spend to proceed.`);
      const extraBody = parseExtraBody(arg("extra-body") ?? process.env.SMALL_MODEL_EXTRA_BODY);
      if (extraBody) console.log(`Extra request fields: ${JSON.stringify(extraBody)}`);
      provider = new OpenAICompatibleProvider({ baseUrl, model, apiKey: process.env.SMALL_MODEL_API_KEY, extraBody });
      serving = { server: arg("served-by") ?? null, extraBody: extraBody ?? null };
    } else throw new Error(`Unknown --provider ${providerName} (mock, anthropic, openai-compatible)`);
  }

  let commit: string | null = null;
  try {
    commit = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
    // A report from uncommitted code says so: it cannot be reproduced from the commit alone.
    if (execSync(`git status --porcelain -- src scripts ${setPath}`, { encoding: "utf8" }).trim()) commit += "+dirty";
  } catch {
    // Not a git checkout: the report says so by leaving commit null.
  }

  const db = await createDb();
  const report = await runFeedbackEval({ db, set, grader, provider, commit, serving });
  const md = reportMarkdown(report);
  console.log(md);

  if (!flag("no-write")) {
    mkdirSync(REPORT_DIR, { recursive: true });
    const who = grader === "offline" ? "offline" : `${grader}-${provider!.name === "mock" ? "mock" : provider!.model.replace(/[^\w.-]+/g, "_")}`;
    const base = join(REPORT_DIR, `${report.runAt.slice(0, 10)}-${setName === "v1" ? "" : `${setName}-`}${who}`);
    writeFileSync(`${base}.json`, JSON.stringify(report, null, 2) + "\n");
    writeFileSync(`${base}.md`, md);
    console.log(`Wrote ${base}.json and ${base}.md`);
  }
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
