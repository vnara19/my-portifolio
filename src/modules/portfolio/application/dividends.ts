import { requireEnabledCurrencies } from "./currency-settings";
import { createHash } from "node:crypto";
import type { CashMovement } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { getUserDb, SCOPED_USER } from "@/lib/user-db";
import { cashEnabled, cashReferenceRates, readCashLedger, withCashLock } from "./cash";
import { replayCash } from "../domain/cash-ledger";
import { dividendInput, dividendNote, dividendUserNote, nonDividendTypes, type DividendInput, type EditableDividend, type DividendAsset } from "../domain/dividends";

export function editableDividend(row: CashMovement, note: string | null): EditableDividend | null {
  if (row.kind !== "DIVIDEND" || !row.assetId || !row.sourceTransactionId) return null;
  return { id: row.id, revision: createHash("sha256").update(JSON.stringify([row, note])).digest("hex"), assetId: row.assetId, requestId: row.sourceKey!.slice("dividend:".length), date: row.occurredOn.toISOString().slice(0, 10), currency: row.currency as DividendInput["currency"], amount: row.amount.toFixed(), note: dividendUserNote(note) };
}
export async function getDividendAssets(): Promise<DividendAsset[]> {
  const db = await getUserDb(); if (!db) return [];
  const assets = await db.asset.findMany({ where: { cashAccount: false, positions: { some: { transactions: { some: { kind: { in: ["CONTRIBUTION", "OPENING"] } } } } } }, select: { id: true, name: true, ticker: true, baseCurrency: true, assetType: true, quoteSymbol: true }, orderBy: { name: "asc" } });
  return assets.filter(asset => !nonDividendTypes.includes(asset.assetType ?? "")).map(asset => ({ id: asset.id, name: asset.name, symbol: asset.ticker ?? asset.name, currency: asset.baseCurrency === "EUR" ? "EUR" : asset.baseCurrency === "USD" ? "USD" : "BRL", assetType: asset.assetType, quoteSymbol: asset.quoteSymbol }));
}
/** Receipt and zero-unit investment income share one identity and commit together. */
export async function saveDividend(monthId: string, input: DividendInput, correction?: { id: string; revision: string }, declaredPaymentDay?: string) {
  const data = dividendInput.parse(input);
  return withCashLock(async tx => {
    await requireEnabledCurrencies(tx, [data.currency]);
    if (!await cashEnabled(tx)) throw new Error("Cash must be enabled before recording a dividend.");
    const existing = correction ? await tx.cashMovement.findFirst({ where: { id: correction.id, kind: "DIVIDEND" } }) : await tx.cashMovement.findFirst({ where: { sourceKey: `dividend:${data.requestId}` } });
    if (!correction && existing) {
      const source = await tx.positionTransaction.findFirst({ where: { id: existing.sourceTransactionId! }, select: { note: true } });
      if (existing.kind !== "DIVIDEND" || existing.assetId !== data.assetId || existing.currency !== data.currency || !existing.amount.eq(data.amount) || existing.occurredOn.toISOString().slice(0, 10) !== data.date || dividendUserNote(source?.note ?? null) !== data.note) throw new Error("This request has already been saved. Refresh before recording another dividend.");
      return;
    }
    if (correction) {
      if (!existing) throw new Error("This dividend is no longer available.");
      const source = await tx.positionTransaction.findFirst({ where: { id: existing.sourceTransactionId! }, select: { note: true } });
      if (!source || editableDividend(existing, source.note)?.revision !== correction.revision) throw new Error("This dividend changed. Refresh and try again.");
    }
    const asset = await tx.asset.findFirst({ where: { id: data.assetId, cashAccount: false } });
    if (!asset || nonDividendTypes.includes(asset.assetType ?? "")) throw new Error("Choose an owned stock or fund for this dividend.");
    const first = await tx.positionTransaction.findFirst({ where: { kind: { in: ["CONTRIBUTION", "OPENING"] }, position: { assetId: asset.id } }, orderBy: { occurredOn: "asc" }, include: { position: { select: { accountId: true } } } });
    if (!first || data.date < first.occurredOn.toISOString().slice(0, 10)) throw new Error("The payment cannot precede the asset's first recorded purchase.");
    const month = await tx.portfolioMonth.findFirst({ where: { id: monthId } });
    if (!month || month.referenceDate.toISOString().slice(0, 7) !== data.date.slice(0, 7)) throw new Error("The dividend date must belong to its reporting month.");
    const rates = existing && existing.currency === data.currency && existing.occurredOn.toISOString().slice(0, 10) === data.date ? { usdRateBrl: existing.usdRateBrl, eurRateBrl: existing.eurRateBrl } : await cashReferenceRates(tx, data.date);
    const fxBrl = existing && existing.currency === data.currency && existing.occurredOn.toISOString().slice(0, 10) === data.date ? existing.fxBrl : data.currency === "BRL" ? new Prisma.Decimal(1) : data.currency === "USD" ? rates.usdRateBrl : rates.eurRateBrl;
    if (!fxBrl?.gt(0) || !rates.usdRateBrl?.gt(0) || !rates.eurRateBrl?.gt(0)) throw new Error("The payment date's exchange rates are unavailable.");
    let position = await tx.position.findFirst({ where: { portfolioMonthId: monthId, assetId: asset.id, accountId: first.position.accountId } });
    if (!position) position = await tx.position.create({ data: { userId: SCOPED_USER, portfolioMonthId: monthId, assetId: asset.id, accountId: first.position.accountId, quantity: 0, totalBrl: 0 } });
    const income = { positionId: position.id, kind: "INCOME" as const, occurredOn: new Date(data.date), quantity: "0", amountBrl: new Prisma.Decimal(data.amount).mul(fxBrl).toDecimalPlaces(2), unitPriceBrl: null, note: dividendNote(data.currency, data.amount, data.date, fxBrl.toFixed(), data.note) };
    const source = existing ? await tx.positionTransaction.update({ where: { id: existing.sourceTransactionId! }, data: income }) : await tx.positionTransaction.create({ data: { userId: SCOPED_USER, ...income } });
    const record = { kind: "DIVIDEND", occurredOn: new Date(data.date), scheduledOn: existing?.scheduledOn ?? new Date(declaredPaymentDay ?? data.date), currency: data.currency, amount: data.amount, fxBrl, ...rates, sourceTransactionId: source.id, assetId: asset.id, accountId: first.position.accountId };
    if (existing) await tx.cashMovement.update({ where: { id: existing.id }, data: record });
    else await tx.cashMovement.create({ data: { userId: SCOPED_USER, sourceKey: `dividend:${data.requestId}`, ...record } });
    replayCash((await readCashLedger(tx)).legs);
  });
}
export async function removeDividend(id: string, revision: string) {
  return withCashLock(async tx => {
    const row = await tx.cashMovement.findFirst({ where: { id, kind: "DIVIDEND" } });
    if (!row?.sourceTransactionId) throw new Error("This dividend is no longer available.");
    const source = await tx.positionTransaction.findFirst({ where: { id: row.sourceTransactionId } });
    if (!source || editableDividend(row, source.note)?.revision !== revision) throw new Error("This dividend changed. Refresh and try again.");
    await tx.cashMovement.delete({ where: { id } });
    await tx.positionTransaction.delete({ where: { id: source.id } });
    replayCash((await readCashLedger(tx)).legs);
  });
}
