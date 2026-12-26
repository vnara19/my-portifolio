import {transactionAssetSymbol,type FileAsset} from '../domain/transaction-symbol';
import {readInternationalBond} from '../domain/international-bond';
import {peekPublicListingExchange} from '@/modules/quotes/application/public-listing-history';
/** Read-only identity enrichment. Missing venues stay MARKET; no provider requests. */
export async function transactionFileAssets<T extends FileAsset&{fixedIncomeContract?:unknown}>(assets:T[]){
 return Promise.all(assets.map(async asset=>{
  const bond=readInternationalBond(asset.fixedIncomeContract);
  const exchange=asset.quoteSymbol?await peekPublicListingExchange(asset.quoteSymbol):null;
  return {...asset,fileSymbol:transactionAssetSymbol({...asset,bondIdentifier:bond?.identifier},exchange)};
 }));
}
