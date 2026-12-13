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
export type WealthPoint={day:string;value:number|null};
/** Normalized TWR wealth contains no balances or funding amounts in the client payload. */
export function drawdownWealth(observations:TwrObservation[],asOf:string):WealthPoint[]{
 const history=observations.filter(point=>point.day<=asOf),inception=returnBaselineDay(history);
 if(!inception)return [];
 const levels=timeWeightedReturns(history).map(point=>({day:point.day,value:point.percent===null?null:1+point.percent/100}));
 if(inception<levels[0].day)levels.unshift({day:inception,value:1});
 return levels;
}
/** Peaks reset at the selected boundary; missing TWR data never becomes a zero drawdown. */
export function wealthDrawdownHistory(levels:WealthPoint[],asOf:string,period:DrawdownPeriod='All'){
 const history=levels.filter(point=>point.day<=asOf),inception=history[0]?.day;
 if(!inception)return [];
 const requested=analysisPeriodStart(asOf,period);
 if(requested&&inception>requested)return [];
 const start=requested||inception,before=history.findLast(point=>point.day<=start);
 const selected=[...(before?[before]:[]),...history.filter(point=>point.day>start)];
 let peak=0,valid=true;
 return selected.map(point=>{
  if(point.value===null||!Number.isFinite(point.value)||point.value<0)valid=false;
  if(valid)peak=Math.max(peak,point.value!);
  return {day:point.day,drawdown:valid&&peak>0?Math.min(0,(point.value!/peak-1)*100):null};
 });
}
/** Daily TWR wealth, not account balance: funding cannot create peaks or drawdowns. */
export function drawdownHistory(observations:TwrObservation[],benchmark:BenchmarkPoint[],asOf:string,period:DrawdownPeriod='All'):DrawdownPoint[]{
 const selected=wealthDrawdownHistory(drawdownWealth(observations,asOf),asOf,period);
 const market=[...benchmark].filter(point=>point.day<=asOf).sort((a,b)=>a.day.localeCompare(b.day));
 let peak=0,index=0,valid=true,point:BenchmarkPoint|undefined;
 return selected.map(level=>{
  while(index<market.length&&market[index].day<=level.day)point=market[index++];
  const value=point&&Number.isFinite(point.value)&&point.value>0&&Date.parse(level.day)-Date.parse(point.day)<=7*86400000?point.value:null;
  if(value===null)valid=false;
  if(valid)peak=Math.max(peak,value!);
  return {day:level.day,portfolio:level.drawdown,benchmark:valid&&peak>0?Math.min(0,(value!/peak-1)*100):null};
 });
}
export function maximumSeriesDrawdown(values:(number|null)[]){
 return values.length<2||values.some(value=>value===null||!Number.isFinite(value))?null:Math.min(0,...values as number[]);
}
/** Worst point on the selected chart, not merely its final drawdown. Unknown segments remain unknown. */
export function maximumDrawdown(points:DrawdownPoint[]){
 const worst=(key:'portfolio'|'benchmark')=>maximumSeriesDrawdown(points.map(point=>point[key]));
 return {portfolio:worst('portfolio'),benchmark:worst('benchmark')};
}
