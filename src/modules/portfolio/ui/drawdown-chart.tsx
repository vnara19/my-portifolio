"use client";
import { useBenchmarkLabel } from "./benchmark-context";
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { AnalysisChartControls, AnalysisSummaryTable, type AnalysisView } from "./analysis-chart-controls";

import {useMemo,useState} from 'react';
import {Area,CartesianGrid,ComposedChart,Line,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {drawdownHistory,wealthDrawdownHistory,maximumDrawdown,maximumSeriesDrawdown,DRAWDOWN_PERIODS,type DrawdownPeriod} from '../domain/drawdown';
import type {AssetDrawdownSeries} from '../domain/asset-drawdown';
import type {TwrObservation} from '../domain/time-weighted-return';
import type {Sp500Benchmark} from '@/modules/quotes/application/sp500-benchmark';
import {useReportingCurrency} from './reporting-currency-context';
import {useTouchTooltip} from './use-touch-tooltip';
import {AnalysisSeriesLegend,useAnalysisSeriesSelection,useAnalysisBaseSeries} from './analysis-series-legend';
export function DrawdownChart({observations,benchmark,asOf,assets=[]}:{observations:TwrObservation[];benchmark:Sp500Benchmark;asOf:string;assets?:AssetDrawdownSeries[]}){
 const { formatChartDay } = useFormatters();

 const intl = useIntlLocale();

 const tr = useT();
 const baseSeries=useAnalysisBaseSeries();
 const benchmarkLabel=useBenchmarkLabel();

 const currency=useReportingCurrency(),touch=useTouchTooltip();
 const [period,setPeriod]=useState<DrawdownPeriod>('All');
 const [view,setView]=useState<AnalysisView>('Chart');
 const selection=useAnalysisSeriesSelection();
 const [assetSearch,setAssetSearch]=useState('');
 const {visible,detailId}=selection;
 const entries=[...baseSeries,...assets.map(({id,name,color})=>({id,name,color}))];
 const active=entries.filter(entry=>visible.has(entry.id));
 const points=useMemo(()=>{
  if(view!=='Chart')return [];
  const rows=new Map<string,Record<string,number|null>>();
  if(visible.has('portfolio')||visible.has('benchmark'))for(const point of drawdownHistory(observations,benchmark.points,asOf,period))rows.set(point.day,{portfolio:point.portfolio,benchmark:point.benchmark});
  for(const asset of assets){
   if(!visible.has(asset.id))continue;
   for(const point of wealthDrawdownHistory(asset.levels,asOf,period)){
    const row=rows.get(point.day)??{};row[asset.id]=point.drawdown;rows.set(point.day,row);
   }
  }
  const ids=['portfolio','benchmark',...assets.map(asset=>asset.id)].filter(id=>visible.has(id));
  return [...rows].sort(([a],[b])=>a.localeCompare(b)).map(([day,row])=>({day,...Object.fromEntries(ids.map(id=>[id,row[id]??null]))}));
 },[observations,benchmark.points,asOf,period,assets,visible,view]);
 const summaries=useMemo(()=>{
  if(view!=='Table')return [];
  const base=DRAWDOWN_PERIODS.map(option=>maximumDrawdown(drawdownHistory(observations,benchmark.points,asOf,option)));
  return [
   {id:'portfolio',label:'Portfolio',color:baseSeries[0].color,values:base.map(row=>row.portfolio)},
   {id:'benchmark',label:benchmarkLabel,color:baseSeries[1].color,values:base.map(row=>row.benchmark)},
   ...assets.map(asset=>({id:asset.id,label:asset.name,color:asset.color,values:DRAWDOWN_PERIODS.map(option=>maximumSeriesDrawdown(wealthDrawdownHistory(asset.levels,asOf,option).map(point=>point.drawdown)))})),
  ];
 },[baseSeries,benchmarkLabel,observations,benchmark.points,asOf,assets,view]);
 const available=new Set(active.filter(entry=>points.some(point=>typeof point[entry.id as keyof typeof point]==='number')).map(entry=>entry.id));
 const hasData=available.size>0;
 const inspected=useMemo(()=>{
  if(view!=='Chart'||!detailId)return null;
  const asset=assets.find(asset=>asset.id===detailId);
  if(asset&&!visible.has(detailId))return null;
  const entry=asset??baseSeries.find(entry=>entry.id===detailId);
  if(!entry)return null;
  const values=asset?wealthDrawdownHistory(asset.levels,asOf,period).map(point=>point.drawdown)
   :drawdownHistory(observations,benchmark.points,asOf,period).map(point=>point[detailId as 'portfolio'|'benchmark']);
  return {...entry,current:values.at(-1)??null,maximum:maximumSeriesDrawdown(values)};
 },[baseSeries,view,detailId,visible,assets,asOf,period,observations,benchmark.points]);
 const percentage=(value:number|null)=>value===null?'—':`${(Math.abs(value)<1e-8?0:value).toFixed(2)}%`;
 return <section className="premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7" aria-label={tr("Drawdown")}>
  <AnalysisChartControls title={tr("Drawdown")} help="Compares falls from previous highs using TWR in your reporting currency. Click a legend item to show or hide its line. Each period resets the peak at its starting point." view={view} onViewChange={setView} period={period} onPeriodChange={setPeriod} periodLabel="Drawdown period"/>
  <p className="mt-2 text-xs text-muted-foreground">{tr("TWR ·") + " "}{currency}</p>
  {view==='Chart' ? <>
   <div className="mt-4 h-[280px] w-full min-w-0 sm:h-[340px]" {...touch.containerProps}>{hasData?<ResponsiveContainer width="100%" height="100%"><ComposedChart data={points} margin={{left:0,right:4,top:10,bottom:0}}>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/><ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1.5}/>
    <XAxis dataKey="day" minTickGap={55} tick={{fontSize:10}} tickFormatter={value=>new Intl.DateTimeFormat(intl,{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(value))}/>
    <YAxis domain={['auto',0]} tickCount={8} width={48} tick={{fontSize:10}} tickFormatter={value=>`${value}%`}/>
    <Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="max-w-[min(320px,80vw)] rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p>{payload.map(item=><p key={String(item.dataKey)} style={{color:item.color}}>{item.name}: {typeof item.value==='number'?`${item.value.toFixed(2)}%`:'—'}</p>)}</div>}/>
    {active.map(entry=>entry.id==='portfolio'?<Area key={entry.id} dataKey={entry.id} name={entry.id === "portfolio" || entry.id === "benchmark" ? tr(entry.name) : entry.name} type="linear" stroke={entry.color} fill={entry.color} fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} connectNulls={false}/>:<Line key={entry.id} dataKey={entry.id} name={entry.id === "portfolio" || entry.id === "benchmark" ? tr(entry.name) : entry.name} type="linear" stroke={entry.color} strokeWidth={entry.id==='benchmark'?1.5:2} dot={false} isAnimationActive={false} connectNulls={false}/>)}
   </ComposedChart></ResponsiveContainer>:<div role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">{active.length?tr("Not enough data for this period."):tr("Choose an item in the legend to show its drawdown.")}</div>}</div>
   {hasData&&active.some(entry=>!available.has(entry.id))?<p role="status" className="mt-2 text-center text-xs text-muted-foreground">{tr("Some selected series have no data for this period.")}</p>:null}
   <AnalysisSeriesLegend entries={entries.filter(e=>['portfolio','benchmark'].includes(e.id)||visible.has(e.id))} available={available} selection={selection} label={tr("Drawdown series")} metric="Drawdown"/>
   <details className="relative mx-auto mt-2 w-fit"><summary className="cursor-pointer rounded-lg border border-border px-3 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-ring">{tr('Compare Assets')} ({assets.filter(a=>visible.has(a.id)).length})</summary><div className="absolute bottom-full left-1/2 z-40 mb-2 w-72 max-w-[85vw] -translate-x-1/2 rounded-xl border border-border bg-popover p-3 shadow-xl"><input aria-label={tr('Search Assets')} placeholder={tr('Search Assets')} value={assetSearch} onChange={e=>setAssetSearch(e.target.value)} className="mb-2 w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs"/><div className="max-h-56 overflow-y-auto overscroll-contain">{assets.filter(a=>a.name.toLocaleLowerCase().includes(assetSearch.toLocaleLowerCase())).map(a=><button type="button" role="checkbox" aria-checked={visible.has(a.id)} key={a.id} onClick={()=>selection.toggle(a.id)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><span aria-hidden className="size-2 rounded-full border" style={{borderColor:a.color,backgroundColor:visible.has(a.id)?a.color:'transparent'}}/>{a.name}</button>)}</div></div></details>
   {inspected?<div role="status" className="mt-3 text-center text-xs leading-5">
    <p className="font-medium" style={{color:inspected.color}}>{inspected.id === "portfolio" || inspected.id === "benchmark" ? tr(inspected.name) : inspected.name}</p>
    {inspected.maximum===null?<p className="text-muted-foreground">{tr("Not enough data for this period.")}</p>:<div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-muted-foreground"><p>{tr("Drawdown at Period End:") + " "}<span className="font-mono">{percentage(inspected.current)}</span></p><p>{tr("Maximum Drawdown:") + " "}<span className="font-mono">{percentage(inspected.maximum)}</span></p></div>}
   </div>:null}
  </> : <AnalysisSummaryTable caption={`Maximum drawdown in ${currency} for each full chart period. Includes Portfolio, the selected benchmark and every current holding, regardless of chart selection. A dash means insufficient history.`} rows={summaries}/>}
 </section>;
}
