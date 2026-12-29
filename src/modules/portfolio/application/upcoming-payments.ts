import {paymentWindowEnd,isUpcomingPayment} from '../domain/payment-window';
import { dividendCoverageApplies } from "../domain/dividend-eligibility";
import { cache } from "react";
import { getUserDb } from "@/lib/user-db";
import { Prisma } from "@/generated/prisma/client";
import { pendingCashReceipts } from "./cash-receipts";
import { getDividendAssets } from "./dividends";
import { getDividendCalendar } from "@/modules/quotes/infrastructure/dividend-calendar";
import { fixedIncomeCashLabel } from "../domain/cash-funding-note";
export type UpcomingPayment = { id: string; kind: "DIVIDEND" | "COUPON" | "REDEMPTION"; assetId: string; name: string; symbol: string; assetType: string | null; quoteSymbol: string | null; day: string; currency: string; amount: string | null; perShare: string | null; yieldPercent: number | null; source: string | null };
export type UpcomingPayments = { rows: UpcomingPayment[]; unavailable: number; coverage: { name: string; status: "covered" | "unavailable" | "not-applicable"; announced?: number }[] };
const paymentSnapshot = cache(async (asOf: string, calendarReader: typeof getDividendCalendar): Promise<UpcomingPayments> => {
  const db = (await getUserDb())!;
  const through = paymentWindowEnd(asOf);
  const [pending, assets, sources, held] = await Promise.all([
    pendingCashReceipts(db, through), getDividendAssets(),
    db.positionTransaction.findMany({ where: { occurredOn: { lte: new Date(asOf) } }, select: { occurredOn: true, kind: true, quantity: true, amountBrl: true, position: { select: { assetId: true } } } }),
    db.asset.findMany({ select: { id: true, name: true, ticker: true, quoteSymbol: true, assetType: true, maturityDate: true } }),
  ]);
  const rows: UpcomingPayment[] = pending.filter(row => row.scheduledOn > asOf && row.scheduledOn <= through).map(row => {
    const asset = held.find(asset => asset.id === row.assetId)!;
    return { id: row.key, kind: row.kind, assetId: row.assetId, name: fixedIncomeCashLabel(asset), symbol: asset.ticker ?? asset.name, assetType: asset.assetType, quoteSymbol: asset.quoteSymbol, day: row.scheduledOn, currency: row.currency, amount: row.kind === "REDEMPTION" && row.currency === "BRL" ? null : row.expectedAmount, perShare: null, yieldPercent: null, source: null };
  });
  const book = await db.cashBook.findFirst({ select: { createdAt: true } });
  const receiptsStart = ["2026-12-17", book?.createdAt.toISOString().slice(0, 10) ?? asOf].sort().at(-1)!;
  let unavailable = 0;
  const coverage: UpcomingPayments["coverage"] = [];
  // Three workers bound provider concurrency; public snapshots are cached for six hours.
  const queue = assets.filter(dividendCoverageApplies);
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
    for (let asset = queue.shift(); asset; asset = queue.shift()) {
      const currentlyHeld = sources.filter(row => row.position.assetId === asset!.id).reduce((sum,row) => sum.plus(row.kind === "WITHDRAWAL" || row.amountBrl.lt(0) ? row.quantity.neg() : row.quantity), new Prisma.Decimal(0)).gt(0);
      if (!asset.quoteSymbol) { if (currentlyHeld) { unavailable++; coverage.push({ name: asset.name, status: "unavailable" }); } continue; }
      try {
        const calendar = await calendarReader(asset.quoteSymbol, asset.currency, null);
        const retrieved = Date.parse(calendar.retrievedAt);
        if (!Number.isFinite(retrieved) || Date.now()-retrieved > 24*60*60*1000) throw new Error("Dividend calendar is stale.");
        if (currentlyHeld && (calendar.dividends.length > 0 || (calendar.yieldPercent ?? 0) > 0)) coverage.push({ name: asset.name, status: "covered", announced: calendar.dividends.filter(row => row.paymentDate > asOf && row.paymentDate <= through).length });
        for (const payment of calendar.dividends.filter(row => row.paymentDate >= receiptsStart && row.paymentDate <= through)) {
          const units = sources.filter(row => row.position.assetId === asset.id && row.occurredOn.toISOString().slice(0, 10) < payment.exDate).reduce((sum, row) => sum.plus(row.kind === "WITHDRAWAL" || row.amountBrl.lt(0) ? row.quantity.neg() : row.quantity), new Prisma.Decimal(0));
          if (units.lte(0)) continue;
          rows.push({ id: `dividend:${asset.id}:${payment.id}`, kind: "DIVIDEND", assetId: asset.id, name: asset.name, symbol: asset.symbol, assetType: asset.assetType, quoteSymbol: asset.quoteSymbol, day: payment.paymentDate, currency: payment.currency, amount: units.mul(payment.amount).toFixed(), perShare: payment.amount, yieldPercent: calendar.yieldPercent, source: calendar.source });
        }
      } catch { if (currentlyHeld) { unavailable++; coverage.push({ name: asset.name, status: "unavailable" }); } }
    }
  }));
  return { rows: rows.sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id)), unavailable, coverage: coverage.sort((a, b) => a.name.localeCompare(b.name)) };
});
export async function getUpcomingPayments(asOf: string, calendarReader: typeof getDividendCalendar = getDividendCalendar): Promise<UpcomingPayments> {
  const data = await paymentSnapshot(asOf, calendarReader);
  return { ...data, rows: data.rows.filter(row => isUpcomingPayment(row.day,asOf)) };
}
export async function getDueDividendPayments(asOf: string, calendarReader: typeof getDividendCalendar = getDividendCalendar) {
  return (await paymentSnapshot(asOf, calendarReader)).rows.filter(row => row.kind === "DIVIDEND" && row.day <= asOf);
}
