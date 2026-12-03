"use client";
import { useMemo, useState } from 'react';
import type { TwrObservation } from '../domain/time-weighted-return';
import type { MonthlyProfitability } from '../domain/overview-analytics';
import type { Sp500Benchmark } from '@/modules/quotes/application/sp500-benchmark';
import { monthlyReturnYears, trailingReturns, PORTFOLIO_BENCHMARK_LABEL, type ReturnComparison } from '../domain/return-comparison';
import { useReportingCurrency } from './reporting-currency-context';

const panel='premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7';
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const number=(value:number|null,pp=false)=>value===null?'—':`${value>0?'+':''}${(Math.abs(value)<0.0000001?0:value).toFixed(2)}${pp?' pp':'%'}`;
function ReturnCell({value,difference=false,heat=false,title}:{value:number|null;difference?:boolean;heat?:boolean;title?:string}) {
 const positive=value!==null&&value>0,negative=value!==null&&value<0;
 return <td title={title} className={`whitespace-nowrap border-b border-border/50 px-3 py-3 text-right font-mono text-xs tabular-nums ${positive?'text-primary':negative?'text-destructive':'text-muted-foreground'} ${heat?(positive?'bg-primary/[0.08]':negative?'bg-destructive/[0.08]':'bg-muted/20'):''}`}>{number(value,difference)}</td>;
}
export function ReturnComparisonTables({observations,benchmark,rows,asOf}:{observations:TwrObservation[];benchmark:Sp500Benchmark;rows:MonthlyProfitability[];asOf:string}) {
 const currency=useReportingCurrency();
 const [view,setView]=useState<keyof ReturnComparison>('portfolio');
 const trailing=useMemo(()=>trailingReturns(observations,benchmark.points,asOf),[observations,benchmark.points,asOf]);
 const years=useMemo(()=>monthlyReturnYears(rows),[rows]);
 const options=[{key:'portfolio',label:'Portfolio'},{key:'benchmark',label:'Benchmark'},{key:'difference',label:'Vs. Benchmark'}] as const;
 return <>
  <section className={panel} aria-label="Trailing Returns">
   <h2 className="text-base font-semibold">Trailing Returns</h2>
   <p className="mt-1 text-xs leading-5 text-muted-foreground">TWR · {currency} · Through {asOf} · Benchmark: {PORTFOLIO_BENCHMARK_LABEL}, including reinvested dividends.</p>
   <div className="mt-5 max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Trailing returns comparison table">
    <table className="w-full min-w-[1120px] border-collapse text-sm"><caption className="sr-only">Portfolio and S&amp;P 500 total returns in {currency}. Differences are percentage points. Multi-year returns are annualized.</caption>
     <thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="sticky left-0 z-10 min-w-40 bg-card px-3 py-3 text-left text-xs font-medium">Period</th>{trailing.map(row=><th key={row.key} scope="col" className="min-w-24 whitespace-nowrap px-3 py-3 text-right text-xs font-medium">{row.label}</th>)}</tr></thead>
     <tbody>{options.map(option=><tr key={option.key}><th scope="row" className="sticky left-0 z-10 border-b border-border/50 bg-card px-3 py-3 text-left text-xs font-medium">{option.key==='portfolio'?'My Portfolio':option.key==='benchmark'?PORTFOLIO_BENCHMARK_LABEL:'Vs. Benchmark'}</th>{trailing.map(row=><ReturnCell key={row.key} value={row[option.key]} difference={option.key==='difference'} title={`${row.from} to ${row.through}${row[option.key]===null?' · Insufficient history':''}`}/>)}</tr>)}</tbody>
    </table>
   </div>
   <p className="mt-3 text-[11px] leading-5 text-muted-foreground">Vs. Benchmark = portfolio minus benchmark, in percentage points. 1 Month = 30 days. — means insufficient history. Calendar-to-date returns begin at inception when the portfolio is newer.</p>
  </section>
  <section className={panel} aria-label="Monthly Returns">
   <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-base font-semibold">Monthly Returns</h2><div className="flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card/70 p-1" role="group" aria-label="Monthly returns view">{options.map(option=><button type="button" key={option.key} aria-pressed={view===option.key} onClick={()=>setView(option.key)} className={`rounded-lg px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-primary ${view===option.key?'bg-primary/15 text-primary':'text-muted-foreground hover:text-foreground'}`}>{option.label}</button>)}</div></div>
   <p className="mt-2 text-xs text-muted-foreground">{currency} · {view==='benchmark'?PORTFOLIO_BENCHMARK_LABEL:view==='difference'?'Portfolio minus S&P 500 TR · percentage points':'Portfolio · TWR'}</p>
   <div className="mt-5 max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Monthly returns by year table">
    <table className="w-full min-w-[1080px] border-collapse"><caption className="sr-only">Monthly and compounded annual returns. Current year is year to date; the inception year may be partial.</caption><thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="sticky left-0 z-10 bg-card px-3 py-3 text-left text-xs font-medium">Year</th><th scope="col" className="px-3 py-3 text-right text-xs font-medium">Annual / YTD</th>{months.map(month=><th key={month} scope="col" className="px-3 py-3 text-right text-xs font-medium">{month}</th>)}</tr></thead>
    <tbody>{years.map(year=><tr key={year.year}><th scope="row" className="sticky left-0 z-10 border-b border-border/50 bg-card px-3 py-3 text-left text-xs font-medium">{year.year}</th><ReturnCell value={year.annual[view]} difference={view==='difference'} heat title="Compounded return for the recorded part of this year; not the sum of monthly returns."/>{year.months.map(row=><ReturnCell key={row.month} value={row[view]} difference={view==='difference'} heat title={`${row.month}${row.portfolio!==null&&!row.complete?' · Partial period':''}`}/>)}</tr>)}</tbody></table>
   </div>
   <p className="mt-3 text-[11px] leading-5 text-muted-foreground">Annual returns compound each month. The current month and year are partial; the first year starts at inception. Dividends and income depend on recorded transactions or inclusion in the asset price.</p>
  </section>
 </>;
}
