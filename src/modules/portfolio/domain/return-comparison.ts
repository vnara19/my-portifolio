import { periodChange } from './period-performance';
import { periodStart } from './chart-period';
import { returnBaselineDay, type TwrObservation } from './time-weighted-return';
import type { BenchmarkPoint } from '@/modules/quotes/application/sp500-benchmark';
import type { MonthlyProfitability } from './overview-analytics';

export const PORTFOLIO_BENCHMARK_LABEL = 'S&P 500';
export const TRAILING_RETURN_PERIODS = [
 {key:'1d',label:'1 Day'}, {key:'1w',label:'1 Week'},
 {key:'1m',label:'1 Month'}, {key:'3m',label:'3 Months'},
 {key:'mtd',label:'MTD'}, {key:'qtd',label:'QTD'}, {key:'ytd',label:'YTD'},
 {key:'1y',label:'1 Year'}, {key:'3y',label:'3 Year CAGR',years:3},
 {key:'5y',label:'5 Year CAGR',years:5}, {key:'10y',label:'10 Year CAGR',years:10},
] as const;
type Period = typeof TRAILING_RETURN_PERIODS[number];
export type ReturnComparison = {portfolio:number|null;benchmark:number|null;difference:number|null};
export type TrailingReturn = ReturnComparison & {key:Period['key'];label:Period['label'];from:string;through:string};
const dateKey=(date:number)=>new Date(date).toISOString().slice(0,10);
function startDay(asOf:string,key:Period['key']) {
 const end=Date.parse(asOf),date=new Date(end),year=date.getUTCFullYear(),month=date.getUTCMonth();
 if(key==='1d'||key==='1w')return dateKey(end-(key==='1d'?1:7)*86400000);
 if(key==='1m'||key==='3m'||key==='1y')return dateKey(periodStart(end,key));
 if(key==='mtd')return dateKey(Date.UTC(year,month,0));
 if(key==='qtd')return dateKey(Date.UTC(year,Math.floor(month/3)*3,0));
 if(key==='ytd')return dateKey(Date.UTC(year,0,0));
 const years=Number(key.slice(0,-1)),target=year-years;
 return dateKey(Date.UTC(target,month,Math.min(date.getUTCDate(),new Date(Date.UTC(target,month+1,0)).getUTCDate())));
}
function levelAt(points:readonly BenchmarkPoint[],day:string) {
 const point=points.findLast(point=>point.day<=day);
 return point&&Number.isFinite(point.value)&&point.value>0&&Date.parse(day)-Date.parse(point.day)<=7*86400000?point.value:null;
}
function comparison(portfolio:number|null,benchmark:number|null):ReturnComparison {
 return {portfolio,benchmark,difference:portfolio!==null&&benchmark!==null?portfolio-benchmark:null};
}
/** TWR excludes external funding. Calendar-to-date windows share an inception boundary. */
export function trailingReturns(points:TwrObservation[],benchmark:BenchmarkPoint[],asOf:string):TrailingReturn[] {
 const history=points.filter(point=>point.day<=asOf);
 const inception=returnBaselineDay(history);
 return TRAILING_RETURN_PERIODS.map(period=>{
  if(period.key==='1d'){
   // Use actual index observation dates, including across weekends/holidays.
   const dated=[...new Map(benchmark.filter(point=>point.day<=asOf&&Number.isFinite(point.value)&&point.value>0).map(point=>[point.day,point])).values()].sort((a,b)=>a.day.localeCompare(b.day));
   const end=dated.at(-1),start=dated.at(-2);
   const valid=Boolean(start&&end&&Date.parse(asOf)-Date.parse(end.day)<=7*86400000&&Date.parse(end.day)-Date.parse(start.day)<=7*86400000);
   const from=start?.day??startDay(asOf,'1d'),through=end?.day??asOf;
   const covered=valid&&Boolean(inception&&inception<=from)&&history.some(point=>point.day===through)&&Boolean(history.some(point=>point.day===from)||from===inception);
   const portfolio=covered?periodChange(history,from,through,null,from===inception).percent:null;
   const market=valid?(end!.value/start!.value-1)*100:null;
   return {key:period.key,label:period.label,from,through,...comparison(portfolio,market)};
  }
  const requested=startDay(asOf,period.key);
  const partial=['mtd','qtd','ytd'].includes(period.key);
  const from=partial&&inception&&inception>requested?inception:requested;
  const covered=Boolean(inception&&inception<=from);
  let portfolio=covered?periodChange(history,from,asOf,null,from===inception).percent:null;
  const opening=levelAt(benchmark,from),ending=levelAt(benchmark,asOf);
  let market=opening!==null&&ending!==null?(ending/opening-1)*100:null;
  if('years' in period){
   portfolio=portfolio!==null&&portfolio>=-100?(Math.pow(1+portfolio/100,1/period.years)-1)*100:null;
   market=market!==null&&market>=-100?(Math.pow(1+market/100,1/period.years)-1)*100:null;
  }
  return {key:period.key,label:period.label,from,through:asOf,...comparison(portfolio,market)};
 });
}
/** Annual values compound underlying returns, never monthly percentage-point differences. */
export function monthlyReturnYears(rows:MonthlyProfitability[]) {
 const years=[...new Set(rows.map(row=>row.month.slice(0,4)))].sort().reverse();
 const linked=(values:(number|null)[])=>values.length&&values.every(value=>value!==null&&Number.isFinite(value))
  ? (values.reduce<number>((factor,value)=>factor*(1+value!/100),1)-1)*100:null;
 return years.map(year=>{
  const recorded=rows.filter(row=>row.month.startsWith(year)).sort((a,b)=>a.month.localeCompare(b.month));
  const byMonth=new Map(recorded.map(row=>[Number(row.month.slice(5)),row]));
  return {year,annual:comparison(linked(recorded.map(row=>row.portfolio)),linked(recorded.map(row=>row.benchmark))),
   months:Array.from({length:12},(_,index)=>{const row=byMonth.get(index+1);return {month:`${year}-${String(index+1).padStart(2,'0')}`,...comparison(row?.portfolio??null,row?.benchmark??null),complete:row?.complete??false};})};
 });
}
