import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/lib/db/client";
import { aiSpend, aiSpendReservations, modelRuns } from "@/lib/db/schema";
import { estimateCostUsd } from "@/lib/llm";
import { LlmInvalidOutputError, type LlmCallResult, type LlmProvider } from "@/lib/llm/provider";
import { deleteLearnerData, exportLearnerData, transferLearnerData } from "@/lib/services/accounts";
import {
  RESERVATION_TTL_MS,
  budgetDay,
  checkBudget,
  expireReservations,
  reserveSpend,
  settleSpend,
  startOfUtcDay,
  worstCaseCostUsd,
} from "@/lib/services/budget";
import { describeModelError, runModel } from "@/lib/services/telemetry";
import { freshDb, onboard } from "./helpers";

const limits = { guestDailyUsd: 0.25, userDailyUsd: 1, globalDailyUsd: 2 };
const now = new Date("2026-09-24T15:00:00Z");

let db: Db;
beforeEach(async () => {
  db = await freshDb();
});

async function spendRow(scope: string, day = budgetDay(now)) {
  const [r] = await db.select().from(aiSpend).where(eq(aiSpend.scope, scope));
  return r && r.day === day ? r : undefined;
}

describe("reserve, then settle", () => {
  it("reserves against both caps and settles to the real cost", async () => {
    const r = await reserveSpend(db, { userId: "u1", isGuest: true, amountUsd: 0.06, now, limits });
    expect(r).toMatchObject({ ok: true, amountUsd: 0.06 });
    expect(await checkBudget(db, { userId: "u1", isGuest: true, now, limits })).toMatchObject({ allowed: true, userSpentUsd: 0.06, globalSpentUsd: 0.06 });

    expect(await settleSpend(db, (r as { id: string }).id, 0.0005, now)).toBe(true);
    expect(await spendRow("user:u1")).toMatchObject({ spentMicros: 500, reservedMicros: 0 });
    expect(await spendRow("global")).toMatchObject({ spentMicros: 500, reservedMicros: 0 });
    // A reservation settles once; a second settle changes nothing.
    expect(await settleSpend(db, (r as { id: string }).id, 1, now)).toBe(false);
    expect(await spendRow("global")).toMatchObject({ spentMicros: 500 });
  });

  it("never lets parallel requests reserve past a cap", async () => {
    // 0.06 fits four times into the 0.25 guest cap; fifty calls race for it.
    const results = await Promise.all(
      Array.from({ length: 50 }, () => reserveSpend(db, { userId: "guest", isGuest: true, amountUsd: 0.06, now, limits })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(4);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === "user_limit")).toBe(true);
    const row = await spendRow("user:guest");
    expect(row!.spentMicros + row!.reservedMicros).toBeLessThanOrEqual(250_000);
    expect(await db.select().from(aiSpendReservations)).toHaveLength(4);
  });

  it("applies the global cap across users, and the lower cap to guests", async () => {
    expect(await reserveSpend(db, { userId: "a", isGuest: false, amountUsd: 0.9, now, limits })).toMatchObject({ ok: true });
    expect(await reserveSpend(db, { userId: "a", isGuest: false, amountUsd: 0.2, now, limits })).toEqual({ ok: false, reason: "user_limit" });
    expect(await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.2, now, limits })).toMatchObject({ ok: true });
    expect(await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.1, now, limits })).toEqual({ ok: false, reason: "user_limit" });
    expect(await reserveSpend(db, { userId: "b", isGuest: false, amountUsd: 0.8, now, limits })).toMatchObject({ ok: true });
    // Global is now 1.9 of 2: a fresh user with room under their own cap is still refused.
    expect(await reserveSpend(db, { userId: "c", isGuest: false, amountUsd: 0.3, now, limits })).toEqual({ ok: false, reason: "global_limit" });
    expect(await checkBudget(db, { userId: "c", isGuest: false, now, limits })).toMatchObject({ allowed: true, userSpentUsd: 0, globalSpentUsd: 1.9 });
  });

  it("refuses a failed reservation without leaving anything reserved", async () => {
    await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.2, now, limits });
    await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.1, now, limits });
    // The global row was updated before the user cap refused; the transaction rolled it back.
    expect(await spendRow("global")).toMatchObject({ reservedMicros: 200_000 });
  });

  it("starts a new budget at 00:00 UTC", async () => {
    await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.25, now, limits });
    const tomorrow = new Date(startOfUtcDay(now).getTime() + 86_400_000 + 1);
    expect(await checkBudget(db, { userId: "g", isGuest: true, now: tomorrow, limits })).toMatchObject({ allowed: true, userSpentUsd: 0 });
    expect(await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.25, now: tomorrow, limits })).toMatchObject({ ok: true });
  });

  it("counts a reservation that never settles at its worst case once it expires", async () => {
    await reserveSpend(db, { userId: "g", isGuest: true, amountUsd: 0.2, now, limits });
    expect(await expireReservations(db, new Date(now.getTime() + RESERVATION_TTL_MS - 1))).toBe(0);
    expect(await expireReservations(db, new Date(now.getTime() + RESERVATION_TTL_MS + 1))).toBe(1);
    expect(await spendRow("user:g")).toMatchObject({ spentMicros: 200_000, reservedMicros: 0 });
  });

  it("reserves the most one call could cost: every analysis turn at full output", () => {
    const oneTurn = estimateCostUsd("claude-haiku-5-5", 30_000, 16_000);
    expect(worstCaseCostUsd("claude-haiku-5-5", "assess_writing")).toBeCloseTo(oneTurn, 10);
    expect(worstCaseCostUsd("claude-haiku-5-5", "analyze_response")).toBeCloseTo(6 * oneTurn, 10);
  });
});

describe("spend and accounts", () => {
  it("moves a guest's spend to the account they sign up with", async () => {
    await onboard(db, "guest");
    const r = await reserveSpend(db, { userId: "guest", isGuest: true, amountUsd: 0.1, now, limits });
    await settleSpend(db, (r as { id: string }).id, 0.04, now);
    await reserveSpend(db, { userId: "guest", isGuest: true, amountUsd: 0.05, now, limits });
    await transferLearnerData(db, "guest", "account");
    expect(await checkBudget(db, { userId: "account", isGuest: false, now, limits })).toMatchObject({ userSpentUsd: 0.09 });
    expect(await checkBudget(db, { userId: "guest", isGuest: true, now, limits })).toMatchObject({ userSpentUsd: 0 });
    expect((await db.select().from(aiSpendReservations)).every((x) => x.userId === "account")).toBe(true);
  });

  it("deletes a user's spend rows but keeps their spend in the global total", async () => {
    await onboard(db, "u1");
    const r = await reserveSpend(db, { userId: "u1", isGuest: false, amountUsd: 0.1, now, limits });
    await settleSpend(db, (r as { id: string }).id, 0.02, now);
    await reserveSpend(db, { userId: "u1", isGuest: false, amountUsd: 0.05, now, limits });
    expect((await exportLearnerData(db, "u1")).aiSpend).toEqual([expect.objectContaining({ scope: "user:u1", spentMicros: 20_000 })]);

    await db.transaction((tx) => deleteLearnerData(tx, "u1"));
    expect(await spendRow("user:u1")).toBeUndefined();
    expect(await db.select().from(aiSpendReservations)).toHaveLength(0);
    // The open reservation is counted at its reserved amount: deleting the account frees nothing.
    expect(await spendRow("global")).toMatchObject({ spentMicros: 70_000, reservedMicros: 0 });
  });
});

/** A provider that claims to be Anthropic, so runModel treats its calls as paid. */
function paidProvider(assess: () => Promise<LlmCallResult<never>>): LlmProvider {
  const unused = () => Promise.reject(new Error("not used"));
  return { name: "anthropic", model: "claude-haiku-5-5", generateExercises: unused, analyzeResponse: unused, assessWriting: assess } as unknown as LlmProvider;
}

describe("runModel and the budget", () => {
  const opts = (provider: LlmProvider) => ({ userId: "eval-user", purpose: "assess_writing" as const, provider, promptVersion: "test" });
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it("reserves before a paid call and settles to the cost it reports", async () => {
    const provider = paidProvider(async () => ({ output: {} as never, model: "claude-haiku-5-5", usage: { inputTokens: 1000, outputTokens: 200 }, toolCalls: [] }));
    const run = await runModel(db, opts(provider), () => provider.assessWriting({} as never));
    expect(run.ok).toBe(true);
    const [reservation] = await db.select().from(aiSpendReservations);
    expect(reservation.settledAt).not.toBeNull();
    expect((await db.select().from(aiSpend).where(eq(aiSpend.scope, "global")))[0]).toMatchObject({ spentMicros: 200, reservedMicros: 0 });
  });

  it("refuses a paid call over the cap without calling the model, and records why", async () => {
    vi.stubEnv("GUEST_DAILY_USD", "0.001");
    let called = 0;
    const provider = paidProvider(async () => {
      called++;
      throw new Error("should not run");
    });
    const run = await runModel(db, opts(provider), () => provider.assessWriting({} as never));
    vi.unstubAllEnvs();
    expect(run).toMatchObject({ ok: false, status: "over_budget" });
    expect(called).toBe(0);
    expect((await db.select().from(modelRuns))[0]).toMatchObject({ status: "over_budget", costUsd: 0 });
    expect(JSON.parse(String(warn.mock.calls[0][0]))).toMatchObject({ event: "model_call_failed", status: "over_budget" });
  });

  it("releases the reservation when the call fails, keeping any tokens it did use", async () => {
    const provider = paidProvider(async () => {
      throw new LlmInvalidOutputError("Writing assessment did not match the schema.", { inputTokens: 2000, outputTokens: 0 });
    });
    const run = await runModel(db, opts(provider), () => provider.assessWriting({} as never));
    expect(run).toMatchObject({ ok: false, status: "invalid_output" });
    expect((await db.select().from(aiSpend).where(eq(aiSpend.scope, "global")))[0]).toMatchObject({ spentMicros: 200, reservedMicros: 0 });
    const logged = JSON.parse(String(warn.mock.calls[0][0]));
    expect(logged).toMatchObject({ event: "model_call_failed", status: "invalid_output", name: "Error", message: "Writing assessment did not match the schema." });
  });

  it("logs the API status and error type, but never the message of an unknown error", () => {
    const apiError = Object.assign(new Error('400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low"}}'), {
      name: "BadRequestError",
      status: 400,
      error: { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } },
    });
    expect(describeModelError(apiError)).toMatchObject({ name: "BadRequestError", httpStatus: 400, type: "invalid_request_error" });
    expect(describeModelError(apiError).message).toContain("credit balance");
    expect(describeModelError(new TypeError("cannot read 'Je suis allé au marché'"))).toEqual({ name: "TypeError", httpStatus: null, type: null, message: null });
  });
});
