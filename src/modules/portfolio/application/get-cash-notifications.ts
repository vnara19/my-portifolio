import { cache } from "react";
import { getUserDb } from "@/lib/user-db";
import { cashEnabled } from "./cash";
import { pendingCashReceipts } from "./cash-receipts";

/** Request-only cache: never share payment notifications across users. */
export const getCashNotifications = cache(async () => {
  const db = await getUserDb();
  if (!db || !await cashEnabled(db)) return [];
  return pendingCashReceipts(db, new Date().toISOString().slice(0, 10));
});
