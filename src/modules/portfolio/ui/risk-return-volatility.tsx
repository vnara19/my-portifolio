"use client";
import {useSmallScreen} from "./use-small-screen";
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
import {useTouchTooltip} from './use-touch-tooltip';
import {AnalysisSeriesLegend,useAnalysisSeriesSelection} from './analysis-series-legend';
import {AnalysisChartControls} from './analysis-chart-controls';
const panel='premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-3 sm:p-7';
const pct=(value:number|null)=>value===null?'—':`${value.toFixed(2)}%`;
const colors=['#12b5a5','#a1a1aa'];
export function RiskReturnVolatility({rows,observations,benchmark,asOf,assets=[],dailyAssets=[],includeVolatility=true}:{includeVolatility?:boolean;dailyAssets?:AssetDrawdownSeries[];assets?:AssetRiskSummary[];rows:MonthlyProfitability[];observations:TwrObservation[];benchmark:Sp500Benchmark;asOf:string}){
 const tr = useT();
 const mobile=useSmallScreen();
 const benchmarkLabel=useBenchmarkLabel();

 const riskTouch=useTouchTooltip();
 const [period,setPeriod]=useState<QuantitativePeriod>('All');
 const selection=useAnalysisSeriesSelection(true),selectedId=selection.detailId;
 const metrics=useMemo(()=>riskReturnStatistics(rows,period),[rows,period]);
 const points=['portfolio','benchmark'].map((series,i)=>{const key=series as 'portfolio'|'benchmark';return {id:key,name:i===0?'Portfolio':benchmarkLabel,...metrics[key],color:colors[i]};});
 const assetSummaries=assets;
 const index=QUANTITATIVE_PERIODS.indexOf(period);
 const entries=[...points,...assetSummaries.map(asset=>({...asset,...asset.periods[index]}))];
 const plotted=entries.filter((point):point is typeof point & {risk:number;growth:number}=>point.risk!==null&&point.growth!==null);
 const selectedPoint=entries.find(point=>point.id===selectedId);
 return <>
 <section className={panel} aria-label={tr("Risk vs. Return")}>
  <AnalysisChartControls title={tr("Risk vs. Return")} help="Compares annualized return and risk: higher points mean higher returns; points farther right mean larger fluctuations. Uses TWR returns." period={period} onPeriodChange={setPeriod} periodLabel="Risk and return period"/>
  {mobile?<p className="mt-3 text-[9px] text-muted-foreground">{tr("Return (%)")}</p>:null}
  <div className="mt-4 h-[300px] w-full min-w-0 sm:h-[340px]" {...riskTouch.containerProps}>{plotted.length ? <ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{left:0,right:mobile?4:16,top:15,bottom:mobile?16:25}}><CartesianGrid stroke="var(--border)" strokeDasharray="3 5"/><XAxis type="number" dataKey="risk" name={tr("Annualized risk")} unit="%" tick={{fontSize:mobile?9:10}} domain={[0,'auto']} tickCount={9} minTickGap={20} label={{value:tr(mobile?'Risk (%)':'Annualized Risk (%)'),position:'bottom',fontSize:mobile?9:11}}/><YAxis type="number" dataKey="growth" name={tr("Annualized return")} unit="%" width={mobile?32:60} tickCount={9} interval={0} minTickGap={20} tick={{fontSize:mobile?9:10}} label={mobile?undefined:{value:tr('Annualized Return (%)'),angle:-90,position:'insideLeft',fontSize:11}}/><Tooltip cursor={false} content={({active,payload})=>{const point=payload?.[0]?.payload as typeof plotted[number]|undefined;return active&&point?<div className="rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p style={{color:point.color}}>{["portfolio","benchmark"].includes(point.id) ? tr(point.name) : point.name}</p><p>{tr("Annualized Return:") + " "}{pct(point.growth)}</p><p>{tr("Annualized Risk:") + " "}{pct(point.risk)}</p></div>:null;}}/>{plotted.map(point=><Scatter key={point.id} name={point.name} data={[point]} fill={point.color} opacity={selectedId&&selectedId!==point.id?0.35:1} onMouseEnter={()=>selection.setPreviewId(point.id)} onMouseLeave={()=>selection.setPreviewId(null)} isAnimationActive={false}/>)}</ScatterChart></ResponsiveContainer> : <div role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">{tr("Not enough data for this period.")}</div>}</div>
  <AnalysisSeriesLegend compact entries={entries} available={new Set(plotted.map(p=>p.id))} selection={selection} label={tr('Risk and return series')} metric="Risk vs. Return"/>

  {selectedPoint ? <div role="status" className="mt-3 text-center text-xs leading-5"><p style={{color:selectedPoint.color}}>{["portfolio","benchmark"].includes(selectedPoint.id)?tr(selectedPoint.name):selectedPoint.name}</p>{selectedPoint.risk===null||selectedPoint.growth===null?<p className="text-muted-foreground">{tr("Not enough data for this period.")}</p>:<p className="text-muted-foreground">{tr("Annualized Return:") + " "}{pct(selectedPoint.growth)} {" " + tr("· Annualized Risk:") + " "}{pct(selectedPoint.risk)}</p>}</div> : null}

 </section>
 {includeVolatility?<VolatilityChart observations={observations} benchmark={benchmark} asOf={asOf} assets={dailyAssets}/>:null}
 </>;
}
