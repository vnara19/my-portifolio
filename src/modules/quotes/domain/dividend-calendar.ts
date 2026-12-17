import { z } from "zod";
export type DeclaredDividend = { id: string; exDate: string; paymentDate: string; amount: string; currency: string; special: boolean };
export type DividendCalendar = { source: string; retrievedAt: string; yieldPercent: number | null; dividends: DeclaredDividend[] };
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value);
const payment = z.object({ id: z.union([z.string(), z.number()]), exDate: day, payDate: day, amount: z.number().positive().finite(), currency: z.string().regex(/^[A-Z]{3}$/), forecast: z.literal(false), special: z.boolean().optional() });
/** Parse public hydration JSON as data only. Never execute provider JavaScript. */
export function parseDivvyDividendPage(html: string, isin: string, retrievedAt: string): DividendCalendar | null {
  const match = /window\.__REACT_QUERY_STATE__\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)/.exec(html);
  if (!match) return null;
  let state: unknown; try { state = JSON.parse(JSON.parse(match[1])); } catch { return null; }
  const root = z.object({ queries: z.array(z.object({ state: z.object({ data: z.unknown() }) }).passthrough()) }).safeParse(state);
  if (!root.success) return null;
  for (const query of root.data.queries) {
    const parsed = z.object({ isin: z.literal(isin), dividends: z.array(z.unknown()).max(10000), dividendYield: z.number().nonnegative().finite().nullable().optional() }).safeParse(query.state.data);
    if (!parsed.success) continue;
    const dividends = parsed.data.dividends.flatMap(value => { const row = payment.safeParse(value); return row.success && row.data.payDate >= row.data.exDate ? [{ id: String(row.data.id), exDate: row.data.exDate, paymentDate: row.data.payDate, amount: String(row.data.amount), currency: row.data.currency, special: row.data.special ?? false }] : []; });
    const ids = new Set<string>();
    return { source: `https://divvydiary.com/en/${isin}`, retrievedAt, yieldPercent: parsed.data.dividendYield === undefined || parsed.data.dividendYield === null ? null : parsed.data.dividendYield * 100, dividends: dividends.filter(row => !ids.has(row.id) && Boolean(ids.add(row.id))) };
  }
  return null;
}
function usDay(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const result = match ? `${match[3]}-${match[1]}-${match[2]}` : "";
  return day.safeParse(result).success ? result : null;
}
/** Nasdaq rows carry a declared cash amount, not the annualized dividend header. */
export function parseNasdaqDividends(payload: unknown, symbol: string, retrievedAt: string): DividendCalendar | null {
  const parsed = z.object({ data: z.object({ yield: z.string().nullable().optional(), dividends: z.object({ rows: z.array(z.object({ exOrEffDate: z.string(), paymentDate: z.string(), amount: z.string(), type: z.string(), currency: z.string().optional() }).passthrough()).nullable() }).nullable() }).nullable() }).safeParse(payload);
  if (!parsed.success || !parsed.data.data?.dividends?.rows) return null;
  const data = parsed.data.data, yieldValue = /^(\d+(?:\.\d+)?)%$/.exec(data.yield ?? "");
  return { source: `https://www.nasdaq.com/market-activity/stocks/${encodeURIComponent(symbol.toLowerCase())}/dividend-history`, retrievedAt, yieldPercent: yieldValue ? Number(yieldValue[1]) : null, dividends: data.dividends!.rows!.flatMap(row => {
    const exDate = usDay(row.exOrEffDate), paymentDate = usDay(row.paymentDate), amount = /^\$(\d+(?:\.\d+)?)$/.exec(row.amount);
    if (!exDate || !paymentDate || paymentDate < exDate || !amount || Number(amount[1]) <= 0 || row.type !== "Cash" || row.currency && row.currency !== "USD") return [];
    return [{ id: `${symbol}:${exDate}:${paymentDate}:${amount[1]}`, exDate, paymentDate, amount: amount[1], currency: "USD", special: false }];
  }) };
}

/** Resolve only an exact ticker/share class on a compatible exchange. Ambiguity is unavailable. */
export function parseDividendSearchIsin(html: string, listing: string, verifiedName?: string): string | null {
  const match = /window\.__REACT_QUERY_STATE__\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\)/.exec(html);
  if (!match) return null;
  let value: unknown; try { value = JSON.parse(JSON.parse(match[1])); } catch { return null; }
  const root = z.object({ queries: z.array(z.object({ state: z.object({ data: z.unknown() }) })) }).safeParse(value);
  if (!root.success) return null;
  const parts = listing.split("."), suffix = parts.length > 1 ? parts.at(-1)! : "US", ticker = parts.length > 1 ? parts.slice(0, -1).join(".") : listing;
  const exchanges: Record<string, string[]> = { US: ["XNAS", "XNYS", "ARCX", "BATS", "XASE"], SA: ["BVMF"], SAO: ["BVMF"], DE: ["XETR", "XFRA", "XSTU", "XMUN", "XBER", "XDUS"], F: ["XFRA", "XETR"], MU: ["XMUN", "XFRA"], SG: ["XSTU", "XFRA"], L: ["XLON"], PA: ["XPAR"], AS: ["XAMS"], MI: ["XMIL"], MC: ["XMAD"], SW: ["XSWX"], BR: ["XBRU"], LS: ["XLIS"], ST: ["XSTO"], HE: ["XHEL"], CO: ["XCSE"], OL: ["XOSL"], VI: ["XWBO"] };
  const allowed = exchanges[suffix]; if (!allowed) return null;
  const candidates = new Set<string>(), crossListings = new Set<string>();
  const normalized = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const european = new Set(Object.entries(exchanges).filter(([key]) => key !== "US" && key !== "SA" && key !== "SAO").flatMap(([, values]) => values));
  for (const query of root.data.queries) {
    const data = z.object({ symbols: z.array(z.object({ symbol: z.string(), name: z.string().optional(), isin: z.string().regex(/^[A-Z]{2}[A-Z0-9]{9}\d$/), exchange: z.string() }).passthrough()) }).safeParse(query.state.data);
    if (!data.success) continue;
    for (const row of data.data.symbols) if (row.symbol.toUpperCase().replace(/-/g, ".") === ticker.toUpperCase().replace(/-/g, ".")) {
      if (allowed.includes(row.exchange)) candidates.add(row.isin);
      if (verifiedName && suffix !== "US" && suffix !== "SA" && suffix !== "SAO" && european.has(row.exchange) && row.name && normalized(row.name) === normalized(verifiedName)) crossListings.add(row.isin);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : candidates.size === 0 && crossListings.size === 1 ? [...crossListings][0] : null;
}
