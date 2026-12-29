import { currentPortfolioId } from "@/lib/user-db";
import { cache } from "react";
import { getUserDb, currentUserId } from "@/lib/user-db";
import { parseBenchmark, requireBenchmarkCurrency, type BenchmarkId } from "../domain/benchmark";
export const getBenchmarkPreference = cache(async (): Promise<BenchmarkId> => {
  const db = await getUserDb();
  if (!db) return "SP500";
  const user = await db.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(), userId:await currentUserId() }, select: { benchmark: true } });
  return parseBenchmark(user.benchmark) ?? "SP500";
});
export async function changeBenchmark(value: unknown) {
  const benchmark = parseBenchmark(value);
  if (!benchmark) throw new Error("Choose S&P 500, CDI or US Dollar.");
  const db = (await getUserDb())!, id = await currentUserId();
  await db.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}), hashtext(${"portfolio-edits"}))`;
    const user = await tx.portfolio.findFirstOrThrow({ where: { id:await currentPortfolioId(), userId:id }, select: { enabledCurrencies: true } });
    requireBenchmarkCurrency(benchmark, user.enabledCurrencies);
    await tx.portfolio.update({ where: { id:await currentPortfolioId(), userId:id }, data: { benchmark } });
  });
}
