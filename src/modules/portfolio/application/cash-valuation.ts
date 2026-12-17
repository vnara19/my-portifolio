import { getUserDb } from "@/lib/user-db";
import { cache } from "react";
import { datedObservationLookup } from "../domain/dated-observation-lookup";
import type { CashFx } from "../domain/cash-reporting";
import { getCashState, cashMovementLegs } from "./cash";
import { recordedBondAcquisition, recordedTradeAmounts } from "../domain/purchase-cost";
import { recordedCashReceiptBrl } from "../domain/cash-receipt-cost";
import { reportingFxSeries, tradeReportingFx } from "../domain/trade-reporting-fx";
import { Prisma } from "@/generated/prisma/client";

export const getCashFx = cache(async (): Promise<CashFx> => {
  const db = (await getUserDb())!;
  const rows = await db.dailyQuote.findMany({ where: { symbol: { in: ["USD", "EUR"] } }, orderBy: { quoteDate: "asc" }, select: { symbol: true, quoteDate: true, valueBrl: true, provider: true, fetchedAt: true } });
  const cash = await getCashState();
  const sources = cash?.sources ?? await db.positionTransaction.findMany();
  const sourceMap = new Map(sources.map(row => [row.id, row]));
  const movementMap = new Map((cash?.movements ?? []).flatMap(row => cashMovementLegs(row, 0).map(leg => [leg.id, row] as const)));
  for (const receipt of cash?.movements ?? []) if (receipt.sourceTransactionId) {
    const source = sourceMap.get(receipt.sourceTransactionId);
    if (source) sourceMap.set(`cash:${receipt.id}`, source);
  }
  const series = reportingFxSeries(rows);
  const lookups = Object.fromEntries(["USD", "EUR"].map(currency => [currency, datedObservationLookup(rows.filter(row => row.symbol === currency).map(row => ({ day: row.quoteDate.toISOString().slice(0, 10), rate: row.valueBrl.toNumber() })))]));
  return (currency, target, day, operation) => {
    if (currency === target) return 1;
    const movement = operation ? movementMap.get(operation.id) : null;
    if (movement?.usdRateBrl?.gt(0) && movement.eurRateBrl?.gt(0)) {
      const from = currency === "BRL" ? new Prisma.Decimal(1) : currency === "USD" ? movement.usdRateBrl : movement.eurRateBrl;
      const to = target === "BRL" ? new Prisma.Decimal(1) : target === "USD" ? movement.usdRateBrl : movement.eurRateBrl;
      return from.div(to).toNumber();
    }
    const source = operation ? sourceMap.get(operation.id) : null;
    if (source && operation && new Prisma.Decimal(operation.amount).abs().gt(0)) {
      const rate = tradeReportingFx(day, source.note, target, series);
      const paid = /^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(source.note ?? "")?.[1] ?? recordedTradeAmounts(source)?.amountBrl ?? recordedBondAcquisition(source)?.amountBrl ?? recordedCashReceiptBrl(source) ?? source.amountBrl;
      return rate ? new Prisma.Decimal(paid).div(rate.divisor).div(new Prisma.Decimal(operation.amount).abs()).toNumber() : null;
    }
    const from = currency === "BRL" ? 1 : lookups[currency](day)?.rate;
    const to = target === "BRL" ? 1 : lookups[target](day)?.rate;
    return from && to && from > 0 && to > 0 ? from / to : null;
  };
});
