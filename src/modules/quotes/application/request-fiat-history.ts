import { cache } from "react";
import { getUserDb } from "@/lib/user-db";
import { readQuoteSeries } from "./month-quote-values";

/** One fresh read per authenticated render, not a persistent or cross-user cache.
 * Callers apply their existing date boundaries without downloading the same FX
 * history separately for cash, gains, the ledger and performance.
 */
export const readRequestFiatHistory = cache(async () => {
  const db = await getUserDb();
  if (!db) return [];
  return db.dailyQuote.findMany({
    where: { symbol: { in: ["USD", "EUR"] } },
    orderBy: { quoteDate: "asc" },
    select: { symbol: true, quoteDate: true, valueBrl: true, baseCurrency: true, provider: true, fetchedAt: true },
  });
});

/** Monthly overrides remain user-scoped and retain their original precedence. */
export const readRequestFiatMonthSeries = cache(async () => {
  const db = await getUserDb();
  return db ? readQuoteSeries(db, ["USD", "EUR"]) : [];
});
