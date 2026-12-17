import { currentUserId } from "@/lib/user-db";
import { dividendNotifications, type PendingDividendReceipt } from "../domain/dividend-notifications";
import { getDueDividendPayments } from "./upcoming-payments";
import type { PendingCashReceipt } from "./cash-receipts";
import { cache } from "react";
import { getUserDb } from "@/lib/user-db";
import { cashEnabled } from "./cash";
import { pendingCashReceipts } from "./cash-receipts";

export type CashNotification = PendingCashReceipt | PendingDividendReceipt;
/** Request-only cache: never share payment notifications across users. */
export const getCashNotifications = cache(async () => {
  const db = await getUserDb();
  if (!db || !await cashEnabled(db)) return [];
  const today = new Date().toISOString().slice(0, 10);
  const [bonds, due, confirmed, user] = await Promise.all([
    pendingCashReceipts(db, today), getDueDividendPayments(today),
    db.cashMovement.findMany({ where: { kind: "DIVIDEND" }, select: { sourceKey: true, assetId: true, occurredOn: true, scheduledOn: true } }), currentUserId(),
  ]);
  return [...bonds, ...dividendNotifications(due, user, confirmed, today)].sort((a,b) => a.scheduledOn.localeCompare(b.scheduledOn)) as CashNotification[];
});
