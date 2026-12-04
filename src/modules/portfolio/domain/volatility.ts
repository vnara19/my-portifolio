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
