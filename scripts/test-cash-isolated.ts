/** Financial writes are confined to a disposable schema. Never reset shared data. */
import "dotenv/config";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { getPrismaClient } from "../src/lib/prisma";
import { getUserDb, runAsUser } from "../src/lib/user-db";
import { withUndo, undoChange } from "../src/modules/portfolio/application/month-editing";
import { cashFunding, readCashLedger, withCashLock } from "../src/modules/portfolio/application/cash";
import { confirmCashReceipt, pendingCashReceipts } from "../src/modules/portfolio/application/cash-receipts";
import { replayCash } from "../src/modules/portfolio/domain/cash-ledger";
import { purchaseCost, purchaseNote } from "../src/modules/portfolio/domain/purchase-cost";
import { exportBackup, restoreBackup, parseBackup } from "../src/modules/backup/application/backup";
import { internationalBondSchema } from "../src/modules/portfolio/domain/international-bond";
import { getPortfolioGains } from "../src/modules/portfolio/application/get-portfolio-gains";
import { getCashFx } from "../src/modules/portfolio/application/cash-valuation";

async function main() {
  assert.ok(process.env.DATABASE_URL, "Database unavailable.");
  const original = process.env.DATABASE_URL;
  const direct = new URL(original);
  if (direct.hostname.endsWith(".neon.tech")) direct.hostname = direct.hostname.replace("-pooler.", ".");
  const schema = `cash_test_${Date.now()}`;
  assert.match(schema, /^cash_test_\d+$/);
  const control = new PrismaClient({ adapter: new PrismaPg({ connectionString: direct.toString() }) });
  let isolated: ReturnType<typeof getPrismaClient>;
  try {
    await control.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    const url = new URL(direct); url.searchParams.set("schema", schema); process.env.DATABASE_URL = url.toString();
    const setup = new Client({ connectionString: direct.toString(), options: `-c search_path="${schema}"`, connectionTimeoutMillis: 15_000 });
    await setup.connect();
    try {
      for (const folder of (await readdir("prisma/migrations")).filter(name => /^\d/.test(name)).sort()) {
        const sql = await readFile(`prisma/migrations/${folder}/migration.sql`, "utf8");
        assert.ok(!/public\.|"public"|DROP SCHEMA/i.test(sql), "Test migration must stay inside its isolated search_path.");
        await setup.query(sql);
      }
    } finally { await setup.end(); }
    console.log("Isolated cash schema ready.");
    isolated = getPrismaClient(); assert.ok(isolated);
    const user = await isolated.user.create({ data: { name: "Cash test", email: `cash-${randomUUID()}@example.invalid` } });
    const other = await isolated.user.create({ data: { name: "Other cash test", email: `cash-${randomUUID()}@example.invalid` } });
    await runAsUser(user.id, async () => {
      const db = (await getUserDb())!;
      const institution = await db.institution.create({ data: { userId: user.id, name: "Portfolio", normalizedName: "portfolio" } });
      const account = await db.account.create({ data: { userId: user.id, institutionId: institution.id, name: "Main" } });
      const month = await db.portfolioMonth.create({ data: { userId: user.id, referenceDate: new Date("2026-01-01") } });
      const asset = await db.asset.create({ data: { userId: user.id, name: "Test stock", normalizedKey: "cash-test", assetType: "us-stock", baseCurrency: "USD" } });
      const position = await db.position.create({ data: { userId: user.id, accountId: account.id, assetId: asset.id, portfolioMonthId: month.id, quantity: 0, totalBrl: 0 } });
      await db.cashBook.create({ data: { userId: user.id } });
      await db.cashMovement.create({ data: { userId: user.id, kind: "DEPOSIT", occurredOn: new Date("2026-01-01"), currency: "USD", amount: 100, fxBrl: 5 } });
      await db.dailyQuote.createMany({ data: ["2025-12-31", "2026-01-01", "2026-07-01", "2026-07-02", "2026-07-03"].flatMap(day => ["USD", "EUR"].map(currency => ({ symbol: currency, instrumentType: "FIAT", baseCurrency: currency, quoteDate: new Date(day), valueBrl: currency === "USD" ? 5 : 6, provider: "isolated-test", fetchedAt: new Date() }))) });
      await db.marketQuote.createMany({ data: ["2026-01-01", "2026-07-01", "2026-08-01"].flatMap(on => ["USD", "EUR"].map(currency => ({ referenceDate: new Date(on), symbol: currency, instrumentType: "FIAT", baseCurrency: currency, quoteDate: new Date(on), valueBrl: currency === "USD" ? 5 : 6 }))) });
      const buy = (amount: string, on = "2026-01-01") => withUndo(month.id, async tx => {
        const cost = purchaseCost(amount, "1", "0", "5");
        await tx.positionTransaction.create({ data: { userId: user.id, positionId: position.id, kind: "CONTRIBUTION", occurredOn: new Date(on), quantity: cost.quantity, unitPriceBrl: cost.unitPriceBrl, amountBrl: cost.amountBrl, note: purchaseNote({ price: "1", commission: "0", currency: "USD", occurredOn: on }, amount, "5") } });
        const current = await tx.position.findUniqueOrThrow({ where: { id: position.id } });
        await tx.position.update({ where: { id: position.id }, data: { quantity: current.quantity.plus(amount), totalBrl: current.totalBrl.plus(cost.amountBrl) } });
      });
      await assert.rejects(() => buy("150"), /Insufficient USD/);
      assert.equal(await db.positionTransaction.count(), 0, "A blocked purchase must roll back.");
      const funded = await cashFunding.run({ day: "2026-01-01", currency: "USD", amount: "50" }, () => buy("150"));
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "0");
      assert.equal(await db.cashMovement.count(), 2);
      await undoChange(funded.undoToken);
      assert.equal(await db.cashMovement.count(), 1, "Undo also removes the linked deposit.");
      assert.equal(await db.positionTransaction.count(), 0);
      const earlier = await cashFunding.run({ day: "2025-12-31", currency: "USD", amount: "70" }, () => buy("160"));
      const earlierState = await readCashLedger(db);
      assert.equal(replayCash(earlierState.legs).balances.get("USD")?.toFixed(), "10", "An increased deposit leaves usable cash.");
      const fundingLeg = earlierState.legs.find(row => row.external && row.day === "2025-12-31")!;
      await db.dailyQuote.update({ where: { symbol_quoteDate: { symbol: "USD", quoteDate: new Date("2025-12-31") } }, data: { valueBrl: 9 } });
      const frozenFx = await getCashFx();
      assert.equal(frozenFx("USD", "BRL", fundingLeg.day, fundingLeg), 5, "Funding preserves its captured dated FX.");
      assert.equal(frozenFx("USD", "BRL", fundingLeg.day), 9, "Spot valuation still uses updated reference data.");
      await db.dailyQuote.update({ where: { symbol_quoteDate: { symbol: "USD", quoteDate: new Date("2025-12-31") } }, data: { valueBrl: 5 } });
      await undoChange(earlier.undoToken);
      assert.equal(await db.cashMovement.count(), 1, "Undo also removes an automatic deposit in an earlier month.");
      const attempts = await Promise.allSettled([buy("60"), buy("60")]);
      assert.equal(attempts.filter(result => result.status === "fulfilled").length, 1, "Concurrent purchases cannot spend the same cash.");
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "40");
      const future = await buy("40", "2026-01-03");
      await assert.rejects(() => buy("10", "2026-01-02"), /2026-01-02/, "A backdated purchase must also fund any resulting later deficit.");
      const backdated = await cashFunding.run({ day: "2026-01-02", currency: "USD", amount: "10" }, () => buy("10", "2026-01-02"));
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "0");
      await undoChange(backdated.undoToken); await undoChange(future.undoToken);
      const exchange = await withCashLock(tx => tx.cashMovement.create({ data: { userId: user.id, kind: "EXCHANGE", occurredOn: new Date("2026-01-02"), currency: "USD", amount: 10, fxBrl: 5, usdRateBrl: 5, eurRateBrl: 6, toCurrency: "EUR", toAmount: 8, toFxBrl: 6, fee: 0 } }));
      const euro = await db.asset.create({ data: { userId: user.id, name: "EUR test", normalizedKey: "cash-eur", assetType: "eu-market", baseCurrency: "EUR" } });
      const euroBuy = await withUndo(month.id, async tx => {
        const held = await tx.position.create({ data: { userId: user.id, accountId: account.id, assetId: euro.id, portfolioMonthId: month.id, quantity: 8, totalBrl: 48 } });
        await tx.positionTransaction.create({ data: { userId: user.id, positionId: held.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-01-02"), quantity: 8, amountBrl: 48, unitPriceBrl: 6, note: "Purchase: 8 × EUR 1; commission EUR 0; FX 6 BRL/EUR." } });
      });
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("EUR")?.toFixed(), "0", "An earlier same-day exchange funds the trade.");
      await undoChange(euroBuy.undoToken);
      await withCashLock(async tx => { await tx.cashMovement.delete({ where: { id: exchange.id } }); });
      const backup = await exportBackup(); assert.ok(backup); assert.equal(backup.version, 6);
      const legacy = { ...backup, version: 5, tables: Object.fromEntries(Object.entries(backup.tables).filter(([key]) => key !== "cashBooks" && key !== "cashMovements")) };
      assert.equal(parseBackup(legacy).file.tables.cashMovements.length, 0);
      await runAsUser(other.id, async () => {
        const otherDb = (await getUserDb())!;
        assert.equal(await otherDb.cashMovement.count(), 0);
        assert.equal(await otherDb.position.findUnique({ where: { id: position.id } }), null);
        await restoreBackup(backup, { trustedSharedQuotes: true });
        assert.equal(replayCash((await readCashLedger(otherDb)).legs).balances.get("USD")?.toFixed(), "40");
      });
      assert.equal(await db.positionTransaction.count(), 1, "Restoring another user never replaces this user's holdings.");
    });
    console.log("PASS: isolated funding, rollback, undo, concurrency and legacy backup checks.");
    const receiver = await isolated.user.create({ data: { name: "Receipt test", email: `receipt-${randomUUID()}@example.invalid` } });
    await runAsUser(receiver.id, async () => {
      const db = (await getUserDb())!;
      const institution = await db.institution.create({ data: { userId: receiver.id, name: "Portfolio", normalizedName: "portfolio" } });
      const account = await db.account.create({ data: { userId: receiver.id, institutionId: institution.id, name: "Main" } });
      const month = await db.portfolioMonth.create({ data: { userId: receiver.id, referenceDate: new Date("2026-07-01") } });
      const august = await db.portfolioMonth.create({ data: { userId: receiver.id, referenceDate: new Date("2026-08-01") } });
      const bond = internationalBondSchema.parse({ type: "international-bond", identifier: "US105756BK57", issuer: "Test issuer", issuerCountry: "Brazil", currency: "USD", family: "Sovereign", structure: "Fixed", faceAmount: "100", totalPaid: "101", accruedInterestPaid: "1", settlementDate: "2026-01-01", maturityDate: "2026-07-01", valuationMode: "Cost", quotes: [], fixedCoupon: { annualRate: "4", frequency: 2, anchorDate: "2026-07-01", dayCount: "30/360 US" } });
      const asset = await db.asset.create({ data: { userId: receiver.id, name: "Test bond", normalizedKey: "receipt-test", assetType: "international-bond", baseCurrency: "USD", maturityDate: new Date("2026-07-01"), fixedIncomeContract: bond } });
      const position = await db.position.create({ data: { userId: receiver.id, accountId: account.id, assetId: asset.id, portfolioMonthId: month.id, quantity: 100, totalBrl: 505 } });
      const carried = await db.position.create({ data: { userId: receiver.id, accountId: account.id, assetId: asset.id, portfolioMonthId: august.id, quantity: 100, openingQuantity: 100, totalBrl: 505 } });
      await db.positionTransaction.create({ data: { userId: receiver.id, positionId: position.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-01-01"), quantity: 100, amountBrl: 505, note: "Bond acquisition: USD 101 total paid including accrued interest and fees; FX 5 BRL/USD." } });
      await db.cashBook.create({ data: { userId: receiver.id } });
      await db.cashMovement.create({ data: { userId: receiver.id, kind: "DEPOSIT", occurredOn: new Date("2026-01-01"), currency: "USD", amount: 101, fxBrl: 5 } });
      const pending = await pendingCashReceipts(db, "2026-07-03");
      assert.equal(pending.length, 2);
      const coupon = pending.find(row => row.kind === "COUPON")!;
      assert.equal(coupon.expectedAmount, "2");
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "0", "Predicted payments cannot be spent.");
      await confirmCashReceipt(month.id, { key: coupon.key, amount: "1.5", date: "2026-07-02" });
      assert.equal((await db.position.findUniqueOrThrow({ where: { id: carried.id } })).totalBrl.toFixed(), "500", "Acquisition-interest recovery also updates later cost-valued snapshots.");
      await confirmCashReceipt(month.id, { key: coupon.key, amount: "1.5", date: "2026-07-02" });
      assert.equal(await db.cashMovement.count({ where: { kind: "COUPON" } }), 1, "Confirming twice cannot duplicate cash.");
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "1.5");
      const reinvest = await db.asset.create({ data: { userId: receiver.id, name: "Coupon reinvestment", normalizedKey: "coupon-reinvest", assetType: "us-stock", baseCurrency: "USD" } });
      const purchase = await withUndo(month.id, async tx => {
        const held = await tx.position.create({ data: { userId: receiver.id, accountId: account.id, assetId: reinvest.id, portfolioMonthId: month.id, quantity: "1.5", totalBrl: "7.5" } });
        await tx.positionTransaction.create({ data: { userId: receiver.id, positionId: held.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-07-02"), quantity: "1.5", amountBrl: "7.5", unitPriceBrl: 5, note: "Purchase: 1.5 × USD 1; commission USD 0; FX 5 BRL/USD." } });
      });
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "0", "A confirmed coupon is investable on its actual receipt day.");
      await undoChange(purchase.undoToken);
      await db.dailyQuote.update({ where: { symbol_quoteDate: { symbol: "EUR", quoteDate: new Date("2026-07-02") } }, data: { valueBrl: 7 } });
      const receivedGains = await getPortfolioGains(new Date("2026-07-01"), 6, "EUR");
      assert.equal(receivedGains.realizedUsd, .42, "The captured EUR receipt less acquired-interest recovery is rounded once to cents.");
      await db.dailyQuote.update({ where: { symbol_quoteDate: { symbol: "EUR", quoteDate: new Date("2026-07-02") } }, data: { valueBrl: 6 } });
      const redemption = (await pendingCashReceipts(db, "2026-07-03")).find(row => row.kind === "REDEMPTION")!;
      await confirmCashReceipt(month.id, { key: redemption.key, amount: "99", date: "2026-07-03" });
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "100.5");
      assert.equal((await db.position.findUniqueOrThrow({ where: { id: position.id } })).quantity.toFixed(), "0");
      assert.equal((await db.position.findUniqueOrThrow({ where: { id: carried.id } })).quantity.toFixed(), "0", "Confirmed principal closes later snapshots without accruing again.");
      assert.equal((await getPortfolioGains(new Date("2026-07-01"), 5, "USD")).totalUsd, -.5, "Only actual income less acquisition interest and redemption loss affects total gain.");
      const backup = await exportBackup(); assert.ok(backup);
      await runAsUser(other.id, async () => {
        await restoreBackup(backup, { trustedSharedQuotes: true });
        const clone = (await getUserDb())!;
        assert.equal((await pendingCashReceipts(clone, "2026-07-03")).length, 0, "Remapped receipt identities must remain confirmed.");
        assert.equal(replayCash((await readCashLedger(clone)).legs).balances.get("USD")?.toFixed(), "100.5");
      });
    });
    console.log("PASS: isolated cash funding, atomic rollback, undo, concurrent spending, currency ownership, pending receipts, net received amounts, cost recovery, duplicate confirmation and v5/v6 backup restore.");
  } finally {
    await getPrismaClient()?.$disconnect();
    await control.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await control.$disconnect();
    process.env.DATABASE_URL = original;
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]") : "Isolated cash test failed."); process.exitCode = 1; });
