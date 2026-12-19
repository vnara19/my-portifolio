export const BENCHMARKS = ["SP500", "CDI", "USD"] as const;
export type BenchmarkId = typeof BENCHMARKS[number];
export const BENCHMARK_LABELS: Record<BenchmarkId, string> = { SP500: "S&P 500", CDI: "CDI", USD: "US Dollar" };
export const parseBenchmark = (value: unknown): BenchmarkId | null => BENCHMARKS.find(id => id === value) ?? null;
export function requireBenchmarkCurrency(id: BenchmarkId, enabled: readonly string[]) {
  if (id === "CDI" && !enabled.includes("BRL")) throw new Error("Enable BRL before selecting CDI as the benchmark.");
}
