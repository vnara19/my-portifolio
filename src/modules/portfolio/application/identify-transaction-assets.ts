import type {AssetKind} from '../domain/asset-kinds';
import {automaticAllocation} from '../domain/automatic-allocation';
import {marketAllocation} from '../domain/market-assets';
import {matchingFileAssets,type FileAsset} from '../domain/transaction-symbol';
import type {TransactionFileRow} from '../domain/transaction-file';
import {transactionTime} from '../domain/transaction-file';
import type {TransactionImportRequest} from '../domain/transaction-import';
import {checkTicker} from '@/modules/quotes/application/check-ticker';
import {canonicalExchange} from '@/modules/quotes/domain/listing-venue';
import {resolveEuropeanTicker} from '@/modules/quotes/application/european-listing';

/** Resolve only unambiguous file identities. Suffixes remain an internal provider detail. */
export function importLookupTarget(symbol:string):{kind:Extract<AssetKind,'crypto'|'us-market'|'br-market'|'eu-market'>;ticker:string;exchange:string|null}|null{
 const raw=symbol.trim().toUpperCase(),crypto=/^CRYPTO:([A-Z0-9]{2,10})(?:\/|\-)?USD$/.exec(raw);
 if(crypto)return {kind:'crypto',ticker:crypto[1],exchange:null};
 const qualified=/^([^:]+):([A-Z0-9][A-Z0-9.-]{0,20})$/.exec(raw);if(!qualified)return null;
 const exchange=canonicalExchange(qualified[1]);if(!exchange)return null;
 const ticker=qualified[2];
 if(['NASDAQ','NYSE','NYSEARCA','AMEX','BATS'].includes(exchange))return {kind:'us-market',ticker,exchange};
 if(exchange==='B3')return {kind:'br-market',ticker,exchange};
 const suffix:Record<string,string>={XETRA:'DE',FWB:'F',STUTTGART:'SG',MUNICH:'MU',BERLIN:'BE',LSE:'L',MILAN:'MI',SIX:'SW'};
 return {kind:'eu-market',ticker:suffix[exchange]?`${ticker}.${suffix[exchange]}`:ticker,exchange};
}
export type IdentificationContext={assets:(FileAsset&{id:string})[];month:{id:string};catalog:{portfolioAccountId:string|null}};
export async function identifyTransactionAssets(inputRows:TransactionFileRow[],context:IdentificationContext,verify:typeof checkTicker=checkTicker,resolve:typeof resolveEuropeanTicker=resolveEuropeanTicker){
 const rows=inputRows.map(row=>({...row}));
 const prepared:TransactionImportRequest['prepared']={},issues:Record<string,string>={};
 const groups=new Map<string,TransactionFileRow[]>();
 for(const row of rows)if(!['Deposit','Withdrawal','Taxes and Fees','Conversion'].includes(row.side)){const group=groups.get(row.symbol)??[];group.push(row);groups.set(row.symbol,group);}
 const entries=[...groups.entries()],queue=entries.slice(0,200);
 for(const [symbol] of entries.slice(200))issues[symbol]='The asset could not be identified automatically. Complete its details.';
 await Promise.all(Array.from({length:Math.min(3,queue.length)},async()=>{for(let item=queue.shift();item;item=queue.shift()){
  const [symbol,group]=item;if(symbol.startsWith('PENSION:')){issues[symbol]='Complete the pension plan details before importing.';continue;}const matches=matchingFileAssets(symbol,context.assets);
  if(matches.length===1){const currency=matches[0].assetType==='crypto'?'USD':matches[0].baseCurrency;if(['USD','EUR','BRL'].includes(currency))for(const row of group)if(!row.currency)row.currency=currency as TransactionFileRow['currency'];continue;}
  const first=group.filter(r=>r.side==='Buy'&&!r.id).sort((a,b)=>transactionTime(a.date)-transactionTime(b.date)||a.row-b.row)[0];
  if(!first){issues[symbol]='Include the first purchase or match an existing asset.';continue;}
  const target=importLookupTarget(symbol);if(!target){issues[symbol]=/^(FIXED|BOND|TESOURO):/i.test(symbol)?'Complete the investment’s contract details.':'Enter an exchange and ticker to identify this asset.';continue;}
  try{
   if(target.kind==='eu-market'&&!target.ticker.includes('.')){
    const result=await resolve(target.ticker),candidates=result.listings.filter(v=>canonicalExchange(v.exchange)===target.exchange);
    if(candidates.length!==1){issues[symbol]='Choose the exact listing for this asset.';continue;}
    target.ticker=candidates[0].symbol;
   }
   // Established provider IDs disambiguate these standard symbols; other tickers still require review.
   const knownCoin=target.kind==='crypto'?({BTC:'bitcoin',ETH:'ethereum',SOL:'solana',USDC:'usd-coin',USDT:'tether'} as Record<string,string>)[target.ticker]:undefined;
   const result=await verify({monthId:context.month.id,kind:target.kind,ticker:target.ticker,...knownCoin?{coinId:knownCoin}:{}});
   if(result.status!=='found'){issues[symbol]='The asset could not be identified automatically. Complete its details.';continue;}
   if(knownCoin&&result.coinId!==knownCoin||result.coins&&result.coins.length>1&&(!knownCoin||result.coinId!==knownCoin)){issues[symbol]='Choose the exact cryptocurrency for this symbol.';continue;}
   if(target.exchange&&canonicalExchange(result.identity?.exchange)!==target.exchange){issues[symbol]='The verified listing differs from the exchange in the file.';continue;}
   const seeds=target.kind==='crypto'?automaticAllocation('crypto',result.symbol):result.identity?marketAllocation(result.identity):[];
   if(!seeds.length){issues[symbol]='Confirm this asset’s investment category.';continue;}
   const currency=target.kind==='crypto'?'USD':result.identity?.currency;
   if(!currency||group.some(row=>['Buy','Sell'].includes(row.side)&&row.currency&&row.currency!==currency)){issues[symbol]='The file currency differs from the verified listing.';continue;}
   // Identity can be ready even when a transaction still has a missing price or fee.
   prepared[String(first.row)]={monthId:context.month.id,addition:{accountId:context.catalog.portfolioAccountId??undefined,value:first.quantity,strategy:null,allocations:seeds.map(seed=>({...seed,weightPercent:'100'})),newAsset:{name:(result.name??symbol).slice(0,80),kind:target.kind,ticker:result.symbol,maturityDate:null,quoteCheckToken:result.token,manualPriceBrl:null},purchase:{occurredOn:first.date.slice(0,10),currency,price:first.price,commission:first.commission}}};
   for(const row of group)if(!row.currency)row.currency=currency;
  }catch{issues[symbol]='The asset could not be identified automatically. Complete its details.';}
 }}));
 return {rows,prepared,issues};
}
