import type { MonthlyProfitability } from './overview-analytics';

export const VOLATILITY_WINDOWS = ['YTD','12M','24M','All'] as const;
export type VolatilityWindow = typeof VOLATILITY_WINDOWS[number];
/** Sample standard deviation of completed monthly returns, annualized consistently with Quantitative Metrics. */
export function annualizedVolatility(values:number[]):number|null {
 if(values.length<2||values.some(v=>!Number.isFinite(v)||v < -100))return null;
 const mean=values.reduce((sum,v)=>sum+v,0)/values.length;
 return Math.sqrt(values.reduce((sum,v)=>sum+(v-mean)**2,0)/(values.length-1))*Math.sqrt(12);
}
function paired(rows:MonthlyProfitability[]) {
 return rows.filter(row=>row.complete).sort((a,b)=>a.month.localeCompare(b.month));
}
function measure(rows:MonthlyProfitability[]) {
 const contiguous=rows.every((row,i)=>i===0||new Date(Date.UTC(Number(rows[i-1].month.slice(0,4)),Number(rows[i-1].month.slice(5,7)),1)).toISOString().slice(0,7)===row.month);
 if(!contiguous||rows.some(row=>row.portfolio===null||row.benchmark===null))return {portfolio:null,benchmark:null};
 return {portfolio:annualizedVolatility(rows.map(r=>r.portfolio!)),benchmark:annualizedVolatility(rows.map(r=>r.benchmark!))};
}
export function volatilityComparison(rows:MonthlyProfitability[],asOf:string,window:VolatilityWindow){
 const completed=paired(rows).filter(r=>r.month<asOf.slice(0,7));
 const selected=window==='All'?completed:window==='YTD'?completed.filter(r=>r.month.slice(0,4)===asOf.slice(0,4)):completed.slice(-Number(window.slice(0,-1)));
 if((window==='12M'||window==='24M')&&selected.length!==Number(window.slice(0,-1)))return {portfolio:null,benchmark:null};
 return measure(selected);
}
/** Each plotted point uses the preceding 12 completed calendar months; never fills missing months with zero. */
export function rollingVolatility(rows:MonthlyProfitability[],asOf:string){
 const completed=paired(rows).filter(r=>r.month<asOf.slice(0,7));
 return completed.slice(11).map((row,i)=>({day:new Date(Date.UTC(Number(row.month.slice(0,4)),Number(row.month.slice(5,7)),0)).toISOString().slice(0,10),...measure(completed.slice(i,i+12))}));
}


import {timeWeightedReturns,type TwrObservation} from './time-weighted-return';
import type {BenchmarkPoint} from '@/modules/quotes/application/sp500-benchmark';
import {analysisPeriodStart,type WealthPoint,type DrawdownPeriod} from './drawdown';
export type DailyReturnPair={day:string;from:string;portfolio:number|null;benchmark:number|null};
/** Sample both series on actual benchmark sessions. Weekend portfolio gains are retained in the next session. */
export function pairedDailyReturns(observations:TwrObservation[],benchmark:BenchmarkPoint[],asOf:string):DailyReturnPair[]{
 const levels=timeWeightedReturns(observations.filter(p=>p.day<=asOf)).map(point=>({day:point.day,value:point.percent===null?null:1+point.percent/100}));
 return pairedWealthReturns(levels,benchmark,asOf);
}
/** Already-normalized reporting-currency wealth, using exactly the portfolio session convention. */
export function pairedWealthReturns(levels:WealthPoint[],benchmark:BenchmarkPoint[],asOf:string):DailyReturnPair[]{
 const history=levels.filter(point=>point.day<=asOf);
 const byDay=new Map(history.map(point=>[point.day,point.value]));
 const market=[...benchmark].filter(p=>p.day<=asOf&&p.day>=history[0]?.day).sort((a,b)=>a.day.localeCompare(b.day));
 return market.slice(1).map((current,i)=>{
  const previous=market[i],p=byDay.get(current.day),before=byDay.get(previous.day);
  const valid=Date.parse(current.day)-Date.parse(previous.day)<=7*86400000;
  return {day:current.day,from:previous.day,portfolio:valid&&p!=null&&before!=null&&before>0?(p/before-1)*100:null,benchmark:valid&&current.value>0&&previous.value>0?(current.value/previous.value-1)*100:null};
 });
}
function dailyMeasure(rows:DailyReturnPair[]){
 if(rows.some(row=>row.portfolio===null||row.benchmark===null))return {portfolio:null,benchmark:null};
 const annual=(values:number[])=>{const monthly=annualizedVolatility(values);return monthly===null?null:monthly*Math.sqrt(252/12);};
 return {portfolio:annual(rows.map(r=>r.portfolio!)),benchmark:annual(rows.map(r=>r.benchmark!))};
}
/** 21 actual market-session returns, annualized with 252 sessions; date controls only change the visible range. */
export function dailyRollingVolatility(rows:DailyReturnPair[],asOf:string,period:DrawdownPeriod='All'){
 const cutoff=analysisPeriodStart(asOf,period);
 if(cutoff&&(!rows.length||rows[0].from>cutoff))return [];
 return rows.slice(20).map((row,i)=>({day:row.day,...dailyMeasure(rows.slice(i,i+21))})).filter(row=>!cutoff||row.day>cutoff);
}
export function dailyVolatilityComparison(rows:DailyReturnPair[],asOf:string,window:VolatilityWindow){
 const period=window==='12M'?'1Y':window==='24M'?null:window;
 const cutoff=period?analysisPeriodStart(asOf,period):new Date(Date.UTC(Number(asOf.slice(0,4))-2,Number(asOf.slice(5,7))-1,Math.min(Number(asOf.slice(8,10)),new Date(Date.UTC(Number(asOf.slice(0,4))-2,Number(asOf.slice(5,7)),0)).getUTCDate()))).toISOString().slice(0,10);
 const selected=rows.filter(row=>row.day<=asOf&&(!cutoff||row.from>=cutoff));
 if((window==='12M'||window==='24M')&&(!rows.length||rows[0].from>cutoff||Date.parse(asOf)-Date.parse(rows.at(-1)!.day)>7*86400000))return {portfolio:null,benchmark:null};
 return dailyMeasure(selected);
}
/** Full calendar periods for the standardized table; both series always share the selected sessions. */
export function dailyVolatilityForPeriod(rows:DailyReturnPair[],asOf:string,period:DrawdownPeriod){
 const cutoff=analysisPeriodStart(asOf,period);
 const selected=rows.filter(row=>row.day<=asOf&&(!cutoff||row.from>=cutoff));
 if(period!=='All'&&(!rows.length||rows[0].from>cutoff||Date.parse(asOf)-Date.parse(rows.at(-1)!.day)>7*86400000))return {portfolio:null,benchmark:null};
 return dailyMeasure(selected);
}
