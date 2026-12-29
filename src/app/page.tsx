import { getReportingCurrency } from "@/modules/portfolio/application/reporting-preference";
import { getPortfolioLedger } from "@/modules/portfolio/application/get-portfolio-ledger";
import { getOverviewPerformance } from "@/modules/portfolio/application/get-overview-performance";
import { getPortfolioBenchmark } from "@/modules/quotes/application/portfolio-benchmark";
import { getOverviewBenchmark } from "@/modules/portfolio/application/get-overview-benchmark";
import { AppShell } from "@/components/product/app-shell";
import { getMonthContext } from "@/modules/portfolio/application/get-month-context";
import { getOverviewData } from "@/modules/portfolio/application/get-overview-data";
import { OverviewDashboard } from "@/modules/portfolio/ui/overview-dashboard";
import { returnBaselineDay } from "@/modules/portfolio/domain/time-weighted-return";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { mes } = await searchParams;
  const currency = await getReportingCurrency();
  const { months, selected } = await getMonthContext(mes);
  const [overview, ledger, benchmark] = await Promise.all([getOverviewData(selected?.referenceDate, currency), getPortfolioLedger(months), getPortfolioBenchmark()]);
  const performance = await getOverviewPerformance(overview, ledger, currency);
  const reportingBenchmark = await getOverviewBenchmark(benchmark, returnBaselineDay(performance), performance.at(-1)?.day, currency);

  return (
    <AppShell active="overview" months={months} selectedMonth={selected?.month ?? null} performance={selected?.month === months.at(-1)?.month ? performance : undefined}>
      <OverviewDashboard overview={overview} performance={performance} benchmark={reportingBenchmark} ledger={ledger} />
    </AppShell>
  );
}
