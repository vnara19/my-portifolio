"use client";
import type {AssetRiskSummary} from '../domain/asset-risk-return';
import {useMemo,useState} from 'react';
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Scatter,ScatterChart,Tooltip,XAxis,YAxis} from 'recharts';
import type {MonthlyProfitability} from '../domain/overview-analytics';
import type {TwrObservation} from '../domain/time-weighted-return';
import type {Sp500Benchmark} from '@/modules/quotes/application/sp500-benchmark';
import {quantitativeMetrics,QUANTITATIVE_PERIODS,type QuantitativePeriod} from '../domain/quantitative-metrics';
import {pairedDailyReturns,dailyRollingVolatility,dailyVolatilityForPeriod} from '../domain/volatility';
import {PORTFOLIO_BENCHMARK_LABEL} from '../domain/return-comparison';
import {formatChartDay} from '../presentation/chart-date';
import {useReportingCurrency} from './reporting-currency-context';
import {useTouchTooltip} from './use-touch-tooltip';
import {AnalysisChartControls,AnalysisSummaryTable,type AnalysisView} from './analysis-chart-controls';
const panel='premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7';
const pct=(value:number|null)=>value===null?'—':`${value.toFixed(2)}%`;
const colors=['#12b5a5','#a1a1aa'];
export function RiskReturnVolatility({rows,observations,benchmark,rate,asOf,assets=[]}:{assets?:AssetRiskSummary[];rows:MonthlyProfitability[];observations:TwrObservation[];benchmark:Sp500Benchmark;rate:number|null;asOf:string}){
 const currency=useReportingCurrency(),touch=useTouchTooltip(),riskTouch=useTouchTooltip();
 const [volatilityPeriod,setVolatilityPeriod]=useState<QuantitativePeriod>('All');
 const [period,setPeriod]=useState<QuantitativePeriod>('All'),[view,setView]=useState<AnalysisView>('Chart');
 const [riskView,setRiskView]=useState<AnalysisView>('Chart');
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const riskSummaries=useMemo(()=>QUANTITATIVE_PERIODS.map(option=>quantitativeMetrics(rows,observations,benchmark.points,rate,option)),[rows,observations,benchmark.points,rate]);
 const metrics=useMemo(()=>quantitativeMetrics(rows,observations,benchmark.points,rate,period),[rows,observations,benchmark.points,rate,period]);
 const points=['portfolio','benchmark'].map((series,i)=>{const key=series as 'portfolio'|'benchmark',risk=metrics.metrics.find(m=>m.key==='deviation')?.[key],growth=metrics.metrics.find(m=>m.key==='annualized')?.[key];return {id:key,name:i===0?'Portfolio':PORTFOLIO_BENCHMARK_LABEL,risk:risk??null,growth:growth??null,color:colors[i]};});
 const assetSummaries=assets;
 const index=QUANTITATIVE_PERIODS.indexOf(period);
 const entries=[...points,...assetSummaries.map(asset=>({...asset,...asset.periods[index]}))];
 const plotted=entries.filter((point):point is typeof point & {risk:number;growth:number}=>point.risk!==null&&point.growth!==null);
 const selectedPoint=entries.find(point=>point.id===selectedId);
 const daily=useMemo(()=>pairedDailyReturns(observations,benchmark.points,asOf),[observations,benchmark.points,asOf]);
 const history=useMemo(()=>dailyRollingVolatility(daily,asOf,volatilityPeriod),[daily,asOf,volatilityPeriod]);
 const comparisons=useMemo(()=>QUANTITATIVE_PERIODS.map(option=>dailyVolatilityForPeriod(daily,asOf,option)),[daily,asOf]);
 return <>
 <section className={panel} aria-label="Risk vs. Return">
  <AnalysisChartControls title="Risk vs. Return" help="Compares return and risk for your portfolio, the S&P 500 and current holdings in your reporting currency. Uses completed monthly returns; All uses each investment’s available history." view={riskView} onViewChange={setRiskView} period={period} onPeriodChange={setPeriod} periodLabel="Risk and return period"/>
  <p className="mt-2 text-xs text-muted-foreground">TWR · {currency}</p>
  {riskView==='Chart'?<>
  <div className="mt-4 h-[300px] w-full min-w-0 sm:h-[340px]" {...riskTouch.containerProps}>{plotted.length?<ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{left:0,right:16,top:15,bottom:25}}><CartesianGrid stroke="var(--border)" strokeDasharray="3 5"/><XAxis type="number" dataKey="risk" name="Annualized risk" unit="%" tick={{fontSize:10}} domain={[0,'auto']} tickCount={9} minTickGap={20} label={{value:'Annualized Risk (%)',position:'bottom',fontSize:11}}/><YAxis type="number" dataKey="growth" name="Annualized return" unit="%" width={60} tickCount={9} interval={0} minTickGap={20} tick={{fontSize:10}} label={{value:'Annualized Return (%)',angle:-90,position:'insideLeft',fontSize:11}}/><Tooltip cursor={false} content={({active,payload})=>{const point=payload?.[0]?.payload as typeof plotted[number]|undefined;return active&&point?<div className="rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p style={{color:point.color}}>{point.name}</p><p>Annualized Return: {pct(point.growth)}</p><p>Annualized Risk: {pct(point.risk)}</p></div>:null;}}/>{plotted.map(point=><Scatter key={point.id} name={point.name} data={[point]} fill={point.color} opacity={selectedId&&selectedId!==point.id?0.35:1} onClick={()=>setSelectedId(previous=>previous===point.id?null:point.id)} isAnimationActive={false}/>)}</ScatterChart></ResponsiveContainer>:<div role="status" className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">Not enough data for this period.</div>}</div>
  <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">{entries.map(point=><button type="button" key={point.id} aria-pressed={selectedId===point.id} title={point.risk===null||point.growth===null?`${point.name}: Not enough data for this period.`:point.name} className="flex min-h-9 items-center gap-1.5 rounded px-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary" onClick={()=>setSelectedId(previous=>previous===point.id?null:point.id)}><span className="size-2 rounded-full" style={{backgroundColor:point.color,opacity:point.risk===null||point.growth===null?0.35:1}}/>{point.name}</button>)}</div>
  {selectedPoint?<div role="status" className="mt-3 text-center text-xs leading-5"><p style={{color:selectedPoint.color}}>{selectedPoint.name}</p>{selectedPoint.risk===null||selectedPoint.growth===null?<p className="text-muted-foreground">Not enough data for this period.</p>:<p className="text-muted-foreground">Annualized Return: {pct(selectedPoint.growth)} · Annualized Risk: {pct(selectedPoint.risk)}</p>}</div>:null}
  </>:<AnalysisSummaryTable caption={`Annualized return and risk in ${currency}, calculated from paired completed months. A dash means insufficient history.`} rows={(['portfolio','benchmark'] as const).flatMap((key,i)=>[
   {label:`${i===0?'Portfolio':PORTFOLIO_BENCHMARK_LABEL} · Annualized Return`,values:riskSummaries.map(result=>result.metrics.find(metric=>metric.key==='annualized')?.[key]??null)},
   {label:`${i===0?'Portfolio':PORTFOLIO_BENCHMARK_LABEL} · Annualized Risk`,values:riskSummaries.map(result=>result.metrics.find(metric=>metric.key==='deviation')?.[key]??null)},
  ]).concat(assetSummaries.flatMap(asset=>[
   {label:`${asset.name} · Annualized Return`,values:asset.periods.map(result=>result.growth)},
   {label:`${asset.name} · Annualized Risk`,values:asset.periods.map(result=>result.risk)},
  ]))}/>}
 </section>
 <section className={panel} aria-label="Volatility">
  <AnalysisChartControls title="Volatility" help="Shows how much investment returns swing up and down." view={view} onViewChange={setView} period={volatilityPeriod} onPeriodChange={setVolatilityPeriod} periodLabel="Volatility period"/>
  <p className="mt-2 text-xs text-muted-foreground">TWR · {currency}</p>
  {view==='Chart'?<><div className="mt-4 h-[280px] w-full min-w-0 sm:h-[340px]" {...touch.containerProps}>{history.length?<ResponsiveContainer width="100%" height="100%"><LineChart data={history} margin={{left:0,right:8,top:10,bottom:0}}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/><XAxis dataKey="day" minTickGap={55} tick={{fontSize:10}} tickFormatter={day=>new Intl.DateTimeFormat('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(day))}/><YAxis domain={[0,'auto']} tickCount={10} interval={0} minTickGap={20} width={48} tick={{fontSize:10}} tickFormatter={value=>`${value}%`}/><Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p>{payload.map(item=><p key={String(item.dataKey)} style={{color:item.color}}>{item.name}: {pct(typeof item.value==='number'?item.value:null)}</p>)}</div>}/><Line dataKey="portfolio" name="Portfolio" stroke={colors[0]} dot={false} strokeWidth={2} isAnimationActive={false} connectNulls={false}/><Line dataKey="benchmark" name={PORTFOLIO_BENCHMARK_LABEL} stroke={colors[1]} dot={false} strokeWidth={1.5} isAnimationActive={false} connectNulls={false}/></LineChart></ResponsiveContainer>:<p className="text-sm text-muted-foreground">Insufficient history for this period.</p>}</div><div className="mt-3 flex justify-center gap-4 text-xs text-muted-foreground">{['Portfolio',PORTFOLIO_BENCHMARK_LABEL].map((name,i)=><span key={name} className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{backgroundColor:colors[i]}}/>{name}</span>)}</div></>:<AnalysisSummaryTable caption={`Annualized daily volatility in ${currency} for each full calendar period. A dash means insufficient history.`} rows={[
   {label:'Portfolio',values:comparisons.map(row=>row.portfolio)},
   {label:PORTFOLIO_BENCHMARK_LABEL,values:comparisons.map(row=>row.benchmark)},
  ]}/>}

 </section>
 </>;
}
