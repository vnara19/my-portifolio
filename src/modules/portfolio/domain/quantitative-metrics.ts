import { monthlyRiskFreeRate } from './risk-free-rate';
import { riskMetrics, type MonthlyProfitability } from './overview-analytics';
import { timeWeightedReturns, type TwrObservation } from './time-weighted-return';
import type { BenchmarkPoint } from '@/modules/quotes/application/sp500-benchmark';

export const QUANTITATIVE_PERIODS = ['YTD','1Y','3Y','5Y','10Y','All'] as const;
export type QuantitativePeriod = typeof QUANTITATIVE_PERIODS[number];
export type QuantitativeMetric = {key:string;portfolio:number|null;benchmark:number|null};
const mean=(a:number[])=>a.reduce((s,n)=>s+n,0)/a.length;
const geometric=(a:number[])=>a.length&&a.every(r=>Number.isFinite(r)&&r>=-1)?(Math.pow(a.reduce((f,r)=>f*(1+r),1),12/a.length)-1)*100:null;
const deviation=(a:number[])=>a.length>1?Math.sqrt(a.reduce((s,v)=>s+(v-mean(a))**2,0)/(a.length-1)):null;
const monthEndBefore=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1,0)).toISOString().slice(0,10);
const monthEnd=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
function drawdown(levels:(number|null)[]) {
 if(!levels.length||levels.some(n=>n===null||!Number.isFinite(n)||n<0))return null;
 let peak=levels[0]!,worst=0;
 if(peak<=0)return null;
 for(const value of levels){peak=Math.max(peak,value!);worst=Math.min(worst,value!/peak-1);}
 return worst*100;
}
function portfolioDrawdown(points:TwrObservation[],from:string,through:string){
 const baseline=points.findLast(p=>p.day<=from),window=points.filter(p=>p.day>from&&p.day<=through);
 if(!baseline||baseline.day!==from||!window.length||window.at(-1)?.day!==through)return null;
 return drawdown(timeWeightedReturns([{...baseline,flow:0,inflow:0,outflow:0},...window]).map(p=>p.percent===null?null:1+p.percent/100));
}
function benchmarkDrawdown(points:BenchmarkPoint[],from:string,through:string){
 const baseline=points.findLast(p=>p.day<=from),window=points.filter(p=>p.day>from&&p.day<=through);
 const end=window.at(-1);
 if(!baseline||!end||Date.parse(from)-Date.parse(baseline.day)>7*86400000||Date.parse(through)-Date.parse(end.day)>7*86400000)return null;
 return drawdown([baseline,...window].map(p=>p.value));
}
function completedReturnWindow(rows:MonthlyProfitability[],period:QuantitativePeriod){
 const completed=rows.filter(row=>row.complete).sort((a,b)=>a.month.localeCompare(b.month));
 const year=[...rows].sort((a,b)=>a.month.localeCompare(b.month)).at(-1)?.month.slice(0,4);
 const eligible=period==='YTD'?completed.filter(row=>row.month.slice(0,4)===year):completed;
 const count=period==='All'||period==='YTD'?eligible.length:Number(period.slice(0,-1))*12;
 const selected=count?eligible.slice(-count):[];
 const from=selected.length?monthEndBefore(selected[0].month):null,through=selected.length?monthEnd(selected.at(-1)!.month):null;
 const contiguous=selected.every((row,i)=>i===0||monthEndBefore(row.month)===monthEnd(selected[i-1].month));
 const available=!(count<2||selected.length<count||!contiguous||selected.some(r=>r.portfolio===null||r.benchmark===null||!Number.isFinite(r.portfolio)||!Number.isFinite(r.benchmark)||r.portfolio! < -100||r.benchmark! < -100));
 return {selected,from,through,available};
}

/** Scatter-only statistics: no drawdown, CAPM, risk-free ratios or daily-series traversal. */
export function riskReturnStatistics(rows:MonthlyProfitability[],period:QuantitativePeriod='All'){
 const window=completedReturnWindow(rows,period);
 const empty={risk:null as number|null,growth:null as number|null};
 const statistics=(key:'portfolio'|'benchmark')=>{
  if(!window.available)return {...empty};
  const values=window.selected.map(row=>row[key]!/100);
  const risk=deviation(values)!*Math.sqrt(12)*100,growth=geometric(values);
  return {risk:Number.isFinite(risk)?risk:null,growth:growth!==null&&Number.isFinite(growth)?growth:null};
 };
 return {portfolio:statistics('portfolio'),benchmark:statistics('benchmark')};
}

/** Paired completed calendar months; no omission of missing months or partial-period extrapolation. */
export function quantitativeMetrics(rows:MonthlyProfitability[],observations:TwrObservation[],benchmark:BenchmarkPoint[],annualRate:number|null,period:QuantitativePeriod='All'){
 const {selected,from,through,available}=completedReturnWindow(rows,period);
 const keys=['annualized','deviation','drawdown','correlation','beta','alpha','sharpe','sortino','active','upside','downside','positive'];
 const empty=keys.map(key=>({key,portfolio:null,benchmark:null}));
 if(!available)return {metrics:empty,months:selected.length,from,through,available:false};
 const p=selected.map(r=>r.portfolio!/100),b=selected.map(r=>r.benchmark!/100),pm=mean(p),bm=mean(b);
 const ps=deviation(p)!,bs=deviation(b)!;
 const covariance=p.reduce((sum,v,i)=>sum+(v-pm)*(b[i]-bm),0)/(p.length-1);
 const beta=bs>1e-12?covariance/(bs*bs):null;
 const correlation=ps>1e-12&&bs>1e-12?Math.max(-1,Math.min(1,covariance/(ps*bs))):null;
 const annualP=geometric(p),annualB=geometric(b),risks=riskMetrics(selected,annualRate);
 const capture=(up:boolean)=>{
  const indices=b.flatMap((v,i)=>(up?v>0:v<0)?[i]:[]);
  const market=geometric(indices.map(i=>b[i])),portfolio=geometric(indices.map(i=>p[i]));
  return market!==null&&portfolio!==null&&Math.abs(market)>1e-10?portfolio/market*100:null;
 };
 const monthlyRate=monthlyRiskFreeRate(annualRate);
 const metrics:QuantitativeMetric[]=[
  {key:'annualized',portfolio:annualP,benchmark:annualB},
  {key:'deviation',portfolio:ps*Math.sqrt(12)*100,benchmark:bs*Math.sqrt(12)*100},
  {key:'drawdown',portfolio:portfolioDrawdown(observations,from!,through!),benchmark:benchmarkDrawdown(benchmark,from!,through!)},
  {key:'correlation',portfolio:correlation,benchmark:bs>1e-12?1:null},
  {key:'beta',portfolio:beta,benchmark:bs>1e-12?1:null},
  {key:'alpha',portfolio:monthlyRate!==null&&beta!==null?(pm-monthlyRate!-beta*(bm-monthlyRate!))*1200:null,benchmark:monthlyRate!==null&&beta!==null?0:null},
  {key:'sharpe',portfolio:risks.sharpe,benchmark:risks.benchmarkSharpe},
  {key:'sortino',portfolio:risks.sortino,benchmark:risks.benchmarkSortino},
  {key:'active',portfolio:annualP!==null&&annualB!==null?annualP-annualB:null,benchmark:annualB!==null?0:null},
  {key:'upside',portfolio:capture(true),benchmark:b.some(v=>v>0)?100:null},
  {key:'downside',portfolio:capture(false),benchmark:b.some(v=>v<0)?100:null},
  {key:'positive',portfolio:p.filter(v=>v>0).length/p.length*100,benchmark:b.filter(v=>v>0).length/b.length*100},
 ];
 return {metrics:metrics.map(m=>({...m,portfolio:m.portfolio!==null&&Number.isFinite(m.portfolio)?m.portfolio:null,benchmark:m.benchmark!==null&&Number.isFinite(m.benchmark)?m.benchmark:null})),months:selected.length,from,through,available:true};
}
