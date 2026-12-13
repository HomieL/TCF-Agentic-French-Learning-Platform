import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";

import type { Tx } from "@/lib/db/client";
import { aiSpend, aiSpendReservations, authUsers } from "@/lib/db/schema";
import { estimateCostUsd } from "@/lib/llm";
import { DEFAULT_MAX_ANALYSIS_TURNS, MAX_OUTPUT_TOKENS } from "@/lib/llm/anthropic";

/** Daily USD caps on real model spend. Guests are cheap to create, so the global cap is the real guard. */
export interface BudgetLimits {
  guestDailyUsd: number;
  userDailyUsd: number;
  globalDailyUsd: number;
}

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function budgetLimitsFromEnv(env: Record<string, string | undefined> = process.env): BudgetLimits {
  return {
    guestDailyUsd: num(env.GUEST_DAILY_USD, 0.25),
    userDailyUsd: num(env.USER_DAILY_USD, 1),
    globalDailyUsd: num(env.GLOBAL_DAILY_USD, 5),
  };
}

export type LimitReason = "user_limit" | "global_limit";

export type BudgetDecision =
  | { allowed: true; userSpentUsd: number; globalSpentUsd: number }
  | { allowed: false; reason: LimitReason; userSpentUsd: number; globalSpentUsd: number };

/** Start of the current UTC day: budgets reset at 00:00 UTC. */
export function startOfUtcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** The budget day a moment belongs to, as YYYY-MM-DD in UTC. */
export function budgetDay(now: Date): string {
  return startOfUtcDay(now).toISOString().slice(0, 10);
}

/** Money is kept in micro-USD so sums and cap comparisons are exact. */
const MICROS_PER_USD = 1_000_000;
export const toMicros = (usd: number) => Math.round(usd * MICROS_PER_USD);
const toUsd = (micros: number) => micros / MICROS_PER_USD;

const GLOBAL = "global";
const userScope = (userId: string) => `user:${userId}`;

/** A reservation whose call never settled (a crashed function) is closed after this long. */
export const RESERVATION_TTL_MS = 15 * 60_000;

/** Input tokens assumed per model turn when reserving. Real prompts are far smaller; this only bounds the reservation. */
export const RESERVED_INPUT_TOKENS = 30_000;

/**
 * The most one call for this purpose could cost: every turn at the input ceiling and the full output limit.
 * Reserving this much means a call can never push spend past a cap, whatever it returns.
 */
export function worstCaseCostUsd(model: string, purpose: string): number {
  const turns = purpose === "analyze_response" || purpose === "analyze_review" ? DEFAULT_MAX_ANALYSIS_TURNS : 1;
  return turns * estimateCostUsd(model, RESERVED_INPUT_TOKENS, MAX_OUTPUT_TOKENS);
}

async function isGuestUser(db: Tx, userId: string): Promise<boolean> {
  const [u] = await db.select({ anon: authUsers.isAnonymous }).from(authUsers).where(eq(authUsers.id, userId));
  // Unknown ids (scripts, the eval runner) get the stricter guest cap.
  return u ? Boolean(u.anon) : true;
}

/**
 * Today's committed spend (settled plus reserved) against the caps. Routes use this as a cheap pre-check
 * to show "AI limit reached"; the reservation in reserveSpend is what actually enforces the cap.
 */
export async function checkBudget(
  db: Tx,
  opts: { userId: string; isGuest: boolean; now?: Date; limits?: BudgetLimits },
): Promise<BudgetDecision> {
  const limits = opts.limits ?? budgetLimitsFromEnv();
  const day = budgetDay(opts.now ?? new Date());
  const rows = await db
    .select()
    .from(aiSpend)
    .where(and(eq(aiSpend.day, day), inArray(aiSpend.scope, [GLOBAL, userScope(opts.userId)])));
  const committed = (scope: string) => {
    const r = rows.find((x) => x.scope === scope);
    return r ? toUsd(r.spentMicros + r.reservedMicros) : 0;
  };
  const spent = { userSpentUsd: committed(userScope(opts.userId)), globalSpentUsd: committed(GLOBAL) };
  if (spent.globalSpentUsd >= limits.globalDailyUsd) return { allowed: false, reason: "global_limit", ...spent };
  const userLimit = opts.isGuest ? limits.guestDailyUsd : limits.userDailyUsd;
  if (spent.userSpentUsd >= userLimit) return { allowed: false, reason: "user_limit", ...spent };
  return { allowed: true, ...spent };
}

class CapReached extends Error {
  constructor(readonly reason: LimitReason) {
    super(reason);
  }
}

export type Reservation = { ok: true; id: string; amountUsd: number } | { ok: false; reason: LimitReason };

/**
 * Reserve a call's worst-case cost against the global and the user's cap, in one transaction.
 * Each scope is one conditional UPDATE (spent + reserved + amount <= cap): Postgres re-checks the condition
 * after any concurrent update of the same row commits, so parallel requests can never reserve past a cap.
 */
export async function reserveSpend(
  db: Tx,
  opts: { userId: string; amountUsd: number; isGuest?: boolean; now?: Date; limits?: BudgetLimits },
): Promise<Reservation> {
  const now = opts.now ?? new Date();
  const limits = opts.limits ?? budgetLimitsFromEnv();
  const isGuest = opts.isGuest ?? (await isGuestUser(db, opts.userId));
  const day = budgetDay(now);
  const amount = Math.max(0, Math.ceil(opts.amountUsd * MICROS_PER_USD));
  const caps: [string, number, LimitReason][] = [
    [GLOBAL, toMicros(limits.globalDailyUsd), "global_limit"],
    [userScope(opts.userId), toMicros(isGuest ? limits.guestDailyUsd : limits.userDailyUsd), "user_limit"],
  ];

  await expireReservations(db, now);
  try {
    const id = await db.transaction(async (tx) => {
      await tx
        .insert(aiSpend)
        .values(caps.map(([scope]) => ({ day, scope })))
        .onConflictDoNothing();
      for (const [scope, cap, reason] of caps) {
        const updated = await tx
          .update(aiSpend)
          .set({ reservedMicros: sql`${aiSpend.reservedMicros} + ${amount}` })
          .where(and(eq(aiSpend.day, day), eq(aiSpend.scope, scope), sql`${aiSpend.spentMicros} + ${aiSpend.reservedMicros} + ${amount} <= ${cap}`))
          .returning({ scope: aiSpend.scope });
        if (updated.length === 0) throw new CapReached(reason);
      }
      const reservationId = crypto.randomUUID();
      await tx.insert(aiSpendReservations).values({ id: reservationId, day, userId: opts.userId, amountMicros: amount, createdAt: now });
      return reservationId;
    });
    return { ok: true, id, amountUsd: toUsd(amount) };
  } catch (err) {
    if (err instanceof CapReached) return { ok: false, reason: err.reason };
    throw err;
  }
}

/** Move one reservation from reserved to spent at the given cost. Returns false if it was already closed. */
async function closeReservation(tx: Tx, id: string, actualMicros: (amount: number) => number, now: Date): Promise<boolean> {
  const [r] = await tx
    .update(aiSpendReservations)
    .set({ settledAt: now })
    .where(and(eq(aiSpendReservations.id, id), isNull(aiSpendReservations.settledAt)))
    .returning();
  if (!r) return false;
  const actual = actualMicros(r.amountMicros);
  await tx
    .update(aiSpend)
    .set({
      reservedMicros: sql`greatest(${aiSpend.reservedMicros} - ${r.amountMicros}, 0)`,
      spentMicros: sql`${aiSpend.spentMicros} + ${actual}`,
    })
    .where(and(eq(aiSpend.day, r.day), inArray(aiSpend.scope, [GLOBAL, userScope(r.userId)])));
  return true;
}

/** Settle a reservation at the call's real cost (0 for a call that never reached the API). */
export async function settleSpend(db: Tx, reservationId: string, actualUsd: number, now = new Date()): Promise<boolean> {
  const actual = Math.max(0, toMicros(actualUsd));
  return db.transaction((tx) => closeReservation(tx, reservationId, () => actual, now));
}

/**
 * Close reservations whose call never settled. Their cost is unknown, so they are counted at the reserved
 * (worst-case) amount: the cap may end up a little conservative, but never overspent.
 */
export async function expireReservations(db: Tx, now = new Date()): Promise<number> {
  const stale = await db
    .select({ id: aiSpendReservations.id })
    .from(aiSpendReservations)
    .where(and(isNull(aiSpendReservations.settledAt), lt(aiSpendReservations.createdAt, new Date(now.getTime() - RESERVATION_TTL_MS))));
  let closed = 0;
  for (const { id } of stale) {
    if (await db.transaction((tx) => closeReservation(tx, id, (amount) => amount, now))) closed++;
  }
  return closed;
}

/**
 * A guest's spend follows them into their account (inside the caller's transaction), so signing up
 * can't reset today's cap.
 */
export async function moveUserSpend(tx: Tx, fromUserId: string, toUserId: string): Promise<void> {
  const rows = await tx.select().from(aiSpend).where(eq(aiSpend.scope, userScope(fromUserId)));
  for (const r of rows) {
    await tx
      .insert(aiSpend)
      .values({ day: r.day, scope: userScope(toUserId), spentMicros: r.spentMicros, reservedMicros: r.reservedMicros })
      .onConflictDoUpdate({
        target: [aiSpend.day, aiSpend.scope],
        set: {
          spentMicros: sql`${aiSpend.spentMicros} + ${r.spentMicros}`,
          reservedMicros: sql`${aiSpend.reservedMicros} + ${r.reservedMicros}`,
        },
      });
  }
  await tx.delete(aiSpend).where(eq(aiSpend.scope, userScope(fromUserId)));
  await tx.update(aiSpendReservations).set({ userId: toUserId }).where(eq(aiSpendReservations.userId, fromUserId));
}

/**
 * Account deletion: the user's own rows go, but their spend stays in the global total (open reservations
 * count at their reserved amount), so deleting an account doesn't free budget.
 */
export async function deleteUserSpend(tx: Tx, userId: string): Promise<void> {
  const open = await tx
    .select()
    .from(aiSpendReservations)
    .where(and(eq(aiSpendReservations.userId, userId), isNull(aiSpendReservations.settledAt)));
  for (const r of open) {
    await tx
      .update(aiSpend)
      .set({
        reservedMicros: sql`greatest(${aiSpend.reservedMicros} - ${r.amountMicros}, 0)`,
        spentMicros: sql`${aiSpend.spentMicros} + ${r.amountMicros}`,
      })
      .where(and(eq(aiSpend.day, r.day), eq(aiSpend.scope, GLOBAL)));
  }
  await tx.delete(aiSpendReservations).where(eq(aiSpendReservations.userId, userId));
  await tx.delete(aiSpend).where(eq(aiSpend.scope, userScope(userId)));
}
