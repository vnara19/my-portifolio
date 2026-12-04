import { returnBaselineDay,timeWeightedReturns,type TwrObservation } from './time-weighted-return';
import type { BenchmarkPoint } from '@/modules/quotes/application/sp500-benchmark';
export const DRAWDOWN_PERIODS=['YTD','1Y','3Y','5Y','10Y','All'] as const;
export type DrawdownPeriod=typeof DRAWDOWN_PERIODS[number];
export type DrawdownPoint={day:string;portfolio:number|null;benchmark:number|null};
export function analysisPeriodStart(asOf:string,period:DrawdownPeriod){
 if(period==='All')return '';
 const date=new Date(asOf),year=date.getUTCFullYear(),month=date.getUTCMonth();
 if(period==='YTD')return new Date(Date.UTC(year,0,0)).toISOString().slice(0,10);
 const target=year-Number(period.slice(0,-1));
 return new Date(Date.UTC(target,month,Math.min(date.getUTCDate(),new Date(Date.UTC(target,month+1,0)).getUTCDate()))).toISOString().slice(0,10);
}
/** Daily TWR wealth, not account balance: funding cannot create peaks or drawdowns. Peaks reset at the selected window boundary. */
export function drawdownHistory(observations:TwrObservation[],benchmark:BenchmarkPoint[],asOf:string,period:DrawdownPeriod='All'):DrawdownPoint[]{
 const history=observations.filter(p=>p.day<=asOf),inception=returnBaselineDay(history);
 if(!inception)return [];
 const requested=analysisPeriodStart(asOf,period);
 if(requested&&inception>requested)return [];
 const levels=timeWeightedReturns(history).map(p=>({day:p.day,value:p.percent===null?null:1+p.percent/100}));
 if(inception<levels[0].day)levels.unshift({day:inception,value:1});
 const start=requested||inception;
 const before=levels.findLast(p=>p.day<=start);
 const selected=[...(before?[before]:[]),...levels.filter(p=>p.day>start)];
 const market=[...benchmark].filter(p=>p.day<=asOf).sort((a,b)=>a.day.localeCompare(b.day));
 let peakP=0,peakB=0,index=0;let point:BenchmarkPoint|undefined;let validP=true,validB=true;
 return selected.map(level=>{
  while(index<market.length&&market[index].day<=level.day)point=market[index++];
  const b=point&&Number.isFinite(point.value)&&point.value>0&&Date.parse(level.day)-Date.parse(point.day)<=7*86400000?point.value:null;
  if(level.value===null||!Number.isFinite(level.value)||level.value<0)validP=false;
  if(b===null)validB=false;
  if(validP)peakP=Math.max(peakP,level.value!);
  if(validB)peakB=Math.max(peakB,b!);
  return {day:level.day,portfolio:validP&&peakP>0?Math.min(0,(level.value!/peakP-1)*100):null,benchmark:validB&&peakB>0?Math.min(0,(b!/peakB-1)*100):null};
 });
}
/** Worst point on the selected chart, not merely its final drawdown. Unknown segments remain unknown. */
export function maximumDrawdown(points:DrawdownPoint[]){
 const worst=(key:'portfolio'|'benchmark')=>points.length<2||points.some(point=>point[key]===null)?null:Math.min(0,...points.map(point=>point[key]!));
 return {portfolio:worst('portfolio'),benchmark:worst('benchmark')};
}
