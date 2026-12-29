"use client";
import {formatChartMonth} from '../presentation/chart-date';
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import {useMemo,useState} from 'react';
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {pairedDailyReturns,dailyRollingVolatility,dailyVolatilityForPeriod} from '../domain/volatility';
import {assetDailyReturns} from '../domain/asset-volatility';
import {DRAWDOWN_PERIODS,type DrawdownPeriod} from '../domain/drawdown';
import type {AssetDrawdownSeries} from '../domain/asset-drawdown';
import type {TwrObservation} from '../domain/time-weighted-return';
import type {Sp500Benchmark} from '@/modules/quotes/application/sp500-benchmark';

import {useReportingCurrency} from './reporting-currency-context';
import {useTouchTooltip} from './use-touch-tooltip';
import {AnalysisChartControls,AnalysisSummaryTable,type AnalysisView} from './analysis-chart-controls';
import {AnalysisSeriesLegend,useAnalysisSeriesSelection,useAnalysisBaseSeries} from './analysis-series-legend';
const pct=(value:number|null)=>value===null?'—':`${(Math.abs(value)<1e-8?0:value).toFixed(2)}%`;
export function VolatilityChart({observations,benchmark,asOf,assets=[]}:{observations:TwrObservation[];benchmark:Sp500Benchmark;asOf:string;assets?:AssetDrawdownSeries[]}){
 const { formatChartDay } = useFormatters();

 const intl = useIntlLocale();

 const tr = useT();
 const ANALYSIS_BASE_SERIES=useAnalysisBaseSeries();

 const currency=useReportingCurrency(),touch=useTouchTooltip(),selection=useAnalysisSeriesSelection();
 const {visible,detailId}=selection;
 const [period,setPeriod]=useState<DrawdownPeriod>('All');
 const [view,setView]=useState<AnalysisView>('Chart');
 const entries=[...ANALYSIS_BASE_SERIES,...assets.map(({id,name,color})=>({id,name,color}))];
 const active=entries.filter(entry=>visible.has(entry.id));
 const daily=useMemo(()=>pairedDailyReturns(observations,benchmark.points,asOf),[observations,benchmark.points,asOf]);
 const assetDaily=useMemo(()=>new Map(assets.filter(asset=>view==='Table'||visible.has(asset.id)).map(asset=>[asset.id,assetDailyReturns(asset,benchmark.points,asOf)])),[assets,view,visible,benchmark.points,asOf]);
 const points=useMemo(()=>{
  if(view!=='Chart')return [];
  const rows=new Map<string,Record<string,number|null>>();
  if(visible.has('portfolio')||visible.has('benchmark'))for(const point of dailyRollingVolatility(daily,asOf,period))rows.set(point.day,{portfolio:point.portfolio,benchmark:point.benchmark});
  for(const [id,returns] of assetDaily){
   for(const point of dailyRollingVolatility(returns,asOf,period)){
    const row=rows.get(point.day)??{};row[id]=point.portfolio;rows.set(point.day,row);
   }
  }
  const ids=['portfolio','benchmark',...assets.map(asset=>asset.id)].filter(id=>visible.has(id));
  return [...rows].sort(([a],[b])=>a.localeCompare(b)).map(([day,row])=>({day,...Object.fromEntries(ids.map(id=>[id,row[id]??null]))}));
 },[view,visible,daily,assetDaily,asOf,period,assets]);
 const summaries=useMemo(()=>{
  if(view!=='Table')return [];
  const base=DRAWDOWN_PERIODS.map(option=>dailyVolatilityForPeriod(daily,asOf,option));
  return [
   ...ANALYSIS_BASE_SERIES.map(entry=>({id:entry.id,label:entry.name,color:entry.color,values:base.map(result=>result[entry.id as 'portfolio'|'benchmark'])})),
   ...assets.map(asset=>({id:asset.id,label:asset.name,color:asset.color,values:DRAWDOWN_PERIODS.map(option=>dailyVolatilityForPeriod(assetDaily.get(asset.id)??[],asOf,option).portfolio)})),
  ];
 },[ANALYSIS_BASE_SERIES,view,daily,asOf,assets,assetDaily]);
 const available=new Set(active.filter(entry=>points.some(point=>typeof point[entry.id as keyof typeof point]==='number')).map(entry=>entry.id));
 const hasData=available.size>0;
 const inspected=useMemo(()=>{
  if(view!=='Chart'||!detailId)return null;
  const asset=assets.find(asset=>asset.id===detailId);
  if(asset&&!visible.has(detailId))return null;
  const entry=asset??ANALYSIS_BASE_SERIES.find(entry=>entry.id===detailId);
  if(!entry)return null;
  const returns=asset?assetDaily.get(asset.id)??[]:daily;
  const key=asset?'portfolio':detailId as 'portfolio'|'benchmark';
  const history=dailyRollingVolatility(returns,asOf,period);
  return {...entry,current:history.at(-1)?.[key]??null,periodValue:dailyVolatilityForPeriod(returns,asOf,period)[key]};
 },[ANALYSIS_BASE_SERIES,view,detailId,assets,visible,assetDaily,daily,asOf,period]);
 return <section className="premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7" aria-label={tr("Volatility")}>
  <AnalysisChartControls title={tr("Volatility")} help="Annualized volatility in your reporting currency. Lines use 21 market-session TWR returns; the table uses all sessions in each full period. Click a legend item to show or hide its line." view={view} onViewChange={setView} period={period} onPeriodChange={setPeriod} periodLabel="Volatility period"/>
  <p className="mt-2 text-xs text-muted-foreground">{tr("TWR ·") + " "}{currency}</p>
  {view==='Chart' ? <>
   <div className="mt-4 h-[280px] w-full min-w-0 sm:h-[340px]" {...touch.containerProps}>{hasData?<ResponsiveContainer width="100%" height="100%"><LineChart data={points} margin={{left:0,right:8,top:10,bottom:0}}>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/>
    <XAxis dataKey="day" minTickGap={55} tick={{fontSize:10}} tickFormatter={day=>formatChartMonth(new Date(day).toISOString(),intl)}/>
    <YAxis domain={[0,'auto']} tickCount={10} interval={0} minTickGap={20} width={48} tick={{fontSize:10}} tickFormatter={value=>`${value}%`}/>
    <Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="max-w-[min(320px,80vw)] rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p>{payload.map(item=><p key={String(item.dataKey)} style={{color:item.color}}>{item.name}: {pct(typeof item.value==='number'?item.value:null)}</p>)}</div>}/>
    {active.map(entry=><Line key={entry.id} dataKey={entry.id} name={entry.id === "portfolio" || entry.id === "benchmark" ? tr(entry.name) : entry.name} stroke={entry.color} dot={false} strokeWidth={entry.id==='benchmark'?1.5:2} isAnimationActive={false} connectNulls={false}/>)}
   </LineChart></ResponsiveContainer>:<div role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">{active.length?tr("Not enough data for this period."):tr("Choose an item in the legend to show its volatility.")}</div>}</div>
   {hasData&&active.some(entry=>!available.has(entry.id))?<p role="status" className="mt-2 text-center text-xs text-muted-foreground">{tr("Some selected series have no data for this period.")}</p>:null}
   <AnalysisSeriesLegend compact entries={entries} available={available} selection={selection} label={tr("Volatility series")} metric="Volatility"/>
   {inspected?<div role="status" className="mt-3 text-center text-xs leading-5">
    <p className="font-medium" style={{color:inspected.color}}>{inspected.id === "portfolio" || inspected.id === "benchmark" ? tr(inspected.name) : inspected.name}</p>
    {inspected.current===null&&inspected.periodValue===null?<p className="text-muted-foreground">{tr("Not enough data for this period.")}</p>:<div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-muted-foreground"><p>{tr("Volatility at Period End:") + " "}<span className="font-mono">{pct(inspected.current)}</span></p><p>{tr("Period Volatility:") + " "}<span className="font-mono">{pct(inspected.periodValue)}</span></p></div>}
   </div>:null}
  </> : <AnalysisSummaryTable caption={`Annualized daily volatility in ${currency} for each full calendar period. Includes Portfolio, the selected benchmark and every current holding, regardless of chart selection. A dash means insufficient history.`} rows={summaries}/>}
 </section>;
}
