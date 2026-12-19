"use client";
import { useBenchmarkLabel } from "./benchmark-context";
import { useIntlLocale, useT } from "@/lib/i18n/provider";

import { useMemo, useState } from 'react';
import { quantitativeMetrics, QUANTITATIVE_PERIODS, type QuantitativePeriod } from '../domain/quantitative-metrics';
import type { MonthlyProfitability } from '../domain/overview-analytics';
import type { TwrObservation } from '../domain/time-weighted-return';
import type { Sp500Benchmark } from '@/modules/quotes/application/sp500-benchmark';
import { useReportingCurrency } from './reporting-currency-context';
import { RiskHelp } from './risk-help';

const definitions:Record<string,{name:string;help:string;percent:boolean;signed?:boolean}>={
 annualized:{name:'Annualized Returns',help:'Your average yearly growth rate, with deposits and withdrawals removed.',percent:true,signed:true},
 deviation:{name:'Standard Deviation',help:'How much returns usually swing up and down; a higher number means bigger swings.',percent:true},
 drawdown:{name:'Maximum Drawdown',help:'The biggest fall from a previous high during this period, measured using daily returns.',percent:true,signed:true},
 correlation:{name:'Stock Market Correlation',help:'How often your portfolio moves in the same direction as the market: near 1 means closely together, near 0 means little connection.',percent:false},
 beta:{name:'Beta',help:'How strongly your portfolio reacts to market moves: 1 is similar, above 1 means a stronger reaction.',percent:false},
 alpha:{name:'Alpha',help:'The yearly return above or below what your exposure to market risk would predict.',percent:true,signed:true},
 sharpe:{name:'Sharpe Ratio',help:'How much return above the risk-free rate you earned for the overall ups and downs taken; higher is better.',percent:false},
 sortino:{name:'Sortino Ratio',help:'Like Sharpe, but focuses on returns below the risk-free rate; higher is better.',percent:false},
 active:{name:'Active Return',help:'Your average yearly return minus the market’s average yearly return.',percent:true,signed:true},
 upside:{name:'Upside Capture',help:'How much of the market’s gains you captured in rising months: 100% means you matched those gains.',percent:true},
 downside:{name:'Downside Capture',help:'How much of the market’s losses you captured in falling months: below 100% means less loss, and a negative number means you gained.',percent:true},
 positive:{name:'Positive Months',help:'The share of completed months in which your investment return was above zero.',percent:true},
};
function MetricValue({value,definition}:{value:number|null;definition:typeof definitions[string]}){




 const intl = useIntlLocale();
 const normalized=value!==null&&Math.abs(value)<0.0000001?0:value;
 const tone=definition.signed&&normalized!==null?(normalized>0?'text-primary':normalized<0?'text-destructive':'text-muted-foreground'):'text-foreground';
 return <td className={`border-b border-border/50 px-2 py-3 text-right font-mono text-[10px] tabular-nums sm:px-3 sm:text-xs ${tone}`}>{normalized===null ? '—' : `${definition.signed&&normalized>0?'+':''}${normalized.toLocaleString(intl,{minimumFractionDigits:2,maximumFractionDigits:2})}${definition.percent?'%':''}`}</td>;
}
export function QuantitativeMetricsTable({rows,observations,benchmark,rate}:{rows:MonthlyProfitability[];observations:TwrObservation[];benchmark:Sp500Benchmark;rate:number|null}){
 const tr = useT();
 const benchmarkLabel=useBenchmarkLabel();

 const currency=useReportingCurrency();
 const [period,setPeriod]=useState<QuantitativePeriod>('All');
 const result=useMemo(()=>quantitativeMetrics(rows,observations,benchmark.points,rate,period),[rows,observations,benchmark.points,rate,period]);
 return <section className="premium-panel mt-6 min-w-0 rounded-[24px] p-5 sm:p-7" aria-label={tr("Quantitative Metrics")}>
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Quantitative Metrics")}</h2><RiskHelp name={tr("Quantitative Metrics")}>{tr("Summarizes your portfolio’s growth and risk.")}</RiskHelp></div><div className="flex flex-wrap gap-1 rounded-xl border border-border p-1" role="group" aria-label={tr("Quantitative metrics period")}>{QUANTITATIVE_PERIODS.map(option=><button type="button" key={option} aria-pressed={option===period} onClick={()=>setPeriod(option)} className={`rounded-lg px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary ${period === option ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}>{tr(option)}</button>)}</div></div>
  <p className="mt-2 text-xs leading-5 text-muted-foreground">{tr("TWR ·") + " "}{currency}</p>
  <div className="mt-5 max-w-full overflow-x-auto rounded-xl border border-border" role="region" aria-label={tr("Quantitative metrics comparison table")} tabIndex={0}>
   <table className="w-full min-w-[280px] table-fixed border-collapse"><colgroup><col className="w-[48%]"/><col className="w-[26%]"/><col className="w-[26%]"/></colgroup><caption className="sr-only">{tr("Completed monthly returns for both series. Annualized risk ratios and volatility. Daily maximum drawdown. A dash means insufficient history or an undefined metric.")}</caption>
    <thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="px-2 py-3 text-left text-[11px] font-medium sm:px-3 sm:text-xs">{tr("Metric")}</th><th scope="col" className="px-2 py-3 text-right text-[11px] font-medium sm:px-3 sm:text-xs">{tr("My Portfolio")}</th><th scope="col" className="px-2 py-3 text-right text-[11px] font-medium sm:px-3 sm:text-xs">{tr(benchmarkLabel)}</th></tr></thead>
    <tbody>{result.metrics.filter(metric=>!['beta','sharpe','sortino'].includes(metric.key)).map(metric=>{const definition=definitions[metric.key];return <tr key={metric.key}><th scope="row" className="border-b border-border/50 px-2 py-2 text-left text-[11px] font-medium sm:px-3 sm:text-xs"><div className="flex items-center gap-1.5 sm:gap-2"><span className="min-w-0 break-words">{tr(definition.name)}</span><RiskHelp name={tr(definition.name)}>{tr(definition.help)}</RiskHelp></div></th><MetricValue value={metric.portfolio} definition={definition}/><MetricValue value={metric.benchmark} definition={definition}/></tr>;})}</tbody>
   </table>
  </div>
 </section>;
}
