import { fixedIncomeCashLabel } from "../domain/cash-funding-note";
import { SCOPED_USER } from "@/lib/user-db";
import { withUndo } from "./month-editing";
import { cashEnabled, cashRate, cashReferenceRates } from "./cash";
import type { AssetState } from "./asset-attributes";
import { bondCostState, bondValue } from "../domain/international-bond";
import { readMonthQuoteValues } from "@/modules/quotes/application/month-quote-values";
import { Prisma } from "@/generated/prisma/client";
import { readInternationalBond, scheduledBondCoupons } from "../domain/international-bond";
import { treasuryCouponAmount, treasuryDistributionDates, treasuryPrincipal } from "../domain/us-treasury-market";
import { addDays, isBusinessDay } from "../domain/business-days";
import type { CashCurrency } from "../domain/cash-ledger";
import { cashDecimal } from "../domain/cash-ledger";
import { lastDayOf } from "@/modules/quotes/domain/calendar";

export type PendingCashReceipt = { key: string; kind: "COUPON" | "REDEMPTION"; assetId: string; accountId: string; name: string; scheduledOn: string; currency: CashCurrency; expectedAmount: string | null };
const date = (value: Date) => value.toISOString().slice(0, 10);
/** Projections are not credits. Missing contractual inputs remain unavailable. */
export async function pendingCashReceipts(tx: Prisma.TransactionClient, through: string): Promise<PendingCashReceipt[]> {
  const assets = await tx.asset.findMany({ where: { OR: [{ assetType: "international-bond" }, { maturityDate: { lte: new Date(through) } }, { assetType: "treasury", quoteSymbol: { contains: "COM-JUROS-SEMESTRAIS:" } }] }, select: { id: true, name: true, baseCurrency: true, assetType: true, quoteSymbol: true, maturityDate: true, fixedIncomeContract: true, positions: { orderBy: { portfolioMonth: { referenceDate: "desc" } }, select: { accountId: true, totalBrl: true, portfolioMonth: { select: { referenceDate: true } } } } } });
  if (!assets.length) return [];
  const entries = await tx.positionTransaction.findMany({ where: { position: { assetId: { in: assets.map(row => row.id) } } }, orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }], include: { position: { select: { assetId: true, accountId: true } } } });
  const received = new Set((await tx.cashMovement.findMany({ where: { kind: { in: ["COUPON", "REDEMPTION"] } }, select: { sourceKey: true } })).map(row => row.sourceKey));
  const result: PendingCashReceipt[] = [];
  for (const asset of assets) for (const accountId of new Set(asset.positions.map(row => row.accountId))) {
    const moves = entries.filter(row => row.position.assetId === asset.id && row.position.accountId === accountId);
    const positions = asset.positions.filter(row => row.accountId === accountId && date(row.portfolioMonth.referenceDate) <= through);
    if (!moves.length || !positions.length) continue;
    const unitsOn = (on: string) => moves.filter(row => date(row.occurredOn) <= on).reduce((sum, row) => sum.plus(row.kind === "WITHDRAWAL" || row.amountBrl.lt(0) ? row.quantity.neg() : row.quantity), new Prisma.Decimal(0));
    const bond = readInternationalBond(asset.fixedIncomeContract);
    const currency: CashCurrency = bond?.currency ?? (asset.baseCurrency === "EUR" ? "EUR" : asset.baseCurrency === "USD" ? "USD" : "BRL");
    const add = (kind: PendingCashReceipt["kind"], scheduledOn: string, expectedAmount: string | null) => {
      const key = `${kind}:${asset.id}:${accountId}:${scheduledOn}`;
      if (scheduledOn <= through && !received.has(key)) result.push({ key, kind, assetId: asset.id, accountId, name: fixedIncomeCashLabel(asset), currency, scheduledOn, expectedAmount });
    };
    if (bond?.treasuryMarket) {
      for (const on of treasuryDistributionDates(bond, through)) {
        const held = unitsOn(new Date(Date.parse(on) - 86400000).toISOString().slice(0, 10));
        if (held.lte(0)) continue;
        let expected: string | null = null;
        try { expected = treasuryCouponAmount(bond, held.toFixed(), on).toFixed(); } catch { /* Missing published index or fixing: ask for actual payment. */ }
        add("COUPON", on, expected);
      }
    } else if (bond?.fixedCoupon && bond.maturityDate) {
      const start = date(moves[0].occurredOn);
      for (const coupon of scheduledBondCoupons(bond.fixedCoupon, start, bond.maturityDate, "1")) {
        const held = unitsOn(coupon.date);
        if (held.gt(0)) add("COUPON", coupon.date, coupon.amount === null ? null : held.mul(coupon.amount).toFixed());
      }
    }
    if (asset.assetType === "treasury" && asset.quoteSymbol?.includes("COM-JUROS-SEMESTRAIS:") && asset.maturityDate) {
      const maturity = date(asset.maturityDate), months = [Number(maturity.slice(5, 7)), ((Number(maturity.slice(5, 7)) + 5) % 12) + 1];
      for (let year = moves[0].occurredOn.getUTCFullYear(); year <= Number(through.slice(0, 4)); year++) for (const month of months) {
        let on = `${year}-${String(month).padStart(2, "0")}-${maturity.slice(8, 10)}`;
        while (!isBusinessDay(on)) on = addDays(on, 1);
        if (on <= through && on >= date(moves[0].occurredOn) && on <= maturity && unitsOn(new Date(Date.parse(on) - 86400000).toISOString().slice(0, 10)).gt(0)) add("COUPON", on, null);
      }
    }
    if (asset.maturityDate && date(asset.maturityDate) <= through) {
      const maturity = date(asset.maturityDate), units = unitsOn(maturity);
      if (units.lte(0)) continue;
      let expected: string | null = null;
      if (bond?.treasuryMarket) {
        try { expected = treasuryPrincipal(bond.treasuryMarket, maturity, units.toFixed()).toFixed(); } catch { /* Missing index data is not a fabricated principal. */ }
      } else if (bond) expected = units.toFixed();
      else if (currency === "BRL") expected = positions[0].totalBrl.toFixed();
      add("REDEMPTION", maturity, expected);
    }
  }
  return result.sort((a, b) => a.scheduledOn.localeCompare(b.scheduledOn) || a.key.localeCompare(b.key));
}

/** Confirm only an owned, currently pending entitlement. The cash credit and
 * linked investment receipt are committed once, including any cost recovery. */
export async function confirmCashReceipt(monthId: string, data: { key: string; date: string; amount: string }) {
  return withUndo(monthId, (tx, month) => applyCashReceipt(tx, monthId, month, data), { linkedMonths: true });
}

/** Shared transaction body for confirmation and explicitly approved historical reconciliation. */
export async function applyCashReceipt(tx: Prisma.TransactionClient, monthId: string, month: { referenceDate: Date }, data: { key: string; date: string; amount: string }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isFinite(Date.parse(data.date)) || new Date(data.date).toISOString().slice(0, 10) !== data.date || data.date > new Date().toISOString().slice(0, 10) || cashDecimal(data.amount).lt(0)) throw new Error("Review the received amount and date.");
      if (data.date < date(month.referenceDate) || data.date > date(lastDayOf(month.referenceDate))) throw new Error("The payment must belong to this reporting month.");
      if (!await cashEnabled(tx)) throw new Error("Cash is not enabled for this portfolio.");
      if (await tx.cashMovement.findFirst({ where: { sourceKey: data.key } })) return;
      const current = (await pendingCashReceipts(tx, new Date().toISOString().slice(0, 10))).find(row => row.key === data.key);
      if (!current) throw new Error("The receipt changed. Refresh and try again.");
      const first = await tx.positionTransaction.findFirst({ where: { kind: { in: ["CONTRIBUTION", "OPENING"] }, position: { assetId: current.assetId, accountId: current.accountId } }, orderBy: { occurredOn: "asc" }, select: { occurredOn: true } });
      if (!first || data.date < date(first.occurredOn)) throw new Error("The receipt cannot precede the investment.");
      let position = await tx.position.findFirst({ where: { portfolioMonthId: monthId, assetId: current.assetId, accountId: current.accountId } });
      if (!position && current.kind === "COUPON") position = await tx.position.create({ data: { userId: SCOPED_USER, portfolioMonthId: monthId, assetId: current.assetId, accountId: current.accountId, quantity: 0, totalBrl: 0 } });
      if (!position) throw new Error("This redemption has no position on the received date.");
      const fx = await cashRate(tx, current.currency, data.date);
      const rows = await tx.positionTransaction.findMany({ where: { occurredOn: { lte: new Date(data.date) }, position: { assetId: current.assetId, accountId: current.accountId } }, select: { kind: true, quantity: true, amountBrl: true } });
      const units = rows.reduce((total, row) => total.plus(row.kind === "WITHDRAWAL" || row.amountBrl.lt(0) ? row.quantity.neg() : row.quantity), new Prisma.Decimal(0));
      if (current.kind === "REDEMPTION" && units.lte(0)) throw new Error("There is no remaining position for this receipt date.");
      if (current.kind === "REDEMPTION" && await tx.positionTransaction.findFirst({ where: { occurredOn: { gt: new Date(data.date) }, quantity: { gt: 0 }, kind: { in: ["CONTRIBUTION", "OPENING", "WITHDRAWAL"] }, position: { assetId: current.assetId, accountId: current.accountId } }, select: { id: true } })) throw new Error("The full redemption cannot precede later investment trades. Review the received date.");
      const source = await tx.positionTransaction.create({ data: { userId: SCOPED_USER, positionId: position.id, kind: current.kind === "COUPON" ? "INCOME" : "WITHDRAWAL", occurredOn: new Date(data.date), quantity: current.kind === "COUPON" ? "0" : units, amountBrl: new Prisma.Decimal(data.amount).mul(fx).toDecimalPlaces(2), unitPriceBrl: null, note: `${current.kind === "COUPON" ? "Bond coupon" : "Cash redemption"}: ${current.currency} ${data.amount}; Confirmed receipt for ${current.scheduledOn}; FX ${fx.toFixed()} BRL/${current.currency}.` } });
      if (current.kind === "REDEMPTION") {
        await tx.position.update({ where: { id: position.id }, data: { quantity: 0, totalBrl: 0, calculatedIncomeBrl: 0, calculationStartDate: null, incomeCalculationError: null } });
        await tx.position.updateMany({ where: { assetId: current.assetId, accountId: current.accountId, portfolioMonth: { referenceDate: { gt: month.referenceDate } } }, data: { quantity: 0, openingQuantity: 0, totalBrl: 0, calculatedIncomeBrl: 0, calculationStartDate: null, incomeCalculatedThrough: position.incomeCalculatedThrough, incomeCalculationError: null } });
      }
      const asset = await tx.asset.findUniqueOrThrow({ where: { id: current.assetId } });
      const bond = readInternationalBond(asset.fixedIncomeContract);
      let priorAsset: AssetState | undefined;
      if (bond?.valuationMode === "Cost") {
        const updated = { ...bond, costEvents: [...(bond.costEvents ?? []), { date: data.date, coupon: current.kind === "COUPON" ? data.amount : "0", redeemedFace: current.kind === "REDEMPTION" ? units.toFixed() : "0" }] };
        priorAsset = { id: asset.id, name: asset.name, normalizedKey: asset.normalizedKey, maturityDate: asset.maturityDate, cashAccount: asset.cashAccount, autoIncome: asset.autoIncome, assetType: asset.assetType, fixedIncomeContract: asset.fixedIncomeContract as Prisma.InputJsonValue, expectedFixedIncomeContract: updated };
        await tx.asset.update({ where: { id: asset.id }, data: { fixedIncomeContract: updated } });
        if (current.kind === "COUPON") {
          const later = await tx.position.findMany({ where: { assetId: current.assetId, accountId: current.accountId, portfolioMonth: { referenceDate: { gte: month.referenceDate } } }, include: { portfolioMonth: { select: { referenceDate: true } } } });
          for (const held of later) {
            const on = date(new Date(Math.min(Date.now(), +lastDayOf(held.portfolioMonth.referenceDate))));
            const reference = (await readMonthQuoteValues(tx, held.portfolioMonth.referenceDate, [bond.currency])).get(bond.currency)?.valueBrl;
            if (!reference?.gt(0)) throw new Error(`The ${bond.currency} valuation exchange rate is unavailable.`);
            const value = bondValue(updated, on, reference.toFixed(), bondCostState(updated, on).face.toFixed());
            await tx.position.update({ where: { id: held.id }, data: { totalBrl: value.totalBrl, unitPriceBrl: value.unitPriceBrl } });
          }
        }
      }
      await tx.cashMovement.create({ data: { userId: SCOPED_USER, sourceKey: current.key, sourceTransactionId: source.id, assetId: current.assetId, accountId: current.accountId, scheduledOn: new Date(current.scheduledOn), kind: current.kind, occurredOn: new Date(data.date), currency: current.currency, amount: data.amount, fxBrl: fx, ...await cashReferenceRates(tx, data.date) } });
      return priorAsset ? { assets: [priorAsset] } : undefined;
}
