/** Read-only integration verification of native cash chart and future payments. */
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser } from "../src/lib/user-db";
import { readCashLedger } from "../src/modules/portfolio/application/cash";
import { getCashFx } from "../src/modules/portfolio/application/cash-valuation";
import { cashHistorySeries } from "../src/modules/portfolio/domain/cash-history-series";
import { getUpcomingPayments } from "../src/modules/portfolio/application/upcoming-payments";
import { readDividendCalendar } from "../src/modules/quotes/infrastructure/dividend-calendar";
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function main() {
  const base = getPrismaClient(); assert.ok(base);
  try {
    const users = await base.user.findMany({ take: 2, select: { id: true } }); assert.equal(users.length, 1);
    await runAsUser(users[0].id, async () => {
      const db = (await getUserDb())!, before = await readCashLedger(db);
      const fx = await getCashFx(), today = new Date().toISOString().slice(0, 10);
      for (const currency of ["USD","EUR","BRL"] as const) {
        const points = cashHistorySeries(before.legs, today, currency, fx);
        assert.ok(points.length > 1);
        assert.ok(points.every(row => row.value === null || Number.isFinite(row.value) && row.value >= 0));
        assert.equal(points.at(-1)?.value, 0);
        console.log(JSON.stringify({ currency, dailyCashPoints: points.length, finalCashZero: true, noInventedNegativeBalances: true, unavailableFxPoints: points.filter(row => row.value === null).length }));
      }
      const payments = await getUpcomingPayments(today, readDividendCalendar);
      assert.ok(payments.rows.every(row => row.day > today));
      assert.ok(payments.rows.some(row => row.kind === "COUPON"));
      const after = await readCashLedger(db);
      assert.equal(hash(after), hash(before), "Analysis must not confirm or change any cash, holding or investment record.");
      console.log(JSON.stringify({ readOnly: true, upcomingPayments: payments.rows.length, unavailableDividendCalendars: payments.unavailable, investmentRowsUnchanged: true, cashRecordsUnchanged: true }));
    });
  } finally { await base.$disconnect(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/g,"[redacted]") : "Read-only analysis verification failed."); process.exitCode = 1; });
