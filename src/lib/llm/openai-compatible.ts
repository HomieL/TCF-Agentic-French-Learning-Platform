import { z } from "zod";

import { ANALYZE_SMALL_SYSTEM, GENERATE_SYSTEM, PROMPT_VERSIONS, buildAnalyzePrompt, buildGeneratePrompt } from "./prompts";
import {
  LlmInvalidOutputError,
  LlmRefusalError,
  type AnalysisTools,
  type AnalyzeRequest,
  type GenerateRequest,
  type LlmCallResult,
  type LlmProvider,
  type LearnerErrorSummary,
  type LlmUsage,
} from "./provider";
import { EvaluationSchema, GenerationOutputSchema, type GenerationOutput, type RawEvaluation } from "./schemas";
import {
  ASSESS_WRITING_SYSTEM,
  RawWritingAssessmentSchema,
  buildAssessWritingPrompt,
  type RawWritingAssessment,
  type WritingAssessmentRequest,
} from "./writing-assessment";

type RuleLookup = Awaited<ReturnType<AnalysisTools["lookupGrammarRule"]>>;

/**
 * The user message of a one-step analysis: the usual analysis prompt plus what the tools would have returned.
 * Shared with the synthetic training data (scripts/grading/synth.ts), so a fine-tuned model sees exactly this.
 */
export function buildSmallAnalyzePrompt(req: AnalyzeRequest, rule: RuleLookup, pastErrors: LearnerErrorSummary[]): string {
  const concept = req.exercise.conceptKey;
  const context = [
    rule.found ? `Grammar rule for ${concept} (${rule.title}): ${rule.rule}${rule.examples.length ? `\nExamples: ${rule.examples.join(" | ")}` : ""}` : "",
    pastErrors.length
      ? `This learner's past errors on this concept (use an id as existing_error_id only for the same underlying mistake):\n${pastErrors
          .map((e) => `- id ${e.id}: "${e.original}" → "${e.correction}" (${e.failure_count}×)`)
          .join("\n")}`
      : "",
  ].filter(Boolean);
  return [buildAnalyzePrompt(req), ...context].join("\n\n");
}

export interface OpenAICompatibleOptions {
  /** Base URL that serves POST /chat/completions, e.g. http://localhost:11434/v1 (Ollama) or https://api.groq.com/openai/v1. */
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs?: number;
  /** Attempts per call; a reply that doesn't parse is sent back once with the schema errors. */
  maxAttempts?: number;
  /**
   * Output cap per call. A small model under constrained decoding can loop (e.g. whitespace inside the JSON) until
   * the timeout; with a cap it stops as a truncated reply in seconds. Analyses average a few hundred tokens.
   */
  maxOutputTokens?: number;
  /**
   * Extra top-level fields for every request, for server-specific switches the OpenAI API lacks, e.g.
   * { chat_template_kwargs: { enable_thinking: false } } to turn off Qwen3's thinking on SGLang or vLLM.
   */
  extraBody?: Record<string, unknown>;
  fetch?: typeof fetch;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletion {
  model?: string;
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

/** An HTTP error from the endpoint, shaped like the Anthropic SDK's errors so telemetry logs its status. */
export class OpenAICompatibleHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "OpenAICompatibleHttpError";
  }
}

const jsonSchemaOf = (schema: z.ZodType) => z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;

/**
 * Any model behind an OpenAI-style chat completions API: a local Ollama or llama.cpp server, vLLM, or a hosted
 * service such as Groq. Small models are unreliable at multi-turn tool use, so analysis runs in one step: the app
 * calls the read-only tools itself (grammar rule, learner's past errors), puts the results in the prompt, and asks
 * for JSON constrained to the same EvaluationSchema the Claude provider fills through submit_evaluation. The output
 * goes through the same validator, so a small model can't write anything the app wouldn't accept from Claude.
 */
export class OpenAICompatibleProvider implements LlmProvider {
  readonly name = "openai-compatible" as const;
  readonly model: string;
  readonly analyzePromptVersion = PROMPT_VERSIONS.analyzeSmall;
  private readonly opts: Required<Omit<OpenAICompatibleOptions, "apiKey" | "extraBody">> & Pick<OpenAICompatibleOptions, "apiKey" | "extraBody">;

  constructor(opts: OpenAICompatibleOptions) {
    this.model = opts.model;
    this.opts = {
      ...opts,
      baseUrl: opts.baseUrl.replace(/\/+$/, ""),
      timeoutMs: opts.timeoutMs ?? 60_000,
      maxAttempts: opts.maxAttempts ?? 2,
      maxOutputTokens: opts.maxOutputTokens ?? 2048,
      fetch: opts.fetch ?? fetch,
    };
  }

  private async complete(messages: ChatMessage[], schemaName: string, schema: z.ZodType): Promise<{ content: string; model: string; usage: LlmUsage }> {
    const res = await this.opts.fetch(`${this.opts.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(this.opts.apiKey ? { authorization: `Bearer ${this.opts.apiKey}` } : {}) },
      body: JSON.stringify({
        ...this.opts.extraBody,
        model: this.model,
        messages,
        temperature: 0,
        max_tokens: this.opts.maxOutputTokens,
        response_format: { type: "json_schema", json_schema: { name: schemaName, schema: jsonSchemaOf(schema) } },
      }),
      signal: AbortSignal.timeout(this.opts.timeoutMs),
    });
    if (!res.ok) {
      // The body of an error response describes the request, not the prompt; keep it short anyway.
      const detail = (await res.text().catch(() => "")).slice(0, 200);
      throw new OpenAICompatibleHttpError(res.status, `${res.status} from ${schemaName} call: ${detail}`);
    }
    const body = (await res.json()) as ChatCompletion;
    const choice = body.choices?.[0];
    const usage = { inputTokens: body.usage?.prompt_tokens ?? 0, outputTokens: body.usage?.completion_tokens ?? 0 };
    if (choice?.message?.refusal) throw new LlmRefusalError("The model declined this request.");
    if (choice?.finish_reason === "length") throw new LlmInvalidOutputError("Model output was truncated (length).", usage);
    return { content: choice?.message?.content ?? "", model: body.model ?? this.model, usage };
  }

  /** Ask for JSON matching `schema`; if the reply doesn't parse, send the problems back once. */
  private async completeJson<S extends z.ZodType>(system: string, user: string, schemaName: string, schema: S, toolCalls: string[] = []): Promise<LlmCallResult<z.infer<S>>> {
    const messages: ChatMessage[] = [
      { role: "system", content: system },
      { role: "user", content: user },
    ];
    let usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
    for (let attempt = 1; attempt <= this.opts.maxAttempts; attempt++) {
      const reply = await this.complete(messages, schemaName, schema);
      usage = { inputTokens: usage.inputTokens + reply.usage.inputTokens, outputTokens: usage.outputTokens + reply.usage.outputTokens };
      let problem: string;
      try {
        const parsed = schema.safeParse(JSON.parse(reply.content));
        if (parsed.success) return { output: parsed.data, model: reply.model, usage, toolCalls };
        problem = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      } catch {
        problem = "the reply was not valid JSON";
      }
      messages.push({ role: "assistant", content: reply.content }, { role: "user", content: `Your reply did not match the schema (${problem}). Reply again with only the JSON object.` });
    }
    throw new LlmInvalidOutputError(`${schemaName} output did not match the schema after ${this.opts.maxAttempts} attempts.`, usage);
  }

  async analyzeResponse(req: AnalyzeRequest, tools: AnalysisTools): Promise<LlmCallResult<RawEvaluation>> {
    const concept = req.exercise.conceptKey;
    const [rule, pastErrors] = concept ? await Promise.all([tools.lookupGrammarRule(concept), tools.getLearnerErrors(concept)]) : [{ found: false as const }, []];
    const calls = concept ? ["prefetch:lookup_grammar_rule", "prefetch:get_learner_errors"] : [];
    return this.completeJson(ANALYZE_SMALL_SYSTEM, buildSmallAnalyzePrompt(req, rule, pastErrors), "evaluation", EvaluationSchema, calls);
  }

  async generateExercises(req: GenerateRequest): Promise<LlmCallResult<GenerationOutput>> {
    return this.completeJson(GENERATE_SYSTEM, buildGeneratePrompt(req), "exercises", GenerationOutputSchema);
  }

  async assessWriting(req: WritingAssessmentRequest): Promise<LlmCallResult<RawWritingAssessment>> {
    return this.completeJson(ASSESS_WRITING_SYSTEM, buildAssessWritingPrompt(req), "writing_assessment", RawWritingAssessmentSchema);
  }
}
