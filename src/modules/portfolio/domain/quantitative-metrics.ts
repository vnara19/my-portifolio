import { type MonthlyProfitability } from './overview-analytics';

export const QUANTITATIVE_PERIODS = ['YTD','1Y','3Y','5Y','10Y','All'] as const;
export type QuantitativePeriod = typeof QUANTITATIVE_PERIODS[number];
const mean=(a:number[])=>a.reduce((s,n)=>s+n,0)/a.length;
const geometric=(a:number[])=>a.length&&a.every(r=>Number.isFinite(r)&&r>=-1)?(Math.pow(a.reduce((f,r)=>f*(1+r),1),12/a.length)-1)*100:null;
const deviation=(a:number[])=>a.length>1?Math.sqrt(a.reduce((s,v)=>s+(v-mean(a))**2,0)/(a.length-1)):null;
const monthEndBefore=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-1,0)).toISOString().slice(0,10);
const monthEnd=(month:string)=>new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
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
