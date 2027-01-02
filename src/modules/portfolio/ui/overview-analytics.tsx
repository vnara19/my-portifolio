"use client";
import {useSmallScreen} from "./use-small-screen";
import {formatChartMonth} from '../presentation/chart-date';
import { useBenchmarkLabel } from "./benchmark-context";
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { DividendHistoryChart } from "./dividend-history-chart";
import type { DividendPayment } from "../domain/dividends";
import { CashHistoryChart } from "./cash-history-chart";
import type { CashHistoryPoint } from "../domain/cash-history-series";
import type { AssetDrawdownSeries } from "../domain/asset-drawdown";
import type { AssetRiskSummary } from "../domain/asset-risk-return";

import { RiskReturnVolatility } from "./risk-return-volatility";
import { DrawdownChart } from "./drawdown-chart";
import {VolatilityChart} from "./volatility-chart";
import { ReturnComparisonTables } from "./return-comparison-tables";
import { useReportingCurrency } from "./reporting-currency-context";
import { useMemo, useState } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, usePlotArea, type RectangleProps } from "recharts";
import { monthlyProfitability, profitHistory, riskMetrics } from "../domain/overview-analytics";
import { CHART_PERIODS, periodStart, type ChartPeriod } from "../domain/chart-period";
import type { TwrObservation } from "../domain/time-weighted-return";
import type { Sp500Benchmark } from "@/modules/quotes/application/sp500-benchmark";
import type { OverviewData } from "../application/get-overview-data";

import { RiskGauge } from "./risk-gauge";
import { RiskHelp } from "./risk-help";
import { useTouchTooltip } from "./use-touch-tooltip";

const percent=(n:number)=>`${n>=0?"+":""}${n.toFixed(2)}%`;
const button="rounded-full px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary";
const selected=" bg-primary/15 text-primary";
const panel="premium-panel mt-6 min-w-0 rounded-[24px] p-3 sm:p-7";

export function OverviewAnalytics({overview,observations,usd,benchmark,rate,asOf,cashHistory=[],dividendPayments=[],assetRisks=[],drawdownAssets=[]}:{dividendPayments?:(DividendPayment & {assetId?:string|null})[];cashHistory?:CashHistoryPoint[];drawdownAssets?:AssetDrawdownSeries[];assetRisks?:AssetRiskSummary[];overview:OverviewData;observations:TwrObservation[];usd:TwrObservation[];benchmark:Sp500Benchmark;rate:number|null;asOf:string}){
 const { formatChartDay, formatCurrency } = useFormatters();

 const intl = useIntlLocale();
 const mobile=useSmallScreen();

 const tr = useT();
 const benchmarkLabel=useBenchmarkLabel();

 const currency = useReportingCurrency();
 const [profitSeries,setProfitSeries]=useState<"both"|"profit"|"realized">("both");
 const [year,setYear]=useState("all");
 const [period,setPeriod]=useState<ChartPeriod>("all");
 const touch=useTouchTooltip();
 const rows=useMemo(()=>monthlyProfitability(observations,benchmark.points,asOf),[observations,benchmark.points,asOf]);
 const risks=useMemo(()=>riskMetrics(rows,rate),[rows,rate]);
 const years=[...new Set(rows.map(p=>p.month.slice(0,4)))].reverse();
 const ttm=new Date(`${asOf.slice(0,7)}-01T00:00:00Z`);ttm.setUTCMonth(ttm.getUTCMonth()-11);
 const months=rows.filter(r=>year==="all"||year==="ttm"&&r.month>=ttm.toISOString().slice(0,7)||r.month.startsWith(year));

 const start=periodStart(Date.parse(asOf),period);
 const history=useMemo(()=>overview.gains.totalUsd===null?[]:profitHistory(observations,usd,overview.realizedHistory,[],true),[observations,usd,overview.realizedHistory,overview.gains.totalUsd]);
 const profits=useMemo(()=>history.filter(p=>Date.parse(p.day)>=start&&p.day<=asOf),[history,start,asOf]);
 const profitValues=profits.flatMap(point=>point.profit===null?[]:[point.profit]);
 const profitMax=Math.max(0,...profitValues),profitMin=Math.min(0,...profitValues);
 const profitZero=profitMax===profitMin?1:profitMax/(profitMax-profitMin);
 return <>
  <section className={panel} aria-label={tr("Portfolio Profitability")}>
   <div className="compact-chart-header mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Portfolio Profitability")}</h2><RiskHelp name={tr("Portfolio Profitability")}>{tr("Compares monthly portfolio returns with the market.")}</RiskHelp></div><div className="chart-period-control compact-periods flex max-w-full flex-wrap gap-1" role="group" aria-label={tr("Profitability year")}>{["all","ttm",...years.slice(0,3)].map(y=><button key={y} type="button" aria-pressed={year===y} title={y==="ttm" ? tr("Trailing 12 Months") : undefined} className={button+(year===y?selected:"")} onClick={()=>setYear(y)}>{y==="all" ? tr("All") : y==="ttm" ? tr("1 Year") : y}</button>)}</div></div>
   <div className="h-[300px] w-full min-w-0" {...touch.containerProps}><ResponsiveContainer width="100%" height="100%"><BarChart data={months} margin={{left:0,right:8,top:10,bottom:0}}><CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--border)"/><XAxis dataKey="month" tick={{fontSize:mobile?9:11}} tickFormatter={v=>formatChartMonth(new Date(`${String(v).split(":")[0]}-01`).toISOString(),intl)}/><YAxis tickCount={10} interval={0} minTickGap={18} width={mobile?30:48} tick={{fontSize:mobile?9:11}} tickFormatter={v=>`${v}%`}/><Tooltip shared cursor={<ProfitabilityCursor/>} content={({active,payload})=>{
 const entry=payload?.[0];if(!active||!entry)return null;
 const month=entry.payload?.month;
 const label=typeof month==="string"&&/^\d{4}-\d{2}$/.test(month)?formatChartMonth(new Date(`${month}-01`).toISOString(),intl):"";
 return <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{tr(label)}</p>{[{key:"portfolio",label:"Portfolio %",color:"#4086ff"},{key:"benchmark",label:`${tr(benchmarkLabel)} %`,color:"#48c9db"}].map(item=><p key={item.key} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{backgroundColor:item.color}}/>{tr(item.label)}<span className="ml-auto font-mono">{typeof entry.payload?.[item.key]==="number" ? percent(entry.payload[item.key]) : "—"}</span></p>)}</div>;
 }}/><Legend content={()=><div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="size-2 bg-[#4086ff]"/>{tr("Portfolio %")}</span><span className="flex items-center gap-1.5"><span className="size-2 bg-[#48c9db]"/>{tr(benchmarkLabel)} %</span></div>}/><Bar dataKey="portfolio" name={tr("Portfolio %")} fill="#4086ff" activeBar={false} isAnimationActive={false} radius={[3,3,0,0]}/><Bar dataKey="benchmark" name={`${tr(benchmarkLabel)} %`} fill="#48c9db" activeBar={false} isAnimationActive={false} radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div>
  </section>
  <section className={panel} aria-label={tr("Profit")}>
   <div className="compact-chart-header mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Profit")}</h2><RiskHelp name={tr("Profit")}>{tr("Shows your total and realized gains over time.")}</RiskHelp></div><div className="chart-period-control compact-periods flex flex-wrap" role="group" aria-label={tr("Profit period")}>{CHART_PERIODS.map(p=><button key={p.key} type="button" aria-pressed={period===p.key} className={button+(period===p.key?selected:"")} onClick={()=>setPeriod(p.key)}>{tr(p.label)}</button>)}</div></div>
   <div className="h-[320px] min-w-0" {...touch.containerProps}>{profits.length ? <ResponsiveContainer width="100%" height="100%"><ComposedChart data={profits} margin={{left:0,right:mobile?0:12,top:10,bottom:0}}><defs><linearGradient id="profit-fill" x1="0" y1="0" x2="0" y2="1"><stop offset={profitZero} stopColor="#12b5a5"/><stop offset={profitZero} stopColor="var(--destructive)"/></linearGradient></defs><CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--border)"/><ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.85} strokeWidth={1.5}/><XAxis dataKey="day" minTickGap={45} tick={{fontSize:mobile?9:11}} tickFormatter={v=>formatChartMonth(new Date(v).toISOString(),intl)}/><YAxis tickCount={10} interval={0} minTickGap={18} width={mobile?38:70} tick={{fontSize:mobile?9:11}} tickFormatter={v=>new Intl.NumberFormat(intl,{...(mobile?{}:{style:"currency",currency}),notation:"compact",maximumFractionDigits:1}).format(v)}/><Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="rounded-xl border border-border bg-card px-3 py-2 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p>{payload.filter(item=>typeof item.value==="number").map(item=><p key={String(item.dataKey)} className="flex gap-4"><span style={{color:item.dataKey==="profit"?(Number(item.value)<0?"var(--destructive)":"#12b5a5"):"#a1a1aa"}}>{item.name}</span><span className="ml-auto font-mono">{formatCurrency(Number(item.value),currency,true)}</span></p>)}</div>}/><Legend content={()=><div className="mt-2 flex flex-wrap justify-center gap-4 text-xs">{[{key:"realized",label:"Realized P&L",color:"#a1a1aa"},{key:"profit",label:"Total Profit",color:"#12b5a5"}].map(item=><button key={item.key} type="button" aria-pressed={profitSeries==="both"||profitSeries===item.key} className="flex items-center gap-1.5 rounded px-1 py-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary" onClick={()=>setProfitSeries(previous=>previous==="both"?(item.key as "realized"|"profit"):"both")}><span className="h-0.5 w-3" style={{backgroundColor:item.color}}/>{tr(item.label)}</button>)}</div>}/><Area hide={profitSeries==="realized"} type="linear" dataKey="profit" name={tr("Total Profit")} stroke="url(#profit-fill)" fill="url(#profit-fill)" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false}/><Line hide={profitSeries==="profit"} type="stepAfter" strokeWidth={2} dataKey="realized" name={tr("Realized P&L")} stroke="#a1a1aa" strokeDasharray="4 4" dot={false} isAnimationActive={false}/></ComposedChart></ResponsiveContainer> : <p className="text-sm text-muted-foreground">{tr("Complete purchase history is needed.")}</p>}</div>
  </section>
  <CashHistoryChart points={cashHistory} asOf={asOf}/>
  <DividendHistoryChart payments={dividendPayments} asOf={asOf} historyStart={cashHistory[0]?.day ?? observations[0]?.day}/>
  <section className={panel} aria-label={tr("Risks")}><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Risks")}</h2><RiskHelp name={tr("Risks")}>{tr("Shows how your portfolio responds to investment risk.")}</RiskHelp></div><div className="portfolio-risk-grid mt-3 grid gap-4 md:grid-cols-3">{[
   {name:"Beta",value:risks.beta,market:risks.beta===null?null:1,help:`How strongly your portfolio moves with ${tr(benchmarkLabel)}. 1 = similar sensitivity; above 1 = larger swings.`},
   {name:"Sharpe Ratio",value:risks.sharpe,market:risks.benchmarkSharpe,help:"Return above the risk-free rate for the volatility taken. Higher is better."},
   {name:"Sortino Ratio",value:risks.sortino,market:risks.benchmarkSortino,help:"Like Sharpe, but focuses on downside movements. Higher is better."}
  ].map(r=><article key={r.name} className="min-w-0"><div className="flex items-center gap-2"><h3 className="text-sm font-semibold">{tr(r.name)}</h3><RiskHelp name={r.name}>{r.help}</RiskHelp></div><RiskGauge name={r.name} value={r.value} market={r.market}/></article>)}</div><p className="mt-2 text-xs text-muted-foreground">{tr("Risk-Free Rate") + " "}{rate===null ? "—" : `${rate}%`} {" " + tr("Per Year ·") + " "}<button type="button" aria-haspopup="dialog" className="rounded-sm text-primary underline outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={()=>window.dispatchEvent(new Event("portfolio-edit-request"))}>{tr("Edit Rate")}</button></p></section>

  <ReturnComparisonTables observations={observations} benchmark={benchmark} rows={rows} asOf={asOf}/>


  <RiskReturnVolatility includeVolatility={false} dailyAssets={drawdownAssets} assets={assetRisks} rows={rows} observations={observations} benchmark={benchmark} asOf={asOf}/>
  <DrawdownChart assets={drawdownAssets} observations={observations} benchmark={benchmark} asOf={asOf}/>
  <VolatilityChart observations={observations} benchmark={benchmark} asOf={asOf} assets={drawdownAssets}/>

 </>;
}

function ProfitabilityCursor(props:RectangleProps){
 const plot=usePlotArea();
 const x=Number(props.x??0),width=Number(props.width??0);
 return <rect x={x} width={width} y={plot?.y??0} height={plot?.height??0} fill="var(--muted-foreground)" fillOpacity={0.07} pointerEvents="none"/>;
}
