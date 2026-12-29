import {getMonthlyFunding} from '@/modules/portfolio/application/get-monthly-funding';
import {MonthlyFundingPanel} from '@/modules/portfolio/ui/monthly-funding-panel';
import { getServerT } from "@/lib/i18n/server";
import type { DividendPayment } from "@/modules/portfolio/domain/dividends";
import { Suspense } from "react";
import { UpcomingPaymentsSection } from "@/modules/portfolio/ui/upcoming-payments-section";
import { getCashState } from "@/modules/portfolio/application/cash";
import { getCashFx } from "@/modules/portfolio/application/cash-valuation";
import { cashHistorySeries } from "@/modules/portfolio/domain/cash-history-series";
import { assetDrawdowns } from "@/modules/portfolio/domain/asset-drawdown";
import { assetRiskReturns } from "@/modules/portfolio/domain/asset-risk-return";
import { getReportingCurrency } from "@/modules/portfolio/application/reporting-preference";
import type { Metadata } from "next";
import { OverviewAnalytics } from "@/modules/portfolio/ui/overview-analytics";
import { EmptyPortfolio } from "@/modules/portfolio/ui/empty-portfolio";
import { overviewAssetLabel } from "@/modules/portfolio/presentation/position-display";
import { getRiskFreeRate } from "@/modules/portfolio/application/risk-free-rate";
import { getPortfolioLedger } from "@/modules/portfolio/application/get-portfolio-ledger";
import { getOverviewPerformanceWithAssets } from "@/modules/portfolio/application/get-overview-performance";
import { getPortfolioBenchmark } from "@/modules/quotes/application/portfolio-benchmark";
import { getOverviewBenchmark } from "@/modules/portfolio/application/get-overview-benchmark";
import { AppShell } from "@/components/product/app-shell";
import { getMonthContext } from "@/modules/portfolio/application/get-month-context";
import { getOverviewData } from "@/modules/portfolio/application/get-overview-data";
import { returnBaselineDay } from "@/modules/portfolio/domain/time-weighted-return";

export async function generateMetadata(): Promise<Metadata> { const tr=await getServerT(); return { title: tr("Analysis") }; }

export const dynamic = "force-dynamic";

export default async function AnalysisPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>;
}) {
 const tr = await getServerT();

  const { mes } = await searchParams;
  const currency = await getReportingCurrency();
  const { months, selected } = await getMonthContext(mes);
  const [overview, ledger, benchmark] = await Promise.all([getOverviewData(selected?.referenceDate, currency), getPortfolioLedger(months), getPortfolioBenchmark()]);
  const [histories, riskFreeRate] = await Promise.all([
    getOverviewPerformanceWithAssets(overview, ledger, currency),
    getRiskFreeRate(),
  ]);
  const performance=histories.portfolio;
  const reportingBenchmark = await getOverviewBenchmark(benchmark, returnBaselineDay(performance), performance.at(-1)?.day, currency);

  const asOf = overview?.history.find(p=>p.month===(selected?.month??""))?.day??performance.at(-1)?.day??overview?.referenceDate.toISOString().slice(0,10)??"";
  const [cashState, cashFx] = await Promise.all([getCashState(), getCashFx()]);
  const cashHistory = cashState ? cashHistorySeries(cashState.legs, asOf, currency, cashFx) : [];
  const dividendPayments: DividendPayment[] = cashState?.movements.filter(row=>row.kind === "DIVIDEND").map(row=>({kind:row.kind,day:row.occurredOn.toISOString().slice(0,10),currency:row.currency as DividendPayment["currency"],amount:row.amount.toFixed(),fxBrl:row.fxBrl.toFixed(),usdRateBrl:row.usdRateBrl?.toFixed() ?? null,eurRateBrl:row.eurRateBrl?.toFixed() ?? null})) ?? [];
  const observations = performance.filter(p=>p.day<=asOf);

  const labels=Object.fromEntries((ledger?.originals??[]).filter(t=>t.assetId).map(t=>[t.assetId!,overviewAssetLabel(t.assetName??"Asset",t.ticker??null)]));
  const heldHistories=(overview?.holdingResults??[]).filter(asset=>!asset.sold).map(asset=>({id:asset.assetId,name:overview?.distribution.assets.find(row=>row.key===asset.assetId)?.label??labels[asset.assetId]??asset.name,observations:histories.assets[asset.assetId]??[]}));
  const assetRisks=assetRiskReturns(heldHistories,reportingBenchmark.points,asOf);
  const drawdownAssets=assetDrawdowns(heldHistories,assetRisks,asOf);

  const funding=asOf?await getMonthlyFunding(asOf,currency):[];
  return (
    <AppShell active="analysis" months={months} selectedMonth={selected?.month ?? null} performance={selected?.month === months.at(-1)?.month ? performance : undefined}>
      {overview ? <div className="relative mx-auto w-full max-w-[1472px] px-5 py-5 sm:px-7 sm:py-6 xl:px-12"><header className="border-b border-border/70 pb-4"><p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">{tr("Analysis")}</p><h1 className="mt-1 text-xl font-semibold tracking-[-0.04em] sm:text-2xl">{tr("Portfolio Analysis")}</h1></header><OverviewAnalytics dividendPayments={dividendPayments} cashHistory={cashHistory} assetRisks={assetRisks} drawdownAssets={drawdownAssets} overview={overview} observations={observations} usd={observations} benchmark={reportingBenchmark} rate={riskFreeRate} labels={labels} asOf={asOf}/><Suspense fallback={<section className="premium-panel mt-6 rounded-[24px] p-5 sm:p-7"><h2 className="text-base font-semibold">{tr("Upcoming Payments")}</h2><p role="status" className="mt-4 text-xs text-muted-foreground">{tr("Loading payments…")}</p></section>}><UpcomingPaymentsSection asOf={new Date().toISOString().slice(0,10)}/></Suspense><MonthlyFundingPanel months={funding} currency={currency} asOf={asOf}/></div> : <EmptyPortfolio /> }
    </AppShell>
  );
}
