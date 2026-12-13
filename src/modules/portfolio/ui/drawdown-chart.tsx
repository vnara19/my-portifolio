"use client";
import { AnalysisChartControls, AnalysisSummaryTable, type AnalysisView } from "./analysis-chart-controls";
import { formatChartDay } from "../presentation/chart-date";
import {useMemo,useState} from 'react';
import {Area,CartesianGrid,ComposedChart,Line,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {drawdownHistory,wealthDrawdownHistory,maximumDrawdown,maximumSeriesDrawdown,DRAWDOWN_PERIODS,type DrawdownPeriod} from '../domain/drawdown';
import type {AssetDrawdownSeries} from '../domain/asset-drawdown';
import type {TwrObservation} from '../domain/time-weighted-return';
import type {Sp500Benchmark} from '@/modules/quotes/application/sp500-benchmark';
import {PORTFOLIO_BENCHMARK_LABEL} from '../domain/return-comparison';
import {useReportingCurrency} from './reporting-currency-context';
import {useTouchTooltip} from './use-touch-tooltip';
const baseSeries=[{id:'portfolio',name:'Portfolio',color:'#12b5a5'},{id:'benchmark',name:PORTFOLIO_BENCHMARK_LABEL,color:'#a1a1aa'}];
export function DrawdownChart({observations,benchmark,asOf,assets=[]}:{observations:TwrObservation[];benchmark:Sp500Benchmark;asOf:string;assets?:AssetDrawdownSeries[]}){
 const currency=useReportingCurrency(),touch=useTouchTooltip();
 const [period,setPeriod]=useState<DrawdownPeriod>('All');
 const [view,setView]=useState<AnalysisView>('Chart');
 const [visible,setVisible]=useState(()=>new Set(['portfolio','benchmark']));
 const [inspectedId,setInspectedId]=useState<string|null>(null);
 const [previewId,setPreviewId]=useState<string|null>(null);
 const [touchDetailId,setTouchDetailId]=useState<string|null>(null);
 const detailId=previewId??touchDetailId??inspectedId;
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
   {id:'benchmark',label:PORTFOLIO_BENCHMARK_LABEL,color:baseSeries[1].color,values:base.map(row=>row.benchmark)},
   ...assets.map(asset=>({id:asset.id,label:asset.name,color:asset.color,values:DRAWDOWN_PERIODS.map(option=>maximumSeriesDrawdown(wealthDrawdownHistory(asset.levels,asOf,option).map(point=>point.drawdown)))})),
  ];
 },[observations,benchmark.points,asOf,assets,view]);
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
 },[view,detailId,visible,assets,asOf,period,observations,benchmark.points]);
 const percentage=(value:number|null)=>value===null?'—':`${(Math.abs(value)<1e-8?0:value).toFixed(2)}%`;
 const toggle=(id:string)=>{
  setTouchDetailId(null);
  if(!baseSeries.some(entry=>entry.id===id))setInspectedId(visible.has(id)?null:id);
  setVisible(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next;});
 };
 return <section className="premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7" aria-label="Drawdown">
  <AnalysisChartControls title="Drawdown" help="Compares falls from previous highs using TWR in your reporting currency. Click a legend item to show or hide its line. Each period resets the peak at its starting point." view={view} onViewChange={setView} period={period} onPeriodChange={setPeriod} periodLabel="Drawdown period"/>
  <p className="mt-2 text-xs text-muted-foreground">TWR · {currency}</p>
  {view==='Chart'?<>
   <div className="mt-4 h-[280px] w-full min-w-0 sm:h-[340px]" {...touch.containerProps}>{hasData?<ResponsiveContainer width="100%" height="100%"><ComposedChart data={points} margin={{left:0,right:4,top:10,bottom:0}}>
    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/><ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1.5}/>
    <XAxis dataKey="day" minTickGap={55} tick={{fontSize:10}} tickFormatter={value=>new Intl.DateTimeFormat('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(value))}/>
    <YAxis domain={['auto',0]} tickCount={8} width={48} tick={{fontSize:10}} tickFormatter={value=>`${value}%`}/>
    <Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="max-w-[min(320px,80vw)] rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p>{payload.map(item=><p key={String(item.dataKey)} style={{color:item.color}}>{item.name}: {typeof item.value==='number'?`${item.value.toFixed(2)}%`:'—'}</p>)}</div>}/>
    {active.map(entry=>entry.id==='portfolio'?<Area key={entry.id} dataKey={entry.id} name={entry.name} type="linear" stroke={entry.color} fill={entry.color} fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} connectNulls={false}/>:<Line key={entry.id} dataKey={entry.id} name={entry.name} type="linear" stroke={entry.color} strokeWidth={entry.id==='benchmark'?1.5:2} dot={false} isAnimationActive={false} connectNulls={false}/>)}
   </ComposedChart></ResponsiveContainer>:<div role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">{active.length?'Not enough data for this period.':'Choose an item in the legend to show its drawdown.'}</div>}</div>
   {hasData&&active.some(entry=>!available.has(entry.id))?<p role="status" className="mt-2 text-center text-xs text-muted-foreground">Some selected series have no data for this period.</p>:null}
   <div role="group" aria-label="Drawdown series" className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 border-t border-border/50 pt-3">
    {entries.map(entry=>{
     const base=baseSeries.some(series=>series.id===entry.id);
     return <span key={entry.id} className="inline-flex min-w-0 max-w-full items-center">
      <button type="button" aria-pressed={visible.has(entry.id)} title={`${entry.name}${visible.has(entry.id)&&!available.has(entry.id)?' · Not enough data for this period.':''}`} onClick={()=>toggle(entry.id)}
       onPointerEnter={event=>{if(base&&event.pointerType==='mouse')setPreviewId(entry.id);}}
       onPointerLeave={()=>{if(base)setPreviewId(null);}}
       onPointerDown={event=>{if(event.pointerType==='touch')setPreviewId(null);}}
       onFocus={event=>{if(base&&event.currentTarget.matches(':focus-visible'))setPreviewId(entry.id);}}
       onBlur={()=>{if(base)setPreviewId(null);}}
       onKeyDown={event=>{if(event.key==='Escape'){setPreviewId(null);setTouchDetailId(null);}}}
       className={`flex min-h-8 min-w-0 max-w-full touch-manipulation select-none items-center gap-1.5 rounded px-1 text-left text-xs leading-5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary ${visible.has(entry.id)?'text-foreground':'text-muted-foreground'}`}>
       <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border" style={{borderColor:entry.color,backgroundColor:visible.has(entry.id)?entry.color:'transparent'}}/><span className="min-w-0 break-words">{entry.name}</span>
      </button>
      {base?<button type="button" aria-label={`Drawdown details for ${entry.name}`} aria-pressed={touchDetailId===entry.id} onClick={()=>{setPreviewId(null);setTouchDetailId(previous=>previous===entry.id?null:entry.id);}} className="hidden min-h-9 min-w-9 shrink-0 touch-manipulation select-none items-center justify-center rounded text-muted-foreground active:bg-muted focus-visible:outline-2 focus-visible:outline-primary [@media(hover:none)]:inline-flex [@media(any-pointer:coarse)]:inline-flex"><span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full border border-current text-[10px] font-semibold">i</span></button>:null}
     </span>;
    })}
   </div>
   {inspected?<div role="status" className="mt-3 text-center text-xs leading-5">
    <p className="font-medium" style={{color:inspected.color}}>{inspected.name}</p>
    {inspected.maximum===null?<p className="text-muted-foreground">Not enough data for this period.</p>:<div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-muted-foreground"><p>Drawdown at Period End: <span className="font-mono">{percentage(inspected.current)}</span></p><p>Maximum Drawdown: <span className="font-mono">{percentage(inspected.maximum)}</span></p></div>}
   </div>:null}
  </>:<AnalysisSummaryTable caption={`Maximum drawdown in ${currency} for each full chart period. Includes Portfolio, S&P 500 and every current holding, regardless of chart selection. A dash means insufficient history.`} rows={summaries}/>}
 </section>;
}
