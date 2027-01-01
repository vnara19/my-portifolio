import { cache } from "react";
import { getUserDb } from "@/lib/user-db";
import { readMonthQuoteValues, type MonthQuoteValue } from "@/modules/quotes/application/month-quote-values";
import { datedFx } from "../domain/position-money";

type ClosePoint = { symbol: string; quoteDate: Date; valueBrl: { toNumber(): number }; baseCurrency: string };

/** Confirmed closes also value a current month opened on a market holiday.
 * Equivalent page, holdings and gain reads share one request-local query.
 */
export function historicalClosingValues(referenceDate: Date, symbols: string[]) {
  return requestClosingValues(referenceDate.toISOString(), [...new Set(symbols)].sort().join("\n"));
}
const requestClosingValues = cache(async (reference: string, symbolKey: string) => {
  const referenceDate = new Date(reference), today = new Date(new Date().toISOString().slice(0, 10));
  const monthEnd = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() + 1, 0));
  const symbols = symbolKey ? symbolKey.split("\n") : [];
  if (referenceDate > today || !symbols.length) return new Map<string, number>();
  const end = monthEnd < today ? monthEnd : today;
  const db = await getUserDb();
  if (!db) return new Map<string, number>();
  const [quotes, current] = await Promise.all([
    db.dailyQuote.findMany({ where: { symbol: { in: [...new Set([...symbols, "USD", "EUR"])] }, quoteDate: { gte: new Date(end.getTime() - 14 * 86400000), lte: end } }, orderBy: { quoteDate: "asc" }, select: { symbol: true, quoteDate: true, valueBrl: true, baseCurrency: true } }),
    monthEnd >= today ? readMonthQuoteValues(db, referenceDate, symbols) : Promise.resolve(undefined),
  ]);
  return confirmedClosingValues(end, quotes, symbols, current);
});

/** Pure price selection; never replace an explicit current manual price or a newer live quote. */
export function confirmedClosingValues(end: Date, observations: ClosePoint[], symbols: string[], current?: Map<string, MonthQuoteValue>) {
  const quotes = observations.filter(q => q.quoteDate <= end).sort((a, b) => +a.quoteDate - +b.quoteDate);
  const day = end.toISOString().slice(0, 10), result = new Map<string, number>();
  const rates = (currency: string) => quotes.filter(q => q.symbol === currency).map(q => ({ day: q.quoteDate.toISOString().slice(0, 10), rate: q.valueBrl.toNumber() }));
  for (const symbol of symbols) {
    const quote = quotes.filter(q => q.symbol === symbol).at(-1);
    if (!quote || end.getTime() - quote.quoteDate.getTime() > 7 * 86400000) continue;
    const stored = current?.get(symbol);
    if (stored?.manual && stored.instrumentType !== "CARRIED") continue;
    if (stored?.quoteDate && stored.quoteDate > quote.quoteDate) continue;
    const native = quote.baseCurrency;
    if (native !== "BRL" && native !== "USD" && native !== "EUR") continue;
    const fx = rates(native);
    const observed = datedFx(quote.quoteDate.toISOString().slice(0, 10), null, native, fx, new Map());
    const closing = datedFx(day, null, native, fx, new Map());
    if (observed && closing) result.set(symbol, quote.valueBrl.toNumber() / observed.rate * closing.rate);
  }
  return result;
}
