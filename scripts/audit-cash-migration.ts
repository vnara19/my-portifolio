/** Read-only migration proposal. No deposits, holdings or investment rows are written. */
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { getPrismaClient } from "../src/lib/prisma";
import { runAsUser, getUserDb } from "../src/lib/user-db";
import { investmentCashLeg } from "../src/modules/portfolio/domain/investment-cash";
import { cashDecimal, planCashFunding, replayCash, type CashLeg } from "../src/modules/portfolio/domain/cash-ledger";
import { getMonthPositions } from "../src/modules/portfolio/application/get-month-positions";
import { cashEnabled, cashSchemaAvailable, readCashLedger } from "../src/modules/portfolio/application/cash";
import { exportBackup, previewBackup } from "../src/modules/backup/application/backup";

async function main() {
  const base = getPrismaClient(); assert.ok(base, "Database unavailable.");
  try {
    const users = await base.user.findMany({ where: process.env.AUDIT_USER_EMAIL ? { email: process.env.AUDIT_USER_EMAIL } : {}, select: { id: true }, take: 2 });
    assert.equal(users.length, 1, "Set AUDIT_USER_EMAIL explicitly when more than one user exists.");
    const proposal = await runAsUser(users[0].id, async () => {
      const db = (await getUserDb())!;
      const rows = await db.positionTransaction.findMany({ orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }, { id: "asc" }], include: { position: { select: { asset: { select: { baseCurrency: true, assetType: true, cashAccount: true } } } } } });
      const fingerprint = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
      const issues: { transaction: string; message: string }[] = [];
      const legs: CashLeg[] = [];
      rows.forEach((source, order) => {
        try { const leg = investmentCashLeg(source, order); if (leg) legs.push(leg); }
        catch (error) { issues.push({ transaction: source.id, message: error instanceof Error ? error.message : "Unknown cash amount." }); }
      });
      const activeState = await cashEnabled(db) ? await readCashLedger(db) : null;
      const migrationIds = new Set(activeState?.movements.filter(row => row.sourceKey?.startsWith("migration:")).map(row => `cash:${row.id}`) ?? []);
      const fundingLegs = activeState ? activeState.legs.filter(row => !migrationIds.has(row.id)) : legs;
      const plan = issues.length ? null : planCashFunding(fundingLegs);
      if (process.argv.includes("--verify-funding")) {
        assert.ok(plan);
        assert.ok(await cashEnabled(db));
        const state = await readCashLedger(db);
        const migration = new Map(state.movements.filter(row => row.sourceKey?.startsWith("migration:")).map(row => [row.sourceKey!, row]));
        assert.equal(migration.size, plan.deposits.length);
        for (const deposit of plan.deposits) {
          const stored = migration.get(`migration:${deposit.id}`); assert.ok(stored);
          assert.ok(stored.kind === "DEPOSIT" && stored.currency === deposit.currency && stored.occurredOn.toISOString().slice(0, 10) === deposit.day && stored.amount.eq(deposit.amount) && stored.fxBrl.gt(0));
        }
        replayCash(state.legs);
        const purchases = legs.filter(row => cashDecimal(row.amount).lt(0)).length;
        console.log(JSON.stringify({ readOnly: true, exactFundingVerified: true, purchases, sales: legs.filter(row => cashDecimal(row.amount).gt(0)).length, registeredDeposits: migration.size, purchasesCoveredWithoutNewDeposit: purchases - plan.deposits.length, datedBalancesValid: true, pendingDeposits: 0 }));
      }
      return { fingerprint, sourceCount: rows.length, investmentMovements: legs.length, issues, deposits: plan?.deposits ?? [], endingBalances: plan ? Object.fromEntries([...plan.balances].map(([key, value]) => [key, value.toFixed()])) : null };
    });
    const output = process.env.CASH_MIGRATION_AUDIT_OUTPUT;
    // Explicit private output only. Never print personal balances or individual transactions.
    if (output) await writeFile(output, JSON.stringify(proposal, null, 2), { mode: 0o600, flag: "wx" });
    console.log(JSON.stringify({ readOnly: true, sourceCount: proposal.sourceCount, investmentMovements: proposal.investmentMovements, proposedDeposits: proposal.deposits.length, issues: proposal.issues.length, currencies: Object.keys(proposal.endingBalances ?? {}), ready: !proposal.issues.length, privateReportWritten: Boolean(output) }));
    if (process.argv.includes("--runtime")) await runAsUser(users[0].id, async () => {
      const db = (await getUserDb())!;
      const latest = await db.portfolioMonth.findFirst({ orderBy: { referenceDate: "desc" }, select: { referenceDate: true } });
      const view = latest ? await getMonthPositions(latest.referenceDate) : null;
      console.log(JSON.stringify({ readOnly: true, cashSchemaAvailable: await cashSchemaAvailable(db), cashEnabled: await cashEnabled(db), positionsReadWithoutCrash: Boolean(view), activePositions: view?.positions.filter(row => !row.liquidated).length ?? 0 }));
      if (process.argv.includes("--backup")) {
        const file = await exportBackup(); assert.ok(file);
        const preview = await previewBackup(file); assert.ok(preview);
        if (process.argv.includes("--save-backup")) {
          await mkdir("backups", { recursive: true, mode: 0o700 });
          await writeFile(`backups/pre-cash-schema-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, JSON.stringify(file), { mode: 0o600, flag: "wx" });
          console.log(JSON.stringify({ privateBackupSaved: true }));
        }
        console.log(JSON.stringify({ readOnly: true, backupPreviewReady: true, version: file.version, investmentTransactions: file.tables.positionTransactions.length, cashMovements: file.tables.cashMovements.length }));
      }
    });
    if (proposal.issues.length) process.exitCode = 1;
  } finally { await base.$disconnect(); }
}
main().catch(() => { console.error("The read-only cash audit failed. No financial records were changed."); process.exitCode = 1; });
