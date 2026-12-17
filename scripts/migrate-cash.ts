/** Add cash funding to the explicitly selected local/development portfolio.
 * Never modify existing investment transactions; never restore a backup here.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser, SCOPED_USER } from "../src/lib/user-db";
import { readCashLedger, cashEnabled, createCashBook, withCashLock } from "../src/modules/portfolio/application/cash";
import { Prisma } from "../src/generated/prisma/client";
import { datedObservationLookup } from "../src/modules/portfolio/domain/dated-observation-lookup";
import { planCashFunding, replayCash } from "../src/modules/portfolio/domain/cash-ledger";
import { exportBackup } from "../src/modules/backup/application/backup";

const fingerprint = (rows: unknown) => createHash("sha256").update(JSON.stringify(rows)).digest("hex");
async function main() {
  assert.notEqual(process.env.NODE_ENV, "production", "This script cannot run in production.");
  const base = getPrismaClient(); assert.ok(base);
  try {
    const users = await base.user.findMany({ where: process.env.AUDIT_USER_EMAIL ? { email: process.env.AUDIT_USER_EMAIL } : {}, take: 2, select: { id: true } });
    assert.equal(users.length, 1, "Select the portfolio explicitly using AUDIT_USER_EMAIL.");
    await runAsUser(users[0].id, async () => {
      const db = (await getUserDb())!;
      if (await cashEnabled(db)) { console.log("Cash is already enabled. No deposits were duplicated."); return; }
      const state = await readCashLedger(db);
      assert.equal(state.movements.length, 0, "Existing cash movements must be reconciled first.");
      const before = fingerprint(state.sources);
      const plan = planCashFunding(state.legs);
      const quotes = await db.dailyQuote.findMany({ where: { symbol: { in: ["USD", "EUR"] } }, orderBy: { quoteDate: "asc" }, select: { symbol: true, quoteDate: true, valueBrl: true } });
      const rates = Object.fromEntries(["USD", "EUR"].map(code => [code, datedObservationLookup(quotes.filter(row => row.symbol === code).map(row => ({ day: row.quoteDate.toISOString().slice(0, 10), value: row.valueBrl })))]));
      const deposits: Prisma.CashMovementCreateManyInput[] = plan.deposits.map(deposit => {
        const usd = rates.USD(deposit.day)?.value, eur = rates.EUR(deposit.day)?.value;
        assert.ok(usd && eur, `Historical USD/EUR reference coverage is missing for ${deposit.day}.`);
        assert.ok(usd.gt(0) && eur.gt(0));
        return { userId: SCOPED_USER, sourceKey: `migration:${deposit.id}`, kind: "DEPOSIT", occurredOn: new Date(deposit.day), currency: deposit.currency, amount: deposit.amount, fxBrl: deposit.currency === "BRL" ? 1 : deposit.currency === "USD" ? usd : eur, usdRateBrl: usd, eurRateBrl: eur };
      });
      console.log(JSON.stringify({ readOnly: !process.argv.includes("--apply"), investmentTransactions: state.sources.length, proposedDeposits: plan.deposits.length, currencies: [...plan.balances.keys()] }));
      if (!process.argv.includes("--apply")) return;
      assert.ok(process.argv.includes("--development"), "Explicit --development is required; production is not supported.");
      const expected = process.argv[process.argv.indexOf("--expected-endpoint") + 1];
      assert.ok(process.argv.includes("--expected-endpoint") && expected, "Pin the independently verified development endpoint using --expected-endpoint.");
      assert.equal(new URL(process.env.DATABASE_URL!).hostname.replace("-pooler.", "."), expected.replace("-pooler.", "."), "The configured database differs from the verified development endpoint.");
      const backup = await exportBackup(); assert.ok(backup);
      await mkdir("backups", { recursive: true, mode: 0o700 });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await writeFile(`backups/pre-cash-${stamp}.json`, JSON.stringify(backup), { mode: 0o600, flag: "wx" });
      await withCashLock(async tx => {
        if (await cashEnabled(tx)) return;
        const current = await readCashLedger(tx);
        assert.equal(fingerprint(current.sources), before, "The investment ledger changed. Rerun the read-only migration review.");
        assert.equal(current.movements.length, 0);
        if (deposits.length) await tx.cashMovement.createMany({ data: deposits });
        await createCashBook(tx);
        const after = await readCashLedger(tx);
        assert.equal(fingerprint(after.sources), before, "Existing investment transactions must remain byte-for-byte unchanged.");
        const replay = replayCash(after.legs);
        assert.equal(replay.balances.size, plan.balances.size);
        for (const [currency, expected] of plan.balances) assert.ok(replay.balances.get(currency)?.eq(expected));
      });
      await writeFile(`backups/cash-migration-${stamp}.json`, JSON.stringify({ investmentFingerprint: before, deposits: plan.deposits, endingBalances: Object.fromEntries([...plan.balances].map(([key, value]) => [key, value.toFixed()])) }, null, 2), { mode: 0o600, flag: "wx" });
      console.log(JSON.stringify({ applied: true, addedDeposits: plan.deposits.length, existingInvestmentTransactionsUnchanged: true, backupSavedPrivately: true }));
    });
  } finally { await base.$disconnect(); }
}
main().catch(error => { console.error(error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]") : "Cash migration failed."); process.exitCode = 1; });
