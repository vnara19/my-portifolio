import {transactionAssetSymbol,type FileAsset} from '../domain/transaction-symbol';
import {getListingIdentity,type ListingIdentityReader} from '@/modules/quotes/application/listing-identity';
import {readInternationalBond} from '../domain/international-bond';
/** Reference-identity enrichment; no financial records or quote values are changed. */
export async function transactionFileAssets<T extends FileAsset&{fixedIncomeContract?:unknown}>(assets:T[],reader:ListingIdentityReader=getListingIdentity){
 return Promise.all(assets.map(async asset=>{
  const bond=readInternationalBond(asset.fixedIncomeContract);
  const listed=!['pension','crypto','treasury','fixed-income','international-bond','brl-cash','usd-balance','eur-balance'].includes(asset.assetType??'');
  const venue=listed&&asset.quoteSymbol?await reader(asset.quoteSymbol):null;
  const listingExchange=venue?.exchange??null;
  return {...asset,listingExchange,fileSymbol:transactionAssetSymbol({...asset,listingExchange,bondIdentifier:bond?.identifier})};
 }));
}
