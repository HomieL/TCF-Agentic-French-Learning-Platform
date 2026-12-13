import { eq } from "drizzle-orm";

import type { Tx } from "@/lib/db/client";
import { modelRuns } from "@/lib/db/schema";
import { estimateCostUsd, generatorOf } from "@/lib/llm";
import { LlmInvalidOutputError, LlmRefusalError, type LlmCallResult, type LlmProvider } from "@/lib/llm/provider";
import { reserveSpend, settleSpend, worstCaseCostUsd, type LimitReason } from "./budget";

export type ModelPurpose = "generate_exercises" | "analyze_response" | "analyze_review" | "assess_writing";

export type ModelRunOutcome<T> =
  | { ok: true; runId: string; result: LlmCallResult<T>; latencyMs: number }
  | { ok: false; runId: string; error: Error; status: "invalid_output" | "refusal" | "error" | "over_budget" };

export class BudgetExceededError extends Error {
  constructor(readonly reason: LimitReason) {
    super(`Daily AI budget reached (${reason}).`);
  }
}

/**
 * What a failed call is logged with: the error class, HTTP status and API error type, plus the message only
 * for errors whose text comes from the API or from our own fixed strings. Unknown errors log their class
 * alone, because their message could echo a prompt, and prompts carry learner text.
 */
export function describeModelError(err: unknown): { name: string; httpStatus: number | null; type: string | null; message: string | null } {
  const e = (err ?? {}) as { name?: unknown; status?: unknown; error?: { error?: { type?: unknown } }; message?: unknown };
  const name = typeof e.name === "string" ? e.name : "Error";
  const httpStatus = typeof e.status === "number" ? e.status : null;
  const type = typeof e.error?.error?.type === "string" ? e.error.error.type : null;
  const known = httpStatus !== null || err instanceof LlmInvalidOutputError || err instanceof LlmRefusalError || err instanceof BudgetExceededError;
  return { name, httpStatus, type, message: known && typeof e.message === "string" ? e.message.slice(0, 300) : null };
}

/**
 * Run one model call and record it in model_runs (latency, tokens, cost, tool calls, outcome).
 * A paid call first reserves its worst-case cost against the daily caps and settles to the real cost
 * afterwards (services/budget.ts). Failures are recorded and logged, then returned rather than thrown
 * so callers can fall back.
 */
export async function runModel<T>(
  db: Tx,
  opts: { userId: string; purpose: ModelPurpose; provider: LlmProvider; promptVersion: string },
  call: () => Promise<LlmCallResult<T>>,
  clock: () => number = () => performance.now(),
): Promise<ModelRunOutcome<T>> {
  const runId = crypto.randomUUID();
  // Generation may be routed to another provider; record who actually served each call.
  const served = opts.purpose === "generate_exercises" ? generatorOf(opts.provider) : { name: opts.provider.name, model: opts.provider.model };
  const logFailure = (status: string, err: unknown) =>
    console.warn(JSON.stringify({ event: "model_call_failed", runId, purpose: opts.purpose, provider: served.name, model: served.model, status, ...describeModelError(err) }));

  let reservationId: string | null = null;
  if (served.name === "anthropic") {
    const reservation = await reserveSpend(db, { userId: opts.userId, amountUsd: worstCaseCostUsd(served.model, opts.purpose) });
    if (!reservation.ok) {
      const error = new BudgetExceededError(reservation.reason);
      await db.insert(modelRuns).values({
        id: runId,
        userId: opts.userId,
        purpose: opts.purpose,
        provider: served.name,
        model: served.model,
        promptVersion: opts.promptVersion,
        status: "over_budget",
        latencyMs: 0,
        errorMessage: error.message,
      });
      logFailure("over_budget", error);
      return { ok: false, runId, error, status: "over_budget" };
    }
    reservationId = reservation.id;
  }
  const settle = (model: string, usage: { inputTokens: number; outputTokens: number }) =>
    reservationId ? settleSpend(db, reservationId, estimateCostUsd(model, usage.inputTokens, usage.outputTokens)) : Promise.resolve(false);

  const started = clock();
  let result: LlmCallResult<T>;
  try {
    result = await call();
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    const status = err instanceof LlmRefusalError ? "refusal" : err instanceof LlmInvalidOutputError ? "invalid_output" : "error";
    const usage = err instanceof LlmInvalidOutputError ? err.usage : { inputTokens: 0, outputTokens: 0 };
    await settle(served.model, usage);
    await db.insert(modelRuns).values({
      id: runId,
      userId: opts.userId,
      purpose: opts.purpose,
      provider: served.name,
      model: served.model,
      promptVersion: opts.promptVersion,
      status,
      latencyMs: Math.round(clock() - started),
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: estimateCostUsd(served.model, usage.inputTokens, usage.outputTokens),
      errorMessage: error.message.slice(0, 500),
    });
    logFailure(status, err);
    return { ok: false, runId, error, status };
  }
  const latencyMs = Math.round(clock() - started);
  await settle(result.model, result.usage);
  await db.insert(modelRuns).values({
    id: runId,
    userId: opts.userId,
    purpose: opts.purpose,
    provider: result.provider ?? served.name,
    model: result.model,
    promptVersion: opts.promptVersion,
    status: "ok",
    latencyMs,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
    costUsd: estimateCostUsd(result.model, result.usage.inputTokens, result.usage.outputTokens),
    toolCalls: result.toolCalls,
  });
  return { ok: true, runId, result, latencyMs };
}

export async function annotateModelRun(
  db: Tx,
  runId: string,
  patch: { unsupportedClaims?: number; note?: string },
): Promise<void> {
  await db
    .update(modelRuns)
    .set({
      ...(patch.unsupportedClaims !== undefined ? { unsupportedClaims: patch.unsupportedClaims } : {}),
      ...(patch.note ? { errorMessage: patch.note } : {}),
    })
    .where(eq(modelRuns.id, runId));
}
