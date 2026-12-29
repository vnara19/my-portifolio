"use client";
import {useIntlLocale} from "@/lib/i18n/formatters";
import { useT } from "@/lib/i18n/provider";

import { useCurrencySettings } from "./currency-settings-context";
import { useReportingCurrency } from "./reporting-currency-context";
import type { ReportingCurrency } from "../domain/reporting-preference";
import NumberFlow from "@number-flow/react";
import { KpiCard } from "@/components/product/kpi-card";
import type { OverviewData } from "../application/get-overview-data";
import type { OverviewPerformanceMetrics } from "../domain/overview-performance-metrics";
import { formatCurrency } from "../presentation/portfolio-format";
const percent=(value:number|null)=>value===null?"—":new Intl.NumberFormat("en-GB",{style:"percent",minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"}).format(value/100);
const money=(value:number|null,currency:ReportingCurrency="USD",signed=true)=>value===null?"—":formatCurrency(value,currency,signed);
export function OverviewKpis({overview,metrics}:{overview:OverviewData;metrics:OverviewPerformanceMetrics}){
 const tr = useT(),locale=useIntlLocale();

 const currency=useReportingCurrency();
 const total=overview.reporting.total,gains=overview.gains;
 const value=total[currency];
 const equivalents=useCurrencySettings().enabled.filter(code=>code!==currency);
 const reason=gains.issue==="historical-fx"?"Historical exchange rates are missing.":gains.issue==="ledger-mismatch"?"Transactions do not reconcile with current holdings.":"Complete purchase history is needed.";
 const annualizedReason = {
  "insufficient-data": "More dated cash flows and a terminal valuation are needed.",
  "no-solution": "No annualized return satisfies these cash flows.",
  "multiple-solutions": "The cash flows have multiple annualized returns.",
  unresolved: "The annualized return could not be determined reliably.",
  unique: "XIRR from dated whole-portfolio funding and value in the selected portfolio currency.",
 }[metrics.annualizedStatus];
 return <section aria-label={tr("Portfolio summary")} className="overview-summary grid auto-rows-fr gap-3 min-[520px]:grid-cols-2 min-[960px]:grid-cols-4 [&>article]:h-full [&>article]:py-3 [&>article]:min-h-[112px] [&>article]:min-w-0">
  <KpiCard compact valueClassName="text-xl" label={tr("Portfolio Value")} testId="portfolio-total" valueText={money(value,currency,false)} value={value===null?"—":<span className="inline-flex items-baseline gap-1.5"><NumberFlow value={value} format={{minimumFractionDigits:2,maximumFractionDigits:2}} locales={locale}/><span className="text-[11px] font-normal">{currency}</span></span>} detail={<span className="flex flex-wrap gap-x-3 gap-y-1 font-mono">{equivalents.map(code=><span key={code} data-currency={code}>{money(total[code],code,false)}</span>)}</span>}/>

  <GainCard label={tr("Unrealized Gain")} testId="unrealized-gain" value={gains.unrealizedUsd} percentage={gains.unrealizedPercent} percentageTitle="Unrealized return in the selected portfolio currency." detail={gains.unrealizedUsd===null?reason:<span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"><span>{tr("Last Day")}</span><span className="font-mono text-[13px] sm:text-sm">{money(metrics.dailyUsd,currency)}</span><span className="font-mono text-[11px] sm:text-xs">{percent(metrics.dailyPercent)}</span></span>}/>
  <GainCard label={tr("Realized Gain")} testId="realized-gain" value={gains.realizedUsd} percentage={gains.realizedPercent} percentageTitle="Realized return, including commissions, in the selected portfolio currency." detail={<span title={tr("Net dividends converted using the exchange rates captured on each payment date.")}>{tr("Total Dividends") + " "}<span className="font-mono">{money(overview.dividendsReceived,currency,false)}</span></span>}/>
  <GainCard label={tr("Total Gain")} testId="total-gain" value={gains.totalUsd} percentage={metrics.totalPercent}
   percentageTitle="Portfolio time-weighted return (TWR) in the selected portfolio currency. purchases and redemptions are not gains or losses."
   detail={gains.totalUsd===null?reason:<span className="block" title={annualizedReason}>{tr("Annualized Yield") + " "}<span className="font-mono">{percent(metrics.annualizedPercent)}</span>{metrics.annualizedStatus !== "unique" && <span className="sr-only"> {annualizedReason}</span>}</span>}/>

 </section>;
}
function GainCard({label,testId,value,percentage,percentageTitle,detail}:{label:string;testId:string;value:number|null;percentage?:number|null;percentageTitle:string;detail:React.ReactNode}){
 const tr = useT();

 const currency=useReportingCurrency();
 return <KpiCard compact label={tr(label)} testId={testId} tone={value===null||value===0?"neutral":value>0?"up":"down"} valueText={money(value,currency)} valueClassName="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xl" value={<><CompactMetricMoney value={value} currency={currency}/>{percentage!=null ? <span className="text-sm" title={tr(percentageTitle)} aria-label={tr("Portfolio return {0}", {"0": String(percent(percentage))})}>{percent(percentage)}</span> : null}</>} detail={detail}/>;
}

function CompactMetricMoney({value,currency}:{value:number|null;currency:ReportingCurrency}){
 const locale=useIntlLocale();
 return <span className="inline-flex items-baseline gap-1.5">{value===null?'—':new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'}).format(value)}{value!==null?<span className="text-[11px] font-normal">{currency}</span>:null}</span>;
}
