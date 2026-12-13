import {pairedWealthReturns} from './volatility';
import type {AssetDrawdownSeries} from './asset-drawdown';
import type {BenchmarkPoint} from '@/modules/quotes/application/sp500-benchmark';
/** Match the portfolio's first actual observation, excluding Drawdown's virtual funded baseline. */
export function assetDailyReturns(asset:AssetDrawdownSeries,benchmark:BenchmarkPoint[],asOf:string){
 if(!asset.firstObservationDay)return [];
 return pairedWealthReturns(asset.levels.filter(point=>point.day>=asset.firstObservationDay!),benchmark,asOf);
}
