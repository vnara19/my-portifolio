import { drawdownWealth,type WealthPoint } from './drawdown';
import type { AssetRiskHistory,AssetRiskSummary } from './asset-risk-return';
export type AssetDrawdownSeries=Pick<AssetRiskSummary,'id'|'name'|'color'>&{levels:WealthPoint[]};
/** Reuse current holdings and their Risk vs. Return colors, in the same dated reporting currency. */
export function assetDrawdowns(histories:AssetRiskHistory[],assets:Pick<AssetRiskSummary,'id'|'name'|'color'>[],asOf:string):AssetDrawdownSeries[]{
 const byId=new Map(histories.map(asset=>[asset.id,asset.observations]));
 return assets.map(asset=>({id:asset.id,name:asset.name,color:asset.color,levels:drawdownWealth(byId.get(asset.id)??[],asOf)}));
}
