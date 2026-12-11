import { monthlyProfitability } from './overview-analytics';
import { quantitativeMetrics, QUANTITATIVE_PERIODS } from './quantitative-metrics';
import type { TwrObservation } from './time-weighted-return';
import type { BenchmarkPoint } from '@/modules/quotes/application/sp500-benchmark';

// Deliberately alternate color families before introducing neighboring shades.
// Portfolio teal and benchmark gray remain reserved for their existing series.
const ASSET_COLORS = [
 '#ff4d79', '#ffe132', '#528bff', '#a8ef28', '#cb60ff', '#ff922e',
 '#38dcff', '#ff5350', '#6970ff', '#42ef88', '#ff59df', '#ffc078',
 '#9ec5ff', '#e4ff62', '#ad91ff', '#00bfee', '#ff91ae', '#60c52d',
 '#ffb900', '#e887ff', '#22a6ff', '#ff7749', '#77f2d4', '#ffb3ee',
];
function assetColors(ids:string[]){
 // Assign across the whole cohort, rather than hashing each asset independently:
 // different identifiers must not accidentally receive nearly identical hues.
 return new Map([...new Set(ids)].sort().map((id,index)=>[
  id,ASSET_COLORS[index]??`hsl(${((index-ASSET_COLORS.length)*137.508+15)%360} 95% ${index%2?70:58}%)`,
 ]));
}

export type AssetRiskHistory = { id:string; name:string; observations:TwrObservation[] };
/** Same completed-month annualization as the portfolio, in the chosen reporting currency. */
export function assetRiskReturns(assets:AssetRiskHistory[],benchmark:BenchmarkPoint[],asOf:string){
 const colors=assetColors(assets.map(asset=>asset.id));
 return assets.map(asset=>{
  const observations=asset.observations.filter(point=>point.day<=asOf);
  const rows=monthlyProfitability(observations,benchmark,asOf);
  const periods=QUANTITATIVE_PERIODS.map(period=>{
   const result=quantitativeMetrics(rows,observations,benchmark,null,period);
   return {risk:result.metrics.find(metric=>metric.key==='deviation')?.portfolio??null,growth:result.metrics.find(metric=>metric.key==='annualized')?.portfolio??null};
  });
  return {id:asset.id,name:asset.name,color:colors.get(asset.id)!,periods};
 });
}

export type AssetRiskSummary = ReturnType<typeof assetRiskReturns>[number];
