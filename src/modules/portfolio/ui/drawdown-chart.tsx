"use client";
import { AnalysisChartControls, AnalysisSummaryTable, type AnalysisView } from "./analysis-chart-controls";
import { formatChartDay } from "../presentation/chart-date";
import {useMemo,useState} from 'react';
import {Area,CartesianGrid,ComposedChart,Line,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {drawdownHistory,maximumDrawdown,DRAWDOWN_PERIODS,type DrawdownPeriod} from '../domain/drawdown';
import type {TwrObservation} from '../domain/time-weighted-return';
import type {Sp500Benchmark} from '@/modules/quotes/application/sp500-benchmark';
import {PORTFOLIO_BENCHMARK_LABEL} from '../domain/return-comparison';
import {useReportingCurrency} from './reporting-currency-context';
import {useTouchTooltip} from './use-touch-tooltip';
export function DrawdownChart({observations,benchmark,asOf}:{observations:TwrObservation[];benchmark:Sp500Benchmark;asOf:string}){
 const currency=useReportingCurrency(),touch=useTouchTooltip();
 const [period,setPeriod]=useState<DrawdownPeriod>('All');
 const [view,setView]=useState<AnalysisView>('Chart');
 const summaries=useMemo(()=>DRAWDOWN_PERIODS.map(option=>maximumDrawdown(drawdownHistory(observations,benchmark.points,asOf,option))),[observations,benchmark.points,asOf]);
 const points=useMemo(()=>drawdownHistory(observations,benchmark.points,asOf,period),[observations,benchmark.points,asOf,period]);
 return <section className="premium-panel mt-6 min-w-0 overflow-hidden rounded-[24px] p-5 sm:p-7" aria-label="Drawdown">
  <AnalysisChartControls title="Drawdown" help="Shows how far your portfolio has fallen from its previous high." view={view} onViewChange={setView} period={period} onPeriodChange={setPeriod} periodLabel="Drawdown period"/>
  <p className="mt-2 text-xs text-muted-foreground">TWR · {currency}</p>
  {view==='Chart'?<>
  <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#12b5a5]"/>Portfolio</span><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[#a1a1aa]"/>{PORTFOLIO_BENCHMARK_LABEL}</span></div>
  <div className="mt-4 h-[280px] w-full min-w-0 sm:h-[340px]" {...touch.containerProps}>{points.length?<ResponsiveContainer width="100%" height="100%"><ComposedChart data={points} margin={{left:0,right:4,top:10,bottom:0}}>
   <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/><ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1.5}/>
   <XAxis dataKey="day" minTickGap={55} tick={{fontSize:10}} tickFormatter={value=>new Intl.DateTimeFormat('en-GB',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(value))}/>
   <YAxis domain={['auto',0]} tickCount={8} width={48} tick={{fontSize:10}} tickFormatter={value=>`${value}%`}/>
   <Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="rounded-xl border border-border bg-popover p-3 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p>{payload.map(item=><p key={String(item.dataKey)} style={{color:item.color}}>{item.name}: {typeof item.value==='number'?`${item.value.toFixed(2)}%`:'—'}</p>)}</div>}/>
   <Area dataKey="portfolio" name="Portfolio" type="linear" stroke="#12b5a5" fill="#12b5a5" fillOpacity={0.12} strokeWidth={2} isAnimationActive={false} connectNulls={false}/>
   <Line dataKey="benchmark" name={PORTFOLIO_BENCHMARK_LABEL} type="linear" stroke="#a1a1aa" strokeWidth={1.5} dot={false} isAnimationActive={false} connectNulls={false}/>
  </ComposedChart></ResponsiveContainer>:<p className="text-sm text-muted-foreground">More portfolio history is needed.</p>}</div>
  </>:<AnalysisSummaryTable caption={`Maximum drawdown in ${currency} for each chart period. Shorter histories use the available recorded period.`} rows={[
   {label:'Portfolio · Maximum Drawdown',values:summaries.map(row=>row.portfolio)},
   {label:`${PORTFOLIO_BENCHMARK_LABEL} · Maximum Drawdown`,values:summaries.map(row=>row.benchmark)},
  ]}/>}
 </section>;
}
