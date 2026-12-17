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
import { changeCashMovement, editableCashMovement } from "../src/modules/portfolio/application/cash-editing";

import { changeEnabledCurrencies, getCurrencySettings, requireEnabledCurrencies } from "../src/modules/portfolio/application/currency-settings";
import { saveDividend, removeDividend, editableDividend, getDividendAssets } from "../src/modules/portfolio/application/dividends";
import { dividendIncomeTotal, dividendNote, dividendUserNote } from "../src/modules/portfolio/domain/dividends";
import { cashGains } from "../src/modules/portfolio/domain/cash-reporting";

import { getDueDividendPayments } from "../src/modules/portfolio/application/upcoming-payments";
import { dividendNotifications } from "../src/modules/portfolio/domain/dividend-notifications";
import { getMonthPositions } from "../src/modules/portfolio/application/get-month-positions";
import { getHoldingsAnalytics } from "../src/modules/portfolio/application/get-holdings-analytics";
import { getPortfolioMonths } from "../src/modules/portfolio/application/get-portfolio-months";
import { getPortfolioLedger } from "../src/modules/portfolio/application/get-portfolio-ledger";
import { getOverviewData } from "../src/modules/portfolio/application/get-overview-data";
import { getOverviewPerformanceWithAssets } from "../src/modules/portfolio/application/get-overview-performance";
import { timeWeightedReturns } from "../src/modules/portfolio/domain/time-weighted-return";
import { dailyMovers } from "../src/modules/portfolio/presentation/daily-movers";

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
    const user = await isolated.user.create({ data: { name: "Cash test", enabledCurrencies: ["USD","EUR","BRL"], email: `cash-${randomUUID()}@example.invalid` } });
    const other = await isolated.user.create({ data: { name: "Other cash test", enabledCurrencies: ["USD","EUR","BRL"], email: `cash-${randomUUID()}@example.invalid` } });
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--dividends-only") && !process.argv.includes("--currency-only") && !process.argv.includes("--receipts-only")) await runAsUser(user.id, async () => {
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
      const originalDeposit = await db.cashMovement.findFirstOrThrow({ where: { kind: "DEPOSIT" } });
      const originalEdit = editableCashMovement(originalDeposit)!;
      await changeCashMovement(originalEdit.id, originalEdit.revision, { date: "2026-01-01", amount: "110" });
      await assert.rejects(() => changeCashMovement(originalEdit.id, originalEdit.revision, null), /changed/);
      let revised = editableCashMovement(await db.cashMovement.findUniqueOrThrow({ where: { id: originalEdit.id } }))!;
      await changeCashMovement(revised.id, revised.revision, { date: "2026-01-01", amount: "100" });
      assert.equal((await db.cashMovement.findUniqueOrThrow({ where: { id: originalEdit.id } })).fxBrl.toFixed(), "5", "Amount corrections retain captured acquisition FX.");
      const fundedForEdit = await buy("60");
      revised = editableCashMovement(await db.cashMovement.findUniqueOrThrow({ where: { id: originalEdit.id } }))!;
      await assert.rejects(() => changeCashMovement(revised.id, revised.revision, { date: "2026-01-01", amount: "20" }), /Insufficient USD/);
      await assert.rejects(() => changeCashMovement(revised.id, revised.revision, { date: "2026-01-02", amount: "100" }), /Insufficient USD/);
      await assert.rejects(() => changeCashMovement(revised.id, revised.revision, null), /Insufficient USD/);
      assert.equal((await db.cashMovement.findUniqueOrThrow({ where: { id: originalEdit.id } })).amount.toFixed(), "100", "Blocked corrections roll back completely.");
      const withdrawal = await db.cashMovement.create({ data: { userId: user.id, kind: "WITHDRAWAL", occurredOn: new Date("2026-01-02"), currency: "USD", amount: 5, fxBrl: 5 } });
      let withdrawalEdit = editableCashMovement(withdrawal)!;
      await changeCashMovement(withdrawalEdit.id, withdrawalEdit.revision, { date: "2026-01-02", amount: "10" });
      withdrawalEdit = editableCashMovement(await db.cashMovement.findUniqueOrThrow({ where: { id: withdrawal.id } }))!;
      await changeCashMovement(withdrawalEdit.id, withdrawalEdit.revision, null);
      await runAsUser(other.id, async () => { await assert.rejects(() => changeCashMovement(revised.id, revised.revision, null)); });
      await undoChange(fundedForEdit.undoToken);
      assert.equal(await db.positionTransaction.count(), 0);
      console.log("PASS: isolated cash correction rollback, dated solvency, stale edits, withdrawal deletion and ownership checks.");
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
      await assert.rejects(() => buy("10", "2026-01-02"), /02\/01\/2026/, "A backdated purchase must also fund any resulting later deficit.");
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
      const backup = await exportBackup(); assert.ok(backup); assert.equal(backup.version, 7);
      assert.equal(parseBackup({ ...backup, version: 6 }).file.version, 7, "Version-6 cash backups remain readable.");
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
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--dividends-only") && !process.argv.includes("--currency-only") && !process.argv.includes("--receipts-only")) console.log("PASS: isolated funding, rollback, undo, concurrency and legacy backup checks.");
    const dividendUser = await isolated.user.create({ data: { name: "Dividend test", enabledCurrencies: ["USD","EUR","BRL"], email: `dividend-${randomUUID()}@example.invalid` } });
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--currency-only") && !process.argv.includes("--receipts-only")) await runAsUser(dividendUser.id, async () => {
      const db = (await getUserDb())!;
      const institution = await db.institution.create({ data: { userId: dividendUser.id, name: "Portfolio", normalizedName: "portfolio" } });
      const account = await db.account.create({ data: { userId: dividendUser.id, institutionId: institution.id, name: "Main" } });
      const month = await db.portfolioMonth.create({ data: { userId: dividendUser.id, referenceDate: new Date("2026-01-01") } });
      const asset = await db.asset.create({ data: { userId: dividendUser.id, name: "Dividend stock", normalizedKey: "dividend-test", assetType: "us-stock", baseCurrency: "USD" } });
      const position = await db.position.create({ data: { userId: dividendUser.id, accountId: account.id, assetId: asset.id, portfolioMonthId: month.id, quantity: 10, totalBrl: 500 } });
      const originalBuy = await db.positionTransaction.create({ data: { userId: dividendUser.id, positionId: position.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-01-01"), quantity: 10, amountBrl: 500, unitPriceBrl: 50, note: "Purchase: 10 × USD 10; commission USD 0; FX 5 BRL/USD." } });
      await db.cashBook.create({ data: { userId: dividendUser.id } });
      await db.cashMovement.create({ data: { userId: dividendUser.id, kind: "DEPOSIT", occurredOn: new Date("2026-01-01"), currency: "USD", amount: 100, fxBrl: 5, usdRateBrl: 5, eurRateBrl: 6 } });
      for (const [day, eur] of [["2026-01-01",6],["2026-01-02",8],["2026-01-03",12]] as const) for (const symbol of ["USD","EUR"]) {
        await db.dailyQuote.upsert({ where: { symbol_quoteDate: { symbol, quoteDate: new Date(day) } }, create: { symbol, quoteDate: new Date(day), instrumentType: "FIAT", baseCurrency: symbol, valueBrl: symbol === "USD" ? day === "2026-01-01" ? 5 : 4 : eur, provider: "isolated-test", fetchedAt: new Date() }, update: { valueBrl: symbol === "USD" ? day === "2026-01-01" ? 5 : 4 : eur } });
      }
      const input = { assetId: asset.id, date: "2026-01-02", currency: "EUR" as const, amount: "10", note: 'Actual net "received"', requestId: randomUUID() };
      assert.equal((await getDividendAssets()).some(row => row.id === asset.id), true);
      await saveDividend(month.id, input);
      await saveDividend(month.id, input);
      assert.equal(await db.cashMovement.count({ where: { kind: "DIVIDEND" } }), 1, "Retrying the same request cannot duplicate income or cash.");
      await assert.rejects(() => saveDividend(month.id, { ...input, amount: "11" }), /already been saved/);
      let receipt = await db.cashMovement.findFirstOrThrow({ where: { kind: "DIVIDEND" } });
      let source = await db.positionTransaction.findUniqueOrThrow({ where: { id: receipt.sourceTransactionId! } });
      await assert.rejects(() => changeEnabledCurrencies(["USD", "BRL"]), /EUR cannot be disabled/);
      assert.deepEqual((await getCurrencySettings()).enabled, ["USD","EUR","BRL"]);
      assert.equal(source.kind, "INCOME"); assert.equal(source.quantity.toFixed(), "0"); assert.equal(source.amountBrl.toFixed(), "80");
      assert.equal(dividendUserNote(source.note), input.note);
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("EUR")?.toFixed(), "10");
      const holdingGains = await getPortfolioGains(new Date("2026-01-01"), 4, "USD");
      assert.equal(holdingGains.realizedUsd, 20);
      assert.equal(holdingGains.byAsset.find(row => row.assetId === asset.id)?.realizedUsd, 20, "Holdings Performance includes the asset dividend once.");
      assert.equal(holdingGains.byAsset.find(row => row.assetId === asset.id)?.totalUsd, 45, "Holding gain combines price/FX gain with received dividends.");
      assert.equal((await getPortfolioGains(new Date("2026-01-01"), 12, "EUR")).realizedUsd, 10);
      assert.equal((await getPortfolioGains(new Date("2026-01-01"), 1, "BRL")).realizedUsd, 80);
      const payment = () => ({ kind: receipt.kind, day: input.date, currency: "EUR" as const, amount: receipt.amount.toFixed(), fxBrl: receipt.fxBrl.toFixed(), usdRateBrl: receipt.usdRateBrl!.toFixed(), eurRateBrl: receipt.eurRateBrl!.toFixed() });
      assert.equal(dividendIncomeTotal([payment()], "2026-01-03", "USD"), 20);
      assert.equal(cashGains((await readCashLedger(db)).legs, "2026-01-03", "USD", await getCashFx())?.unrealized, 10, "Later FX on retained dividend cash is separate from original income.");
      const stale = editableDividend(receipt, source.note)!;
      await db.dailyQuote.update({ where: { symbol_quoteDate: { symbol: "EUR", quoteDate: new Date(input.date) } }, data: { valueBrl: 9 } });
      await saveDividend(month.id, { ...input, amount: "12" }, stale);
      receipt = await db.cashMovement.findUniqueOrThrow({ where: { id: receipt.id } });
      assert.equal(receipt.fxBrl.toFixed(), "8", "Amount-only corrections preserve recorded payment FX.");
      await assert.rejects(() => removeDividend(stale.id, stale.revision), /changed/);
      source = await db.positionTransaction.findUniqueOrThrow({ where: { id: receipt.sourceTransactionId! } });
      let edit = editableDividend(receipt, source.note)!;
      await saveDividend(month.id, { ...input, date: "2026-01-03", amount: "10" }, edit);
      receipt = await db.cashMovement.findUniqueOrThrow({ where: { id: receipt.id } });
      assert.equal(receipt.fxBrl.toFixed(), "12", "Changing the date captures the new date's FX.");
      for (const [currency, amount] of [["USD","2"],["BRL","4"]] as const) await saveDividend(month.id, { ...input, date: "2026-01-03", currency, amount, requestId: randomUUID() });
      const native = replayCash((await readCashLedger(db)).legs).balances;
      assert.equal(native.get("EUR")?.toFixed(), "10"); assert.equal(native.get("USD")?.toFixed(), "2"); assert.equal(native.get("BRL")?.toFixed(), "4");
      const reinvest = await withUndo(month.id, async tx => {
        const euro = await tx.asset.create({ data: { userId: dividendUser.id, name: "Dividend reinvestment", normalizedKey: "dividend-reinvest", assetType: "eu-market", baseCurrency: "EUR" } });
        const held = await tx.position.create({ data: { userId: dividendUser.id, accountId: account.id, assetId: euro.id, portfolioMonthId: month.id, quantity: 10, totalBrl: 120 } });
        await tx.positionTransaction.create({ data: { userId: dividendUser.id, positionId: held.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-01-03"), quantity: 10, amountBrl: 120, unitPriceBrl: 12, note: "Purchase: 10 × EUR 1; commission EUR 0; FX 12 BRL/EUR." } });
      });
      source = await db.positionTransaction.findUniqueOrThrow({ where: { id: receipt.sourceTransactionId! } }); edit = editableDividend(receipt, source.note)!;
      await assert.rejects(() => removeDividend(edit.id, edit.revision), /Insufficient EUR/);
      await assert.rejects(() => saveDividend(month.id, { ...input, date: "2026-01-03", amount: "9" }, edit), /Insufficient EUR/);
      assert.equal((await db.cashMovement.findUniqueOrThrow({ where: { id: receipt.id } })).amount.toFixed(), "10", "Failed corrections roll back both records.");
      await runAsUser(other.id, async () => { await assert.rejects(() => removeDividend(edit.id, edit.revision), /no longer available/); });
      await undoChange(reinvest.undoToken);
      const backup = await exportBackup(); assert.ok(backup); assert.equal(backup.version, 7);
      await runAsUser(other.id, async () => {
        await restoreBackup(backup, { trustedSharedQuotes: true });
        const clone = (await getUserDb())!;
        assert.equal(await clone.cashMovement.count({ where: { kind: "DIVIDEND" } }), 3);
        assert.equal(replayCash((await readCashLedger(clone)).legs).balances.get("EUR")?.toFixed(), "10", "Restore remaps linked sources without duplicating dividend cash.");
      });
      await removeDividend(edit.id, edit.revision);
      assert.equal(await db.positionTransaction.count({ where: { id: source.id } }), 0);
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("EUR")?.toFixed() ?? "0", "0");
      assert.deepEqual(await db.positionTransaction.findUniqueOrThrow({ where: { id: originalBuy.id } }), originalBuy, "All existing purchase details remain unchanged.");
      assert.equal(dividendUserNote(dividendNote("BRL", "1", input.date, "1", input.note)), input.note);
    });
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--currency-only") && !process.argv.includes("--receipts-only")) console.log("PASS: manual dividends, USD/EUR/BRL cash, dated income FX, cash FX, idempotency, edit/delete, stale edits, ownership, reinvestment solvency, rollback and v7 restore.");
    const preferencesUser = await isolated.user.create({ data: { name: "Currency preferences", email: `currency-${randomUUID()}@example.invalid` } });
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--receipts-only")) await runAsUser(preferencesUser.id, async () => {
      const db = (await getUserDb())!;
      assert.deepEqual((await getCurrencySettings()).enabled, ["USD"]);
      await assert.rejects(() => requireEnabledCurrencies(db, ["EUR"]), /Enable EUR/);
      await changeEnabledCurrencies(["EUR"], true);
      await requireEnabledCurrencies(db, ["EUR"]);
      await assert.rejects(() => changeEnabledCurrencies(["EUR"]), /USD cannot be disabled/);
      await changeEnabledCurrencies(["USD"]);
      assert.deepEqual((await getCurrencySettings()).enabled, ["USD"]);
      await changeEnabledCurrencies(["EUR"], true);
      await db.cashBook.create({ data: { userId: preferencesUser.id } });
      await db.cashMovement.create({ data: { userId: preferencesUser.id, kind: "DEPOSIT", occurredOn: new Date("2026-01-03"), currency: "EUR", amount: 10, fxBrl: 12, usdRateBrl: 4, eurRateBrl: 12 } });
      await assert.rejects(() => changeEnabledCurrencies(["USD"]), /EUR cannot be disabled/);
      assert.deepEqual((await getCurrencySettings()).locked, ["USD","EUR"]);
      const institution = await db.institution.create({ data: { userId: preferencesUser.id, name: "Portfolio", normalizedName: "portfolio" } });
      const account = await db.account.create({ data: { userId: preferencesUser.id, institutionId: institution.id, name: "Main" } });
      const month = await db.portfolioMonth.create({ data: { userId: preferencesUser.id, referenceDate: new Date("2026-01-01") } });
      const asset = await db.asset.create({ data: { userId: preferencesUser.id, name: "Disabled-currency stock", normalizedKey: "currency-block-test", assetType: "br-stock", baseCurrency: "BRL" } });
      await assert.rejects(() => withUndo(month.id, async tx => {
        const held = await tx.position.create({ data: { userId: preferencesUser.id, accountId: account.id, assetId: asset.id, portfolioMonthId: month.id, quantity: 1, totalBrl: 10 } });
        await tx.positionTransaction.create({ data: { userId: preferencesUser.id, positionId: held.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-01-03"), quantity: 1, amountBrl: 10, unitPriceBrl: 10, note: "Purchase: 1 × BRL 10; commission BRL 0; FX 1 BRL/BRL." } });
      }), /Enable BRL/);
      assert.equal(await db.positionTransaction.count(), 0, "A disabled-currency purchase rolls back before funding is requested.");
      const conversion = await withCashLock(async tx => {
        await requireEnabledCurrencies(tx, ["EUR","USD"]);
        const row = await tx.cashMovement.create({ data: { userId: preferencesUser.id, kind: "EXCHANGE", occurredOn: new Date("2026-01-03"), currency: "EUR", amount: 5, fxBrl: 12, usdRateBrl: 4, eurRateBrl: 12, toCurrency: "USD", toAmount: 15, toFxBrl: 4, feeCurrency: "EUR", fee: 1, note: "Actual cash exchange" } });
        replayCash((await readCashLedger(tx)).legs); return row;
      });
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("EUR")?.toFixed(), "4");
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(), "15");
      let conversionEdit = editableCashMovement(conversion)!;
      await changeCashMovement(conversionEdit.id, conversionEdit.revision, { date: "2026-01-03", amount: "5", toAmount: "14", fee: "1", feeCurrency: "EUR", note: "Corrected net exchange" });
      const corrected = await db.cashMovement.findUniqueOrThrow({ where: { id: conversion.id } });
      assert.equal(corrected.note, "Corrected net exchange");
      const backup = await exportBackup(); assert.ok(backup);
      assert.ok(backup.tables.cashMovements.some(row => row.note === "Corrected net exchange"));
      await runAsUser(other.id, async () => {
        await restoreBackup(backup, { trustedSharedQuotes: true });
        const clone = (await getUserDb())!;
        assert.equal((await clone.cashMovement.findFirstOrThrow({ where: { kind: "EXCHANGE" } })).note, "Corrected net exchange");
        assert.equal(replayCash((await readCashLedger(clone)).legs).balances.get("USD")?.toFixed(), "14");
      });
      conversionEdit = editableCashMovement(corrected)!;
      await changeCashMovement(conversionEdit.id, conversionEdit.revision, null);
      assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("EUR")?.toFixed(), "10");
    });
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--receipts-only")) console.log("PASS: new-account currency defaults, explicit activation, locked history and reporting currency, and disabled-currency validation.");
    const receiver = await isolated.user.create({ data: { name: "Receipt test", enabledCurrencies: ["USD","EUR","BRL"], email: `receipt-${randomUUID()}@example.invalid` } });
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--dividends-only") && !process.argv.includes("--currency-only")) await runAsUser(receiver.id, async () => {
      const db = (await getUserDb())!;
      // Shared FX fixtures must retain the same Jan-1 acquisition reference.
      for (const day of ["2026-01-01","2026-07-01","2026-07-02","2026-07-03"]) for (const currency of ["USD","EUR"]) await db.dailyQuote.upsert({ where: { symbol_quoteDate: { symbol: currency, quoteDate: new Date(day) } }, create: { symbol: currency, quoteDate: new Date(day), instrumentType: "FIAT", baseCurrency: currency, valueBrl: currency === "USD" ? 5 : 6, provider: "isolated-test", fetchedAt: new Date() }, update: { valueBrl: currency === "USD" ? 5 : 6 } });
      for (const on of ["2026-01-01","2026-07-01","2026-08-01"]) for (const currency of ["USD","EUR"]) await db.marketQuote.upsert({ where: { referenceDate_symbol: { referenceDate: new Date(on), symbol: currency } }, create: { referenceDate: new Date(on), symbol: currency, instrumentType: "FIAT", baseCurrency: currency, quoteDate: new Date(on), valueBrl: currency === "USD" ? 5 : 6 }, update: { valueBrl: currency === "USD" ? 5 : 6 } });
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
    if (!process.argv.includes("--declared-only") && !process.argv.includes("--dividends-only") && !process.argv.includes("--currency-only")) console.log("PASS: pending receipts, net received amounts, cost recovery, duplicate confirmation and v5/v6/v7 backup restore.");
    if (!process.argv.includes("--receipts-only") && !process.argv.includes("--currency-only")) {
      const owner = await isolated.user.create({ data: { name: "Declared dividend integration", enabledCurrencies: ["USD","EUR","BRL"], email: `declared-${randomUUID()}@example.invalid` } });
      await runAsUser(owner.id, async () => {
        const db = (await getUserDb())!;
        const institution = await db.institution.create({ data: { userId: owner.id, name: "Portfolio", normalizedName: "portfolio" } });
        const account = await db.account.create({ data: { userId: owner.id, institutionId: institution.id, name: "Main" } });
        const month = await db.portfolioMonth.create({ data: { userId: owner.id, referenceDate: new Date("2026-12-01") } });
        const asset = await db.asset.create({ data: { userId: owner.id, name: "Synthetic dividend stock", normalizedKey: "declared-integration", assetType: "us-stock", baseCurrency: "USD", ticker: "DIVTEST", quoteSymbol: "DIVTEST" } });
        const position = await db.position.create({ data: { userId: owner.id, assetId: asset.id, accountId: account.id, portfolioMonthId: month.id, quantity: 2, totalBrl: 1000, unitPriceBrl: 500 } });
        await db.positionTransaction.create({ data: { userId: owner.id, positionId: position.id, kind: "CONTRIBUTION", occurredOn: new Date("2026-12-01"), quantity: 2, amountBrl: 1000, unitPriceBrl: 500, note: "Purchase: 2 × USD 100; commission USD 0; FX 5 BRL/USD." } });
        await db.cashBook.create({ data: { userId: owner.id, createdAt: new Date("2026-12-01") } });
        await db.cashMovement.create({ data: { userId: owner.id, kind: "DEPOSIT", occurredOn: new Date("2026-12-01"), currency: "USD", amount: 200, fxBrl: 5, usdRateBrl: 5, eurRateBrl: 6 } });
        for (const [symbol, value] of [["USD",5],["EUR",6],["DIVTEST",500]] as const) {
          await db.marketQuote.upsert({ where: { referenceDate_symbol: { referenceDate: month.referenceDate, symbol } }, create: { referenceDate: month.referenceDate, symbol, instrumentType: symbol === "DIVTEST" ? "EQUITY" : "FIAT", baseCurrency: symbol === "DIVTEST" ? "USD" : symbol, valueBrl: value, quoteDate: new Date("2026-12-17") }, update: { valueBrl: value, quoteDate: new Date("2026-12-17") } });
          await db.dailyQuote.createMany({ data: Array.from({ length: 17 }, (_, index) => ({ symbol, quoteDate: new Date(`2026-12-${String(index+1).padStart(2,"0")}`), instrumentType: symbol === "DIVTEST" ? "EQUITY" : "FIAT", baseCurrency: symbol === "DIVTEST" ? "USD" : symbol, valueBrl: value, provider: "isolated-test", fetchedAt: new Date() })), skipDuplicates: true });
          await db.dailyQuote.updateMany({ where: { symbol, quoteDate: { gte:new Date("2026-12-01"), lte:new Date("2026-12-17") } }, data: { valueBrl:value } });
        }
        const due = await getDueDividendPayments("2026-12-17", async () => ({ source:"https://example.invalid/declared", retrievedAt:new Date().toISOString(), yieldPercent:2.5, dividends:[{ id:"declared", exDate:"2026-12-10", paymentDate:"2026-12-17", amount:"1.25", currency:"USD", special:false }] }));
        assert.equal(due.length,1); assert.equal(due[0].amount,"2.5");
        assert.equal(replayCash((await readCashLedger(db)).legs).balances.get("USD")?.toFixed(),"0","A forecast cannot credit cash.");
        const suggestion = dividendNotifications(due,owner.id,[],"2026-12-17")[0];
        const actual = { assetId:asset.id, date:"2026-12-17", currency:"USD" as const, amount:"2.1", requestId:suggestion.requestId, note:"" };
        await saveDividend(month.id,actual,undefined,suggestion.scheduledOn);
        await saveDividend(month.id,actual,undefined,suggestion.scheduledOn);
        assert.equal(await db.cashMovement.count({where:{kind:"DIVIDEND"}}),1);
        const confirmed = await db.cashMovement.findMany({where:{kind:"DIVIDEND"},select:{sourceKey:true,assetId:true,occurredOn:true,scheduledOn:true}});
        assert.equal(dividendNotifications(due,owner.id,confirmed,"2026-12-17").length,0);
        const months = await getPortfolioMonths(), ledger = await getPortfolioLedger(months);
        assert.ok(ledger);
        const close = (actual:number|null|undefined, expected:number, label:string) => assert.ok(actual !== null && actual !== undefined && Math.abs(actual-expected)<.011,`${label}: expected ${expected}, got ${actual}`);
        for (const [currency,divisor] of [["USD",5],["EUR",6],["BRL",1]] as const) {
          const view = await getMonthPositions(month.referenceDate); assert.ok(view);
          const analytics = await getHoldingsAnalytics(view,ledger,currency,async symbol => ({
            currency:"USD",exchange:null,marketCap:null,allTimeAvailable:true,
            points:Array.from({length:17},(_,index)=>({day:`2026-12-${String(index+1).padStart(2,"0")}`,value:symbol === "DIVTEST" ? 100 : symbol === "BRL=X" ? 5 : symbol === "EURUSD=X" ? 1.2 : 5000,high:null,low:null,volume:null})),
          }));
          const gain = 10.5/divisor;
          close(analytics.data[position.id]?.totalGain,gain,`${currency} Positions total gain`);
          if (view.referenceDay === actual.date) close(dailyMovers(analytics.positions,analytics.data,{},true).find(row=>row.assetId===asset.id)?.result,gain,`${currency} daily Gainers/Losers`);
          const overview = await getOverviewData(month.referenceDate,currency); assert.ok(overview);
          close(overview.holdingResults.find(row=>row.assetId===asset.id)?.totalUsd,gain,`${currency} Holdings Performance`);
          close(overview.dividendsReceived,gain,`${currency} received dividend total`);
          close(overview.totalBrl,1010.5,`${currency} NAV includes cash once`);
          const histories = await getOverviewPerformanceWithAssets(overview,ledger,currency);
          close(timeWeightedReturns(histories.portfolio).at(-1)?.percent,1.05,`${currency} portfolio TWR`);
          close(timeWeightedReturns(histories.assets[asset.id]).at(-1)?.percent,1.05,`${currency} asset TWR feeds drawdown/risk/volatility`);
        }
      });
      console.log("PASS: declared dividend entitlement, pending-only forecasts, net confirmation, duplicate protection, Positions, daily movers, Holdings Performance, NAV and shared portfolio/asset TWR in USD/EUR/BRL.");
    }
  } finally {
    await getPrismaClient()?.$disconnect();
    await control.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await control.$disconnect();
    process.env.DATABASE_URL = original;
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted]") : "Isolated cash test failed."); process.exitCode = 1; });
