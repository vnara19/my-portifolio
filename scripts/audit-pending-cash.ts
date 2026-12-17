/** Read-only receipt/funding reconciliation. Forecasts are never confirmed here. */
import "dotenv/config";
import assert from "node:assert/strict";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser } from "../src/lib/user-db";
import { readCashLedger } from "../src/modules/portfolio/application/cash";
import { pendingCashReceipts } from "../src/modules/portfolio/application/cash-receipts";
import { planCashFunding, replayCash, type CashLeg } from "../src/modules/portfolio/domain/cash-ledger";

async function main() {
  const base = getPrismaClient(); assert.ok(base);
  try {
    const users = await base.user.findMany({ where: process.env.AUDIT_USER_EMAIL ? { email: process.env.AUDIT_USER_EMAIL } : {}, take: 2, select: { id: true } });
    assert.equal(users.length, 1, "Select one portfolio explicitly.");
    await runAsUser(users[0].id, async () => {
      const db = (await getUserDb())!;
      const state = await readCashLedger(db);
      const pending = await pendingCashReceipts(db, new Date().toISOString().slice(0, 10));
      const migrationIds = new Set(state.movements.filter(row => row.sourceKey?.startsWith("migration:")).map(row => `cash:${row.id}`));
      const hypothetical: CashLeg[] = pending.filter(row => row.kind === "COUPON" && row.expectedAmount !== null).map((row, i) => ({ id: `projected:${i}`, day: row.scheduledOn, currency: row.currency, amount: row.expectedAmount!, order: Number.MAX_SAFE_INTEGER - pending.length + i, external: false }));
      const plan = planCashFunding([...state.legs.filter(row => !migrationIds.has(row.id)), ...hypothetical]);
      console.log(JSON.stringify({ readOnly: true, currentBalances: Object.fromEntries([...replayCash(state.legs).balances].map(([key, value]) => [key, value.toFixed()])), investmentRows: state.sources.length, migrationDeposits: migrationIds.size, pending: pending.map(({ name, kind, scheduledOn, currency, expectedAmount }) => ({ name, kind, scheduledOn, currency, forecastAmount: expectedAmount })), simulationOnly: { projectedCoupons: hypothetical.length, requiredDeposits: plan.deposits.length, endingBalances: Object.fromEntries([...plan.balances].map(([key, value]) => [key, value.toFixed()])) } }, null, 2));
    });
  } finally { await base.$disconnect(); }
}
main().catch(() => { console.error("Read-only receipt audit failed. No records changed."); process.exitCode = 1; });
