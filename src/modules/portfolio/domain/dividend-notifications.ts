import { createHash } from "node:crypto";
import { cashDecimal } from "./cash-ledger";
export type PendingDividendReceipt = { key: string; kind: "DIVIDEND"; assetId: string; name: string; scheduledOn: string; currency: string; expectedAmount: string; requestId: string };
export function dividendReceiptId(user: string, asset: string, identity: string, currency: string) {
  const hex = createHash("sha256").update(JSON.stringify([user, asset, identity, currency])).digest("hex");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-8${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
}
type DuePayment = { id?: string; assetId: string; name: string; day: string; currency: string; amount: string | null };
/** Group a payment's declared components; confirmed/manual receipts must not be suggested again. */
export function dividendNotifications(rows: DuePayment[], user: string, confirmed: { sourceKey: string | null; assetId: string | null; occurredOn: Date; scheduledOn?: Date | null }[], today: string): PendingDividendReceipt[] {
  const groups = new Map<string, { row: DuePayment; amount: ReturnType<typeof cashDecimal>; events: Set<string> }>();
  for (const row of rows) {
    if (!row.amount || row.day > today || !/^[A-Z]{3}$/.test(row.currency) || cashDecimal(row.amount).lte(0)) continue;
    const groupKey = JSON.stringify([row.assetId,row.day,row.currency]), group = groups.get(groupKey) ?? { row, amount: cashDecimal("0"), events: new Set<string>() };
    if (row.id && group.events.has(row.id)) continue;
    group.amount = group.amount.plus(row.amount); if (row.id) group.events.add(row.id);
    groups.set(groupKey,group);
  }
  return [...groups.values()].flatMap(({row,amount,events}) => {
    // Provider event IDs survive payment-date revisions. Date-only records retain the legacy fallback.
    const identity = events.size ? JSON.stringify([...events].sort()) : row.day;
    const requestId = dividendReceiptId(user,row.assetId,identity,row.currency), key = `dividend:${requestId}`;
    if (confirmed.some(receipt => receipt.sourceKey === key || receipt.assetId === row.assetId && (receipt.occurredOn.toISOString().slice(0,10) === row.day || receipt.scheduledOn?.toISOString().slice(0,10) === row.day))) return [];
    const expectedAmount = amount.toDecimalPlaces(20); if (expectedAmount.lte(0)) return [];
    return [{ key, kind: "DIVIDEND" as const, assetId: row.assetId, name: row.name, scheduledOn: row.day, currency: row.currency, expectedAmount: expectedAmount.toFixed(), requestId }];
  });
}
