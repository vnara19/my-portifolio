import { fetchReferenceFxHistory } from "@/modules/quotes/infrastructure/frankfurter";
import { datedFx } from "../domain/position-money";
import { getUserDb } from "@/lib/user-db";
import type { Sp500Benchmark } from "@/modules/quotes/application/sp500-benchmark";
import { benchmarkInReference } from "../domain/benchmark-reporting";
import type { ReportingCurrency } from "../domain/reporting-preference";

/** Index and portfolio returns must use the same dated currency before comparison. */
export async function getOverviewBenchmark(benchmark: Sp500Benchmark, from?: string, through?: string, currency: ReportingCurrency = "EUR"): Promise<Sp500Benchmark> {
  const unavailable = { points: [], source: `${benchmark.source} · ${currency} reference unavailable`, available: false };
  const db = await getUserDb();
  if (!db || !benchmark.available || !from || !through) return unavailable;
  const baseline = benchmark.points.filter(p => p.day <= from).at(-1);
  if (!baseline) return unavailable;
  const points = benchmark.points.filter(p => p.day >= baseline.day && p.day <= through);
  if (currency === "USD") return { points: benchmark.points.filter(point => point.day <= through), source: `${benchmark.source} · USD`, available: points.length > 0 };
  const rates = await db.dailyQuote.findMany({
    where: { symbol: { in: currency === "BRL" ? ["USD"] : ["USD", "EUR"] }, quoteDate: {
      gte: new Date(Date.parse(baseline.day) - 7 * 86400000), lte: new Date(through),
    } },
    orderBy: { quoteDate: "asc" }, select: { symbol: true, quoteDate: true, valueBrl: true, provider: true },
  });
  const fx = (symbol: string) => rates.filter(r => r.symbol === symbol).map(r => ({ day: r.quoteDate.toISOString().slice(0, 10), rate: r.valueBrl.toNumber(), provider: r.provider }));
  const [usd, eur] = [fx("USD"), fx("EUR")];
  // The funded baseline may precede stored trade FX; fetch both legs from ECB together.
  const needsBoundary = !datedFx(baseline.day, null, "USD", usd, new Map()) ||
    currency === "EUR" && !datedFx(baseline.day, null, "EUR", eur, new Map());
  if (needsBoundary) {
    try {
      const start = new Date(Date.parse(baseline.day) - 7 * 86400000).toISOString().slice(0, 10);
      const requested = currency === "EUR" ? ["USD", "EUR"] as const : ["USD"] as const;
      const loaded = await Promise.all(requested.map(code => fetchReferenceFxHistory(code, start, baseline.day)));
      requested.forEach((code, index) => {
        const observations = code === "USD" ? usd : eur;
        observations.push(...loaded[index].map(point => ({ day: point.day, rate: point.value, provider: "frankfurter-ecb" })));
        observations.sort((a, b) => a.day.localeCompare(b.day));
      });
    } catch { return unavailable; }
  }
  const converted = benchmarkInReference(points, currency, usd, eur);
  return converted?.length ? { points: converted, source: `${benchmark.source} · ${currency} reference with historical FX`, available: true } : unavailable;
}
