import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPgDb, migrateHosted, type Db } from "@/lib/db/client";
import { aiSpend, aiSpendReservations } from "@/lib/db/schema";
import { reserveSpend, settleSpend } from "@/lib/services/budget";

/**
 * The PGlite tests run on one connection, so "parallel" reservations there are queued, not concurrent.
 * This suite runs the same race on a real Postgres with a pool of connections, where the conditional
 * UPDATE's row lock is what keeps spend under the cap. It needs a throwaway database:
 *   docker run --rm -d -p 55432:5432 -e POSTGRES_PASSWORD=test postgres:16
 *   PG_TEST_URL=postgres://postgres:test@localhost:55432/postgres npx vitest run tests/integration/budget-postgres.test.ts
 * Every table is dropped first, so never point PG_TEST_URL at a database you care about.
 */
const url = process.env.PG_TEST_URL;
const limits = { guestDailyUsd: 0.25, userDailyUsd: 1, globalDailyUsd: 2 };
const now = new Date("2026-09-24T15:00:00Z");

describe.skipIf(!url)("budget reservations on real Postgres", () => {
  let db: Db;

  beforeAll(async () => {
    process.env.PG_POOL_MAX = "20";
    const reset = createPgDb(url!);
    await reset.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
    await migrateHosted(url!);
    db = createPgDb(url!);
  });

  afterAll(async () => {
    await (db as unknown as { $client: { end(): Promise<void> } }).$client.end();
  });

  it("lets concurrent requests on separate connections reserve no more than the cap", async () => {
    // 0.06 fits four times into the 0.25 guest cap; 200 requests race for it over 20 connections.
    const results = await Promise.all(
      Array.from({ length: 200 }, () => reserveSpend(db, { userId: "guest", isGuest: true, amountUsd: 0.06, now, limits })),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(4);
    const [row] = await db.select().from(aiSpend).where(sql`${aiSpend.scope} = 'user:guest'`);
    expect(row.spentMicros + row.reservedMicros).toBe(240_000);
    expect(await db.select().from(aiSpendReservations)).toHaveLength(4);
  });

  it("keeps the global total exact while many users reserve and settle at once", async () => {
    const one = async (i: number) => {
      const r = await reserveSpend(db, { userId: `u${i}`, isGuest: false, amountUsd: 0.05, now, limits });
      if (r.ok) await settleSpend(db, r.id, 0.001, now);
      return r.ok;
    };
    const ok = (await Promise.all(Array.from({ length: 100 }, (_, i) => one(i)))).filter(Boolean).length;
    const [global] = await db.select().from(aiSpend).where(sql`${aiSpend.scope} = 'global'`);
    // Every reservation ended up settled, so nothing is left reserved apart from the first test's four.
    expect(global.reservedMicros).toBe(240_000);
    expect(global.spentMicros).toBe(ok * 1_000);
    expect(global.spentMicros + global.reservedMicros).toBeLessThanOrEqual(2_000_000);
  });
});
