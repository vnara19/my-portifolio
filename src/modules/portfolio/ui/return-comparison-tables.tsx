"use client";
import { useBenchmarkLabel } from "./benchmark-context";
import { useT, useIntlLocale } from "@/lib/i18n/provider";

import { RiskHelp } from "./risk-help";
import { useMemo, useState } from 'react';
import type { TwrObservation } from '../domain/time-weighted-return';
import type { MonthlyProfitability } from '../domain/overview-analytics';
import type { Sp500Benchmark } from '@/modules/quotes/application/sp500-benchmark';
import { monthlyReturnYears, trailingReturns, type ReturnComparison } from '../domain/return-comparison';
import { useReportingCurrency } from './reporting-currency-context';

const panel='premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7';

const number=(value:number|null)=>value===null?'—':`${value>0?'+':''}${(Math.abs(value)<0.0000001?0:value).toFixed(2)}%`;
function ReturnCell({value,heat=false,title}:{value:number|null;heat?:boolean;title?:string}) {
 const tr = useT();

 const positive=value!==null&&value>0,negative=value!==null&&value<0;
 return <td title={tr(title)} className={`whitespace-nowrap border-b border-border/50 px-2 py-2 text-right font-mono text-xs tabular-nums ${positive ? 'text-primary' : negative ? 'text-destructive' : 'text-muted-foreground'} ${heat ? (positive ? 'bg-primary/[0.08]' : negative ? 'bg-destructive/[0.08]' : 'bg-muted/20') : ''}`}>{number(value)}</td>;
}
export function ReturnComparisonTables({observations,benchmark,rows,asOf}:{observations:TwrObservation[];benchmark:Sp500Benchmark;rows:MonthlyProfitability[];asOf:string}) {
 const tr = useT();
 const benchmarkLabel=useBenchmarkLabel();

 const locale=useIntlLocale();
 const months=Array.from({length:12},(_,month)=>new Intl.DateTimeFormat(locale,{month:"short",timeZone:"UTC"}).format(new Date(Date.UTC(2024,month,1))).replace(/\.$/,"").replace(/^./,letter=>letter.toLocaleUpperCase(locale)));
 const currency=useReportingCurrency();
 const [view,setView]=useState<keyof ReturnComparison>('portfolio');
 const trailing=useMemo(()=>trailingReturns(observations,benchmark.points,asOf),[observations,benchmark.points,asOf]);
 const years=useMemo(()=>monthlyReturnYears(rows),[rows]);
 const options=[{key:'portfolio',label:'Portfolio'},{key:'benchmark',label:'Benchmark'},{key:'difference',label:'Comparison'}] as const;
 return <>
  <section className={panel} aria-label={tr("Trailing Returns")}>
   <div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Trailing Returns")}</h2><RiskHelp name={tr("Trailing Returns")}>{tr("Compares returns over recent periods.")}</RiskHelp></div>
   <p className="mt-1 text-xs leading-5 text-muted-foreground">{tr("TWR ·") + " "}{currency}</p>
   <div className="mt-5 max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label={tr("Trailing returns comparison table")}>
    <table className="w-full min-w-[860px] border-collapse text-sm"><caption className="sr-only">{tr("Portfolio and benchmark total returns in") + " "}{currency}{tr(". Differences are percentage points. Multi-year returns are annualized.")}</caption>
     <thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="sticky left-0 z-10 w-28 min-w-28 whitespace-nowrap bg-card px-2 py-2 text-left text-xs font-medium">{tr("Period")}</th>{trailing.map(row=><th key={row.key} scope="col" className="min-w-16 whitespace-nowrap px-2 py-2 text-right text-xs font-medium">{tr(row.label)}</th>)}</tr></thead>
     <tbody>{options.map(option=><tr key={option.key}><th scope="row" className="sticky left-0 z-10 border-b border-border/50 bg-card px-2 py-2 text-left text-xs font-medium">{option.key==='portfolio' ? tr("My Portfolio") : option.key==='benchmark' ? tr(benchmarkLabel) : tr("Comparison")}</th>{trailing.map(row=><ReturnCell key={row.key} value={row[option.key]} heat title={tr("{0} to {1}{2}", {"0": String(row.from), "1": String(row.through), "2": String(row[option.key]===null?' · Insufficient history':'')})}/>)}</tr>)}</tbody>
    </table>
   </div>
  </section>
  <section className={panel} aria-label={tr("Monthly Returns")}>
   <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Monthly Returns")}</h2><RiskHelp name={tr("Monthly Returns")}>{tr("Shows returns for each month and year.")}</RiskHelp></div><div className="monthly-view-controls grid w-full grid-cols-3 gap-1 rounded-xl border border-border bg-card/70 p-1 sm:flex sm:w-auto sm:flex-wrap" role="group" aria-label={tr("Monthly returns view")}>{options.map(option=><button type="button" key={option.key} aria-pressed={view===option.key} onClick={()=>setView(option.key)} className={`rounded-lg px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary ${view === option.key ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}><span className="sm:hidden">{tr(option.key === "benchmark" ? "Reference" : option.key === "difference" ? "Comparison" : option.label)}</span><span className="hidden sm:inline">{tr(option.label)}</span></button>)}</div></div>
   <p className="mt-2 text-xs text-muted-foreground">{tr("TWR ·") + " "}{currency}</p>
   <div className="mt-5 max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label={tr("Monthly returns by year table")}>
    <table className="w-full min-w-[860px] border-collapse"><caption className="sr-only">{tr("Monthly and compounded annual returns. Current year is year to date; the inception year may be partial.")}</caption><thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="sticky left-0 z-10 bg-card px-2 py-2 text-left text-xs font-medium">{tr("Year")}</th><th scope="col" className="px-2 py-2 text-right text-xs font-medium">{tr("Year Return")}</th>{months.map(month=><th key={month} scope="col" className="px-2 py-2 text-right text-xs font-medium">{month}</th>)}</tr></thead>
    <tbody>{years.map(year=><tr key={year.year}><th scope="row" className="sticky left-0 z-10 border-b border-border/50 bg-card px-2 py-2 text-left text-xs font-medium">{year.year}</th><ReturnCell value={year.annual[view]} heat title={tr("Compounded return for the recorded part of this year; not the sum of monthly returns.")}/>{year.months.map(row=><ReturnCell key={row.month} value={row[view]} heat title={`${row.month}${row.portfolio!==null&&!row.complete?' · Partial period':''}`}/>)}</tr>)}</tbody></table>
   </div>
  </section>
 </>;
}
