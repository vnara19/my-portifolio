import { unstable_cache } from "next/cache";
import { limitedBytes } from "@/lib/request-body";
import { parseDivvyDividendPage, parseNasdaqDividends, parseDividendSearchIsin } from "../domain/dividend-calendar";
import { fetchProvider } from "./http";
import { resolveEuropeanFundIsin } from "./fund-countries";
import { readYahooSummary } from "./yahoo-fund-sectors";
import { marketIdentity } from "@/modules/portfolio/domain/market-assets";
const headers = { "user-agent": "Mozilla/5.0 (compatible; my-portfolio/1.0)", accept: "text/html,application/json" };
async function publicBody(url: string) {
  const response = await fetchProvider(url, { headers, cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!response.ok) { await response.body?.cancel(); throw new Error("Dividend calendar unavailable."); }
  return new TextDecoder().decode(await limitedBytes(response.body, 3_000_000));
}
/** Public instrument data only. No account IDs, holdings or payment amounts enter cache keys. */
export async function readDividendCalendar(symbol: string, currency: string, isinHint: string | null) {
  if (!/^[A-Z0-9.^=-]{1,40}$/.test(symbol)) throw new Error("Unsupported security identifier.");
  let isin = (isinHint && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isinHint) ? isinHint : null) ?? (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(symbol) ? symbol : null);
  if (!isin) {
    try { isin = marketIdentity("eu-market", symbol, { name: null, currency: currency === "EUR" ? "EUR" : "USD", instrumentType: "ETF", exchange: null }).isin; } catch { /* No reviewed identity. */ }
  }
  if (!isin) {
    try {
      const page = await publicBody(`https://divvydiary.com/en/symbols?search=${encodeURIComponent(symbol.replace(/\.[A-Z]{1,3}$/, ""))}`);
      isin = parseDividendSearchIsin(page, symbol);
      if (!isin && symbol.includes("-")) {
        const alternate = symbol.replace(/\.[A-Z]{1,3}$/, "").replace(/-/g,".");
        isin = parseDividendSearchIsin(await publicBody(`https://divvydiary.com/en/symbols?search=${encodeURIComponent(alternate)}`), symbol);
      }
      if (!isin && symbol.includes(".") && !/\.SA(O)?$/.test(symbol)) {
        const metadata = await readYahooSummary(symbol, "assetProfile,quoteType");
        const identity = metadata?.quoteSummary?.result?.[0]?.quoteType;
        if (identity?.symbol === symbol && typeof identity.longName === "string") isin = parseDividendSearchIsin(page, symbol, identity.longName);
      }
    } catch { /* No exact public listing match. */ }
  }
  if (!isin && symbol.includes(".") && !/\.SA(O)?$/.test(symbol)) {
    try {
      const metadata = await readYahooSummary(symbol, "assetProfile,quoteType");
      const listing = metadata?.quoteSummary?.result?.[0]?.quoteType;
      if (listing?.symbol === symbol && listing.quoteType === "ETF") isin = await resolveEuropeanFundIsin({ symbol, kind: "fund", currency });
    } catch { /* An unresolved identity is unavailable, never guessed. */ }
  }
  if (isin) {
    try { const calendar = parseDivvyDividendPage(await publicBody(`https://divvydiary.com/en/${isin}`), isin, new Date().toISOString()); if (calendar) return calendar; } catch { /* Try independent listing coverage. */ }
  }
  if (currency === "USD" && /^[A-Z][A-Z0-9-]{0,14}$/.test(symbol)) {
    for (const assetClass of ["stocks", "etf"]) {
      try {
        const calendar = parseNasdaqDividends(JSON.parse(await publicBody(`https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/dividends?assetclass=${assetClass}`)), symbol, new Date().toISOString());
        if (calendar) return calendar;
      } catch { /* The other listing class may still provide declared events. */ }
    }
  }
  throw new Error("Declared dividend coverage is unavailable for this listing.");
}
export const getDividendCalendar = unstable_cache(readDividendCalendar, ["declared-dividend-calendar-v1"], { revalidate: 21600 });
