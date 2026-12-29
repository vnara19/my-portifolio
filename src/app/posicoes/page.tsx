import { getServerT } from "@/lib/i18n/server";
import { getOverviewData } from "@/modules/portfolio/application/get-overview-data";
import { getCashPanel } from "@/modules/portfolio/application/get-cash-panel";
import { getDividendAssets } from "@/modules/portfolio/application/dividends";
import { getOverviewPerformance } from "@/modules/portfolio/application/get-overview-performance";
import { overviewPerformanceMetrics } from "@/modules/portfolio/domain/overview-performance-metrics";
import { getReportingCurrency } from "@/modules/portfolio/application/reporting-preference";
import {getPositionColumns} from "@/modules/portfolio/application/get-position-columns";
import { getHoldingsAnalytics } from "@/modules/portfolio/application/get-holdings-analytics";
import { getPortfolioLedger } from "@/modules/portfolio/application/get-portfolio-ledger";
import type { Metadata } from "next";

import { AppShell } from "@/components/product/app-shell";
import { getEditingCatalog } from "@/modules/portfolio/application/get-editing-catalog";
import { getMonthContext } from "@/modules/portfolio/application/get-month-context";
import { getMonthPositions } from "@/modules/portfolio/application/get-month-positions";
import { PositionsWorkspace } from "@/modules/portfolio/ui/positions-workspace";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> { const tr=await getServerT(); return {
  title: tr("Positions"),
}; }

export default async function PositionsPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
  const { mes } = await searchParams;
  const currency = await getReportingCurrency();
  const context = getMonthContext(mes);
  const [{ months, selected }, month, catalog, savedColumns] = await Promise.all([
    context,
    context.then(({ selected }) => getMonthPositions(selected?.referenceDate)),
    getEditingCatalog(),
    getPositionColumns(),
  ]);

  const ledger = month ? await getPortfolioLedger(months) : null;

  const [holdings, overview] = await Promise.all([
    month ? getHoldingsAnalytics(month, ledger, currency) : null,
    month ? getOverviewData(month.referenceDate, currency) : null,
  ]);
  if(ledger&&month&&holdings){
    const exchanges=new Map(month.positions.map(p=>[p.assetId,holdings.data[p.id]?.exchange??null]));
    for(const entries of [ledger.transactions,ledger.originals,ledger.editEntries])for(const entry of entries)entry.listingExchange=entry.assetId?exchanges.get(entry.assetId)??null:null;
  }
  const performance = overview ? await getOverviewPerformance(overview, ledger, currency) : [];
  const monthKey = month?.referenceDate.toISOString().slice(0, 7);
  const asOf = overview?.history.find(point => point.month === monthKey)?.day ?? `${monthKey}-31`;
  const metrics = overviewPerformanceMetrics(performance, asOf);
  const summary = overview ? { currency, value: overview.reporting.total[currency], daily: metrics.dailyUsd, dailyPercent: metrics.dailyPercent, totalGain: overview.gains.totalUsd } : null;
  const cash = await getCashPanel(month?.referenceDay);
  const cashHistory = month?.referenceDay && month.referenceDay !== new Date().toISOString().slice(0, 10) ? await getCashPanel() : cash;
  const dividendAssets = await getDividendAssets();

  return (
    <AppShell active="positions" performance={selected?.month===months.at(-1)?.month?performance:undefined} months={months} selectedMonth={selected?.month ?? null}>
      <PositionsWorkspace dividendAssets={dividendAssets} cashHistory={cashHistory} cash={cash} summary={summary} initialColumns={savedColumns} month={month && holdings ? {...month,positions:holdings.positions} : month} catalog={catalog} ledger={ledger} analytics={holdings?.data} />
    </AppShell>
  );
}
