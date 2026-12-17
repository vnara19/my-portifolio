/** Owner-requested notes only; never change cash amounts or investment records. */
import "dotenv/config";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser } from "../src/lib/user-db";
import { readCashLedger } from "../src/modules/portfolio/application/cash";
import { replayCash } from "../src/modules/portfolio/domain/cash-ledger";
import { cashFundingNote } from "../src/modules/portfolio/domain/cash-funding-note";
import { exportBackup } from "../src/modules/backup/application/backup";
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
async function main() {
  assert.notEqual(process.env.NODE_ENV, "production");
  assert.equal(new URL(process.env.DATABASE_URL!).hostname.replace("-pooler.", "."), "ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech");
  const base = getPrismaClient(); assert.ok(base);
  try {
    const users = await base.user.findMany({ take: 2, select: { id: true } }); assert.equal(users.length, 1);
    await runAsUser(users[0].id, async () => {
      const backup = await exportBackup(); assert.ok(backup);
      await mkdir("backups", { recursive: true, mode: 0o700 });
      await writeFile(`backups/pre-cash-notes-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, JSON.stringify(backup), { mode: 0o600, flag: "wx" });
      const db = (await getUserDb())!;
      const result = await db.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${users[0].id}), hashtext(${"portfolio-edits"}))`;
        const before = await readCashLedger(tx);
        let labeled = 0;
        for (const movement of before.movements) {
          const id = /^(?:migration:funding:|purchase-funding:)(.+)$/.exec(movement.sourceKey ?? "")?.[1];
          if (!id || movement.kind !== "DEPOSIT") continue;
          const source = before.sources.find(row => row.id === id); assert.ok(source, "Funding must link to its exact original purchase.");
          const note = cashFundingNote(source.position.asset);
          if (movement.note && movement.note !== source.position.asset.name || movement.note === note) continue;
          await tx.cashMovement.update({ where: { id: movement.id }, data: { note } });
          labeled++;
        }
        const after = await readCashLedger(tx);
        assert.equal(hash(after.sources), hash(before.sources));
        const financial = (rows: typeof before.movements) => rows.map(row => Object.fromEntries(Object.entries(row).filter(([key]) => key !== "note")));
        assert.equal(hash(financial(after.movements)), hash(financial(before.movements)), "Only notes may change.");
        assert.equal(hash(after.legs), hash(before.legs));
        assert.ok([...replayCash(after.legs).balances.values()].every(value => value.isZero()));
        return { labeledDeposits: labeled, originalTransactionsUnchanged: true, allCashFinancialFieldsUnchanged: true, zeroBalances: ["USD", "EUR", "BRL"] };
      }, { maxWait: 10_000, timeout: 180_000 });
      console.log(JSON.stringify(result));
    });
  } finally { await base.$disconnect(); }
}
main().catch(() => { console.error("Cash note labeling rolled back; no partial note updates saved."); process.exitCode = 1; });
