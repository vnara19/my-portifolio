/** Explicit one-time development reconciliation approved on 17 December 2026.
 * Forecast amounts were accepted by the owner for these historical coupons only.
 * Future receipts still require actual net payment confirmation.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser } from "../src/lib/user-db";
import { readCashLedger } from "../src/modules/portfolio/application/cash";
import { applyCashReceipt, pendingCashReceipts } from "../src/modules/portfolio/application/cash-receipts";
import { planCashFunding, replayCash } from "../src/modules/portfolio/domain/cash-ledger";
import { exportBackup } from "../src/modules/backup/application/backup";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function main() {
  assert.notEqual(process.env.NODE_ENV, "production");
  const approved: string[][] = JSON.parse(await readFile("backups/approved-historical-coupons.json", "utf8"));
  assert.ok(Array.isArray(approved) && approved.length === 5 && approved.every(row => Array.isArray(row) && row.length === 3 && row.every(value => typeof value === "string")), "Use the private owner-approved receipt plan.");
  assert.equal(new URL(process.env.DATABASE_URL!).hostname.replace("-pooler.", "."), "ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech");
  const base = getPrismaClient(); assert.ok(base);
  try {
    const users = await base.user.findMany({ take: 2, select: { id: true } }); assert.equal(users.length, 1);
    await runAsUser(users[0].id, async () => {
      const backup = await exportBackup(); assert.ok(backup);
      await mkdir("backups", { recursive: true, mode: 0o700 });
      await writeFile(`backups/pre-coupon-reconciliation-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, JSON.stringify(backup), { mode: 0o600, flag: "wx" });
      const db = (await getUserDb())!;
      const result = await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${users[0].id}), hashtext(${"portfolio-edits"}))`;
        const before = await readCashLedger(tx);
        assert.equal(before.sources.length, 96);
        assert.equal(before.movements.length, 93);
        assert.ok([...replayCash(before.legs).balances.values()].every(value => value.isZero()));
        const original = hash(before.sources);
        const pending = await pendingCashReceipts(tx, "2026-12-17"); assert.equal(pending.length, 5);
        for (const [isin, date, amount] of approved) {
          const receipt = pending.find(row => row.name.includes(isin) && row.scheduledOn === date);
          assert.ok(receipt && receipt.kind === "COUPON" && receipt.currency === "USD" && receipt.expectedAmount === amount);
          const month = await tx.portfolioMonth.findFirst({ where: { referenceDate: new Date(`${date.slice(0, 7)}-01`) } });
          assert.ok(month, "The original reporting month must exist.");
          await applyCashReceipt(tx, month.id, month, { key: receipt.key, date, amount });
        }
        const credited = await readCashLedger(tx);
        const migration = credited.movements.filter(row => row.sourceKey?.startsWith("migration:"));
        assert.equal(migration.length, 93);
        const migrationIds = new Set(migration.map(row => `cash:${row.id}`));
        const plan = planCashFunding(credited.legs.filter(row => !migrationIds.has(row.id)));
        assert.ok([...plan.balances.values()].every(value => value.isZero()), "Do not manufacture withdrawals to force zero cash.");
        const desired = new Map(plan.deposits.map(row => [`migration:${row.id}`, row]));
        assert.ok([...desired.keys()].every(key => migration.some(row => row.sourceKey === key)), "Never invent a replacement historical deposit.");
        for (const row of migration) {
          const target = desired.get(row.sourceKey!);
          if (!target) await tx.cashMovement.delete({ where: { id: row.id } });
          else {
            assert.equal(target.day, row.occurredOn.toISOString().slice(0, 10)); assert.equal(target.currency, row.currency);
            assert.ok(row.amount.gte(target.amount), "Reconciliation may only reduce migration funding.");
            if (!row.amount.eq(target.amount)) await tx.cashMovement.update({ where: { id: row.id }, data: { amount: target.amount } });
          }
        }
        const after = await readCashLedger(tx);
        const originalIds = new Set(before.sources.map(row => row.id));
        assert.equal(hash(after.sources.filter(row => originalIds.has(row.id))), original, "Original investment transactions changed.");
        assert.equal(after.sources.length, 101);
        assert.equal(after.movements.filter(row => row.kind === "COUPON").length, 5);
        assert.ok([...replayCash(after.legs).balances.values()].every(value => value.isZero()));
        assert.equal((await pendingCashReceipts(tx, "2026-12-17")).length, 0);
        const outcome = { committed: process.argv.includes("--apply"), originalTransactionsUnchanged: true, confirmedCoupons: 5, migrationDeposits: desired.size, zeroBalances: ["USD", "EUR", "BRL"], historicalReplayValid: true };
        if (!process.argv.includes("--apply")) throw new Error(`DRY_RUN:${JSON.stringify(outcome)}`);
        return outcome;
      }, { maxWait: 10_000, timeout: 180_000 });
      console.log(JSON.stringify(result));
    });
  } finally { await base.$disconnect(); }
}
main().catch(error => {
  const message = error instanceof Error ? error.message : "Reconciliation failed.";
  if (message.startsWith("DRY_RUN:")) console.log(message.slice(8));
  else { console.error("Reconciliation rolled back. No partial confirmations were saved."); console.error(message.replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]")); process.exitCode = 1; }
});
