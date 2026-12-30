import {overviewAssetLabel} from "../presentation/position-display";
import {getCashState} from "../application/cash";
import {HoldingsPerformance} from "./holdings-performance";
import {UpcomingPaymentsSection} from "./upcoming-payments-section";
import type {DividendPayment} from "../domain/dividends";
import {getReportingCurrency} from '../application/reporting-preference';
import {getMonthlyFunding} from '../application/get-monthly-funding';
import {MonthlyFundingPanel} from './monthly-funding-panel';
import { getServerT } from "@/lib/i18n/server";
import { Suspense } from "react";
import type { PortfolioLedger } from "../application/get-portfolio-ledger";
import { DailyMoversSection } from "./daily-movers-section";
import { overviewPerformanceMetrics } from "../domain/overview-performance-metrics";
import type { TwrObservation } from "../domain/time-weighted-return";
import type { Sp500Benchmark } from "@/modules/quotes/application/sp500-benchmark";
import type { OverviewData } from "@/modules/portfolio/application/get-overview-data";
import { toMonthParam } from "@/modules/portfolio/presentation/reference-month";
import { PortfolioDistributionPanel } from "./portfolio-distribution";
import { EmptyPortfolio } from "@/modules/portfolio/ui/empty-portfolio";
import { OverviewKpis } from "@/modules/portfolio/ui/overview-kpis";
import { PortfolioEvolutionChart } from "@/modules/portfolio/ui/portfolio-evolution-chart";

export async function OverviewDashboard({ overview, performance, benchmark, ledger }: { overview: OverviewData | null;performance: TwrObservation[]; benchmark: Sp500Benchmark; ledger:PortfolioLedger|null; }) {
 const tr = await getServerT(),currency=await getReportingCurrency();

  if (!overview) {
    return <EmptyPortfolio />;
  }

  const monthParam = toMonthParam(overview.referenceDate);
  const asOf = overview.history.find(p=>p.month===monthParam)?.day??`${monthParam}-31`;
  const referenceMetrics = overviewPerformanceMetrics(performance, asOf);
  const dailyContent=DailyMoversSection({referenceDate:overview.referenceDate,ledger,labels:Object.fromEntries(overview.distribution.assets.map(asset=>[asset.key,asset.label]))});

  return (
    <div className="relative mx-auto w-full max-w-[1472px] px-5 py-5 sm:px-7 sm:py-6 xl:px-12">
      <div className="ambient-glow pointer-events-none absolute top-0 right-0 -z-10 h-[460px] w-[460px]" />

      <header className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">{tr("Overview")}</p>
          <h1 className="mt-1 text-xl font-semibold tracking-[-0.04em] sm:text-2xl">{tr("Portfolio Overview")}</h1>
        </div>
      </header>

      <div className="mt-4">
        <OverviewKpis overview={overview} metrics={referenceMetrics} />
      </div>


      <section
        id="evolucao"
        className="premium-panel mt-6 rounded-[24px] p-3 sm:p-7"
        aria-labelledby="evolution-title"
      >
        <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
          <h2 id="evolution-title" className="text-base font-semibold tracking-[-0.025em]">{tr("Portfolio Change")}</h2>
        </div>

        <div className="mt-2">
          <PortfolioEvolutionChart
            eurUsd={1}
            observations={performance}
            returnObservations={performance}
            benchmark={benchmark}
            history={overview.history}
            selectedMonth={monthParam}
            classLabels={overview.classLabels}
            currencyLabels={overview.currencyLabels}
          />
        </div>
      </section>


      <MonthlyFundingPanel months={await getMonthlyFunding(asOf,currency)} currency={currency} asOf={asOf}/>
      <PortfolioDistributionPanel data={overview.distribution} asOf={asOf} />
      <Suspense fallback={<p role="status" className="mt-6 text-sm text-muted-foreground">{tr("Loading daily performance…")}</p>}>{dailyContent}</Suspense>
      <Suspense fallback={<p role="status" className="mt-6 text-sm text-muted-foreground">{tr("Loading payments…")}</p>}><UpcomingPaymentsSection asOf={new Date().toISOString().slice(0,10)}/></Suspense>
      <Suspense fallback={null}><OverviewHoldingsPerformance overview={overview} asOf={asOf} labels={Object.fromEntries((ledger?.originals??[]).filter(row=>row.assetId).map(row=>[row.assetId!,overviewAssetLabel(row.assetName??"Asset",row.ticker??null)]))}/></Suspense>
    </div>
  );
}

async function OverviewHoldingsPerformance({overview,asOf,labels}:{overview:OverviewData;asOf:string;labels:Record<string,string>}){
 const cash=await getCashState();
 const dividendPayments:(DividendPayment & {assetId:string|null})[]=cash?.movements.filter(row=>row.kind==="DIVIDEND").map(row=>({assetId:row.assetId,kind:row.kind,day:row.occurredOn.toISOString().slice(0,10),currency:row.currency as DividendPayment["currency"],amount:row.amount.toFixed(),fxBrl:row.fxBrl.toFixed(),usdRateBrl:row.usdRateBrl?.toFixed()??null,eurRateBrl:row.eurRateBrl?.toFixed()??null}))??[];
 return <HoldingsPerformance overview={overview} asOf={asOf} labels={labels} dividendPayments={dividendPayments}/>;
}
