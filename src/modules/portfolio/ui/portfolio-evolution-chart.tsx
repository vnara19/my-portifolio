"use client";
import {useSmallScreen} from "./use-small-screen";
import {formatChartMonth} from '../presentation/chart-date';
import { useBenchmarkLabel } from "./benchmark-context";
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";


import { useReportingCurrency } from "./reporting-currency-context";

import { useQueryState } from "nuqs";
import { useState, useTransition } from "react";
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { englishLabel } from "@/lib/english-labels";
import { cn } from "@/lib/utils";
import {assetClassColor} from "../domain/asset-class-colors";
import type { OverviewHistoryPoint } from "../application/get-overview-data";
import { CHART_PERIODS, type ChartPeriod } from "../domain/chart-period";
import { returnBaselineDay, timeWeightedReturns, type TwrObservation } from "../domain/time-weighted-return";
import { chartPeriodChange, portfolioPeriodStart } from "../domain/period-performance";

import type { Sp500Benchmark } from "@/modules/quotes/application/sp500-benchmark";
import { useTouchTooltip } from "./use-touch-tooltip";

type Mode = "value" | "performance" | "class" | "currency";
const MODES: {key:Mode;label:string}[] = [
  {key:"value",label:"Value"},{key:"performance",label:"Performance"},
  {key:"class",label:"Class"},{key:"currency",label:"Currency"},
];
const PURPLE="#a66bd4";
const TEAL="#12b5a5";
// These stacked views use the workspace palette without changing category colors elsewhere.
const STACK_COLORS:Record<string,string>={"Fixed Income":"#12b5a5",Equities:"#5596d6",Cryptocurrency:"#a58bd4",Commodities:"#ed84ad",Cash:"#56b4e9",Pension:"#ffc62f","Cash Account":"#65c5cc",BRL:"#12b5a5",USD:"#5596d6",EUR:"#a58bd4",BTC:"#91aaa5"};
const stackColor=(key:string)=>STACK_COLORS[englishLabel(key)]??"#91aaa5";

export function PortfolioEvolutionChart({history,eurUsd=null,selectedMonth,classLabels,currencyLabels,observations=[],returnObservations=observations,benchmark={points:[],source:"S&P 500",available:false}}:{
  eurUsd?:number|null;history:OverviewHistoryPoint[];selectedMonth:string;classLabels:string[];currencyLabels:string[];
  observations?:TwrObservation[];returnObservations?:TwrObservation[];benchmark?:Sp500Benchmark;
}) {
 const { formatMonthCompact, formatCurrency, formatChartDay } = useFormatters();

 const intl = useIntlLocale();
 const mobile=useSmallScreen();

 const tr = useT();
 const benchmarkLabel=useBenchmarkLabel();

  const currency = useReportingCurrency();
  const [, startTransition] = useTransition();
  const [, setMonth] = useQueryState("mes", { shallow: false, startTransition });
  const [mode,setMode]=useState<Mode>("value");
  const [period,setPeriod]=useState<ChartPeriod>("all");
  const touch=useTouchTooltip();
  const end=Date.parse(history.at(-1)?.day??`${history.at(-1)?.month}-01`);
  const start=portfolioPeriodStart(end,period);
  const visible=history.filter(p=>Date.parse(p.day??`${p.month}-01`)>=start);
  const lineRows = observations.filter(p=>Date.parse(p.day)>=start&&p.day<=history.at(-1)!.day!);
  const firstDay=lineRows[0]?.day??visible[0]?.day??`${visible[0]?.month}-01`;
  const performance=new Map(timeWeightedReturns(returnObservations).map(p=>[p.day,p.percent]));
  const indexAt=(day:string)=>{
    let lo=0,hi=benchmark.points.length-1,index=-1;
    while(lo<=hi){const mid=Math.floor((lo+hi)/2);if(benchmark.points[mid].day<=day){index=mid;lo=mid+1;}else hi=mid-1;}
    const point=benchmark.points[index];return point && Date.parse(day)-Date.parse(point.day)<=7*86400000?point.value:null;
  };
  const initialIndex=indexAt(returnBaselineDay(returnObservations)??history[0]?.day??firstDay);
  const monthlyData=visible.map(p=>{
    const day=p.day??`${p.month}-01`;
    const index=indexAt(day);
    return {month:p.month,day,label:formatMonthCompact(p.date),total:p.totalReference !== undefined ? p.totalReference : p.totalUsd??null,
      portfolio:performance.get(day)??null,spx:initialIndex!==null&&index!==null?(index/initialIndex-1)*100:null,
      ...(p.byClassReference??p.byClassUsd),...(p.byCurrencyReference??p.byCurrencyUsd)};
  });
  const dailyData=lineRows.map(p=>{
    const index=indexAt(p.day);
    return {day:p.day,month:p.day.slice(0,7),label:new Intl.DateTimeFormat(intl,{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(p.day)),total:p.value,portfolio:performance.get(p.day)??null,spx:initialIndex!==null&&index!==null?(index/initialIndex-1)*100:null};
  });
  const hasDailyValues=dailyData.some(p=>p.total!==null);
  const benchmarkDays=new Set(benchmark.points.map(p=>p.day));
  const plottedDaily=mode==="performance"&&benchmark.available?dailyData.filter(p=>benchmarkDays.has(p.day)):dailyData;
  const data=(mode==="value"||mode==="performance")&&hasDailyValues ? plottedDaily : monthlyData;
  const isPerformance=mode==="performance";
  const isLine=mode==="value"||isPerformance;
  const series=mode==="class"?classLabels:mode==="currency"?currencyLabels:["total"];
  const performanceValues=data.flatMap(point=>point.portfolio===null?[]:[point.portfolio]);
  const maximum=Math.max(0,...performanceValues),minimum=Math.min(0,...performanceValues);
  const zeroOffset=maximum===minimum?1:maximum/(maximum-minimum);
  const unavailable=isPerformance&&data.some(p=>p.portfolio===null);
  const format=(value:number)=>isPerformance?`${value.toLocaleString("en-GB",{maximumFractionDigits:2})}%`:formatCurrency(value,currency);
  const seriesColor=(key:string)=>mode==="class"?(assetClassColor(englishLabel(key))??stackColor(key)):stackColor(key);
  return <div data-testid="portfolio-change-chart">
    <div className="portfolio-change-header mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 id="evolution-title" className="text-base font-semibold tracking-[-0.025em]">{tr("Portfolio Change")}</h2>
      <div role="group" aria-label={tr("Portfolio chart view")} className="portfolio-chart-modes flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card/60 p-1">
        {MODES.map(m=><button key={m.key} type="button" aria-pressed={mode===m.key} onClick={()=>setMode(m.key)} className={cn("rounded-lg px-3 py-1.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",mode===m.key?"bg-primary text-primary-foreground":"text-muted-foreground hover:text-foreground")}>{tr(m.label)}</button>)}
      </div>

    </div>
    {isPerformance ? <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
      <span title={tr("Portfolio TWR is measured in the selected portfolio currency and includes exchange-rate changes. Monetary values use that currency.")}><span className="mr-2 inline-block size-2 rounded-full" style={{backgroundColor:TEAL}}/>{tr("Portfolio · TWR")}</span>
      <span title={benchmark.source}><span className="mr-2 inline-block size-2 rounded-full bg-neutral-400"/>{tr(benchmarkLabel)}</span>
    </div> : null}
    <div className="h-[310px] w-full sm:h-[360px]" {...touch.containerProps}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{top:12,right:6,bottom:0,left:0}} onClick={state=>{
          if(isLine||touch.isTouch())return;
          const row=data.find(p=>p.day===String(state?.activeLabel??""));
          if(row)void setMonth(row.month);
        }}>
          <defs><linearGradient id="portfolio-performance-sign" x1="0" y1="0" x2="0" y2="1"><stop offset={zeroOffset} stopColor={TEAL}/><stop offset={zeroOffset} stopColor="var(--destructive)"/></linearGradient><linearGradient id="portfolio-value-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={isPerformance?TEAL:PURPLE} stopOpacity={0.25}/><stop offset="100%" stopColor={isPerformance?TEAL:PURPLE} stopOpacity={0.01}/></linearGradient></defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4"/>
          {isPerformance ? <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.85} strokeWidth={1.5}/> : null}
          <XAxis dataKey="day" tickFormatter={day=>formatChartMonth(new Date(day).toISOString(),intl)} axisLine={false} tickLine={false} minTickGap={28} tick={{fill:"var(--muted-foreground)",fontSize:mobile?9:10}}/>
          <YAxis tickCount={mobile?7:mode==="value"?13:10} interval={mode==="value"?0:undefined} minTickGap={16} orientation="right" width={mobile?38:70} axisLine={false} tickLine={false} tick={{fill:"var(--muted-foreground)",fontSize:mobile?9:10}} tickFormatter={v=>isPerformance?`${v}%`:new Intl.NumberFormat(intl,{...(mobile?{}:{style:"currency",currency}),notation:"compact",maximumFractionDigits:mode==="value"?1:0}).format(v)}/>
          <Tooltip cursor={{stroke:"var(--muted-foreground)",strokeDasharray:"3 3"}} content={({active,payload})=>{
            if(!active||!payload?.length)return null;
            const point=payload[0]?.payload as typeof data[number];
            return <div className="rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur"><p className="mb-2 text-xs text-muted-foreground">{formatChartDay(point.day)}</p>{payload.filter(p=>typeof p.value==="number").map(p=><p key={String(p.dataKey)} className="flex gap-4 text-xs"><span style={{color:isPerformance&&p.dataKey==="portfolio"?(Number(p.value)<0?"var(--destructive)":TEAL):isLine?p.color:seriesColor(String(p.dataKey))}}>{tr(englishLabel(String(p.name)))}</span><span className="ml-auto font-mono">{format(Number(p.value))}</span></p>)}</div>;
          }}/>
          {isLine ? <Area type="linear" dataKey={isPerformance?"portfolio":"total"} name={tr("Portfolio")} stroke={isPerformance?"url(#portfolio-performance-sign)":PURPLE} fill={isPerformance?"url(#portfolio-performance-sign)":"url(#portfolio-value-fill)"} fillOpacity={isPerformance?0.12:1} strokeWidth={2.2} dot={false} activeDot={{r:4}} connectNulls={false} isAnimationActive={false}/> : series.map(key=><Bar key={key} dataKey={key} name={key==="total"?"Portfolio":englishLabel(key)} stackId="portfolio" fill={seriesColor(key)} maxBarSize={65} isAnimationActive={false}>{data.map(row=><Cell key={row.month} fill={key==="total"?"var(--primary)":seriesColor(key)} fillOpacity={row.month===selectedMonth?1:0.72}/>)}</Bar>)}
          {isPerformance ? <Line type="linear" dataKey="spx" name={tr(benchmarkLabel)} stroke="#9ca3af" strokeDasharray="3 3" strokeWidth={1.5} dot={false} connectNulls={false} isAnimationActive={false}/> : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    <div role="group" aria-label={tr("Chart period")} className="portfolio-chart-periods mt-4 grid grid-cols-3 gap-1 sm:grid-cols-6">
      {CHART_PERIODS.map(p=>{
        const through=new Date(end).toISOString().slice(0,10);
        const change=chartPeriodChange(returnObservations,through,p.key,eurUsd);
        const result=isPerformance?change.percent:change.usd;
        return <button key={p.key} type="button" aria-pressed={period===p.key} onClick={()=>setPeriod(p.key)} className={cn("rounded-xl px-2 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",period===p.key?"bg-white/10 text-foreground":"text-muted-foreground hover:bg-white/5 hover:text-foreground")}><span>{tr(p.label)}</span>{isLine ? <span className={cn("mt-1 block font-mono",result===null?"text-muted-foreground":result<0?"text-destructive":"text-primary")}>{result===null?"—":isPerformance?`${result>0?"+":""}${result.toFixed(2)}%`:<><span className="hidden sm:inline">{formatCurrency(result,currency,true)}</span><span className="sm:hidden" title={formatCurrency(result,currency,true)}>{new Intl.NumberFormat(intl,{style:"currency",currency,signDisplay:"exceptZero",minimumFractionDigits:2,maximumFractionDigits:2}).format(result)}</span></>}</span> : null}</button>;
      })}
    </div>
    {unavailable ? <p role="status" className="mt-2 text-xs text-muted-foreground">{tr("Portfolio TWR requires complete valuations on transaction dates. Missing periods are not estimated.")}</p> : null}
    {isPerformance&&!benchmark.available ? <p role="status" className="mt-2 text-xs text-muted-foreground">{tr("Benchmark history is temporarily unavailable.")}</p> : null}
  </div>;
}
