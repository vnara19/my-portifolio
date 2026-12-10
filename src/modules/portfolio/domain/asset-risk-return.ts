import { monthlyProfitability } from './overview-analytics';
import { quantitativeMetrics, QUANTITATIVE_PERIODS } from './quantitative-metrics';
import type { TwrObservation } from './time-weighted-return';
import type { BenchmarkPoint } from '@/modules/quotes/application/sp500-benchmark';

export type AssetRiskHistory = { id:string; name:string; observations:TwrObservation[] };
/** Same completed-month annualization as the portfolio, in the chosen reporting currency. */
export function assetRiskReturns(assets:AssetRiskHistory[],benchmark:BenchmarkPoint[],asOf:string){
 return assets.map(asset=>{
  const observations=asset.observations.filter(point=>point.day<=asOf);
  const rows=monthlyProfitability(observations,benchmark,asOf);
  const periods=QUANTITATIVE_PERIODS.map(period=>{
   const result=quantitativeMetrics(rows,observations,benchmark,null,period);
   return {risk:result.metrics.find(metric=>metric.key==='deviation')?.portfolio??null,growth:result.metrics.find(metric=>metric.key==='annualized')?.portfolio??null};
  });
  // Stable across sorting, period changes, additions and removals.
  const hash=[...asset.id].reduce((value,char)=>(Math.imul(value,31)+char.charCodeAt(0))>>>0,2166136261);
  return {id:asset.id,name:asset.name,color:`hsl(${hash%360} 70% 65%)`,periods};
 });
}

export type AssetRiskSummary = ReturnType<typeof assetRiskReturns>[number];
