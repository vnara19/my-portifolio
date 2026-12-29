"use client";
import { useBenchmarkLabel } from "./benchmark-context";
import { useT } from "@/lib/i18n/provider";

import {VolatilityChart} from "./volatility-chart";
import type {AssetDrawdownSeries} from "../domain/asset-drawdown";
import type {AssetRiskSummary} from '../domain/asset-risk-return';
import {useMemo,useState} from 'react';
import {CartesianGrid,ResponsiveContainer,Scatter,ScatterChart,Tooltip,XAxis,YAxis} from 'recharts';
import type {MonthlyProfitability} from '../domain/overview-analytics';
import type {TwrObservation} from '../domain/time-weighted-return';
import type {Sp500Benchmark} from '@/modules/quotes/application/sp500-benchmark';
import {riskReturnStatistics,QUANTITATIVE_PERIODS,type QuantitativePeriod} from '../domain/quantitative-metrics';
import {useReportingCurrency} from './reporting-currency-context';
import {useTouchTooltip} from './use-touch-tooltip';
import {AnalysisChartControls} from './analysis-chart-controls';
const panel='premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7';
const pct=(value:number|null)=>value===null?'—':`${value.toFixed(2)}%`;
const colors=['#12b5a5','#a1a1aa'];
export function RiskReturnVolatility({rows,observations,benchmark,asOf,assets=[],dailyAssets=[],includeVolatility=true}:{includeVolatility?:boolean;dailyAssets?:AssetDrawdownSeries[];assets?:AssetRiskSummary[];rows:MonthlyProfitability[];observations:TwrObservation[];benchmark:Sp500Benchmark;asOf:string}){
 const tr = useT();
 const benchmarkLabel=useBenchmarkLabel();

 const currency=useReportingCurrency(),riskTouch=useTouchTooltip();
 const [period,setPeriod]=useState<QuantitativePeriod>('All');
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const metrics=useMemo(()=>riskReturnStatistics(rows,period),[rows,period]);
 const points=['portfolio','benchmark'].map((series,i)=>{const key=series as 'portfolio'|'benchmark';return {id:key,name:i===0?'Portfolio':benchmarkLabel,...metrics[key],color:colors[i]};});
 const assetSummaries=assets;
 const index=QUANTITATIVE_PERIODS.indexOf(period);
 const entries=[...points,...assetSummaries.map(asset=>({...asset,...asset.periods[index]}))];
 const plotted=entries.filter((point):point is typeof point & {risk:number;growth:number}=>point.risk!==null&&point.growth!==null);
 const selectedPoint=entries.find(point=>point.id===selectedId);
 return <>
 <section className={panel} aria-label={tr("Risk vs. Return")}>
  <AnalysisChartControls title={tr("Risk vs. Return")} help="Compares return and risk for your portfolio, the selected benchmark and current holdings in your reporting currency. Uses completed monthly returns; All uses each investment’s available history." period={period} onPeriodChange={setPeriod} periodLabel="Risk and return period"/>
  <p className="mt-2 text-xs text-muted-foreground">{tr("TWR ·") + " "}{currency}</p>
  <div className="mt-4 h-[300px] w-full min-w-0 sm:h-[340px]" {...riskTouch.containerProps}>{plotted.length ? <ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{left:0,right:16,top:15,bottom:25}}><CartesianGrid stroke="var(--border)" strokeDasharray="3 5"/><XAxis type="number" dataKey="risk" name={tr("Annualized risk")} unit="%" tick={{fontSize:10}} domain={[0,'auto']} tickCount={9} minTickGap={20} label={{value:tr('Annualized Risk (%)'),position:'bottom',fontSize:11}}/><YAxis type="number" dataKey="growth" name={tr("Annualized return")} unit="%" width={60} tickCount={9} interval={0} minTickGap={20} tick={{fontSize:10}} label={{value:tr('Annualized Return (%)'),angle:-90,position:'insideLeft',fontSize:11}}/><Tooltip cursor={false} content={({active,payload})=>{const point=payload?.[0]?.payload as typeof plotted[number]|undefined;return active&&point?<div className="rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p style={{color:point.color}}>{["portfolio","benchmark"].includes(point.id) ? tr(point.name) : point.name}</p><p>{tr("Annualized Return:") + " "}{pct(point.growth)}</p><p>{tr("Annualized Risk:") + " "}{pct(point.risk)}</p></div>:null;}}/>{plotted.map(point=><Scatter key={point.id} name={point.name} data={[point]} fill={point.color} opacity={selectedId&&selectedId!==point.id?0.35:1} onClick={()=>setSelectedId(previous=>previous===point.id?null:point.id)} isAnimationActive={false}/>)}</ScatterChart></ResponsiveContainer> : <div role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">{tr("Not enough data for this period.")}</div>}</div>
  <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">{entries.map(point=><button type="button" key={point.id} aria-pressed={selectedId===point.id} title={point.risk===null||point.growth===null ? tr("{0}: Not enough data for this period.", {"0": String(point.name)}) : point.name} className="flex min-h-9 items-center gap-1.5 rounded px-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary" onClick={()=>setSelectedId(previous=>previous===point.id?null:point.id)}><span className="size-2 rounded-full" style={{backgroundColor:point.color,opacity:point.risk===null||point.growth===null?0.35:1}}/>{point.name}</button>)}</div>
  {selectedPoint ? <div role="status" className="mt-3 text-center text-xs leading-5"><p style={{color:selectedPoint.color}}>{selectedPoint.name}</p>{selectedPoint.risk===null||selectedPoint.growth===null?<p className="text-muted-foreground">{tr("Not enough data for this period.")}</p>:<p className="text-muted-foreground">{tr("Annualized Return:") + " "}{pct(selectedPoint.growth)} {" " + tr("· Annualized Risk:") + " "}{pct(selectedPoint.risk)}</p>}</div> : null}

 </section>
 {includeVolatility?<VolatilityChart observations={observations} benchmark={benchmark} asOf={asOf} assets={dailyAssets}/>:null}
 </>;
}
