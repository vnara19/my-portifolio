import test from 'node:test';
import assert from 'node:assert/strict';
import {importLookupTarget,identifyTransactionAssets} from '../../src/modules/portfolio/application/identify-transaction-assets';
import type {TransactionFileRow} from '../../src/modules/portfolio/domain/transaction-file';
import type {MarketIdentity} from '../../src/modules/portfolio/domain/market-assets';
import type {checkTicker} from '../../src/modules/quotes/application/check-ticker';
const base={row:2,symbol:'NASDAQ:AAPL',side:'Buy',quantity:'2',price:'200',commission:'0',date:'2026-01-05',currency:'',amount:'400',notes:'User note',toCurrency:'',toAmount:'',feeCurrency:'',scheduledDate:'',id:'',account:''} as unknown as TransactionFileRow;
const context={assets:[],month:{id:'10000000-0000-4000-8000-000000000001'},catalog:{portfolioAccountId:null}};
const identity:MarketIdentity={name:'Apple Inc.',currency:'USD',instrumentType:'ACAO',assetType:'us-stock',exposure:'equity',exchange:'NASDAQ',isin:null,source:'Fixture metadata'};
const verifier:typeof checkTicker=async input=>({status:'found',symbol:input.ticker,provider:'yahoo',priceBrl:1000,name:'Apple Inc.',quoteDate:'2026-01-05',token:'verified-proof',identity});
test('exchange-qualified stocks, funds and crypto map to internal lookup targets without leaking suffix rules',()=>{
 assert.deepEqual(importLookupTarget('NASDAQ:AAPL'),{kind:'us-market',ticker:'AAPL',exchange:'NASDAQ'});
 assert.deepEqual(importLookupTarget('B3:HGLG11'),{kind:'br-market',ticker:'HGLG11',exchange:'B3'});
 assert.deepEqual(importLookupTarget('XETRA:EUNL'),{kind:'eu-market',ticker:'EUNL.DE',exchange:'XETRA'});
 assert.deepEqual(importLookupTarget('CRYPTO:BTCUSD'),{kind:'crypto',ticker:'BTC',exchange:null});
 for(const value of ['AAPL','FIXED:CDB Bank','BOND:ISIN','TESOURO:IPCA2030','UNKNOWN:THING'])assert.equal(importLookupTarget(value),null);
});
test('a verified stock prepares only its earliest purchase and completes related transaction currencies',async()=>{
 let calls=0;const data=await identifyTransactionAssets([{...base,row:2,date:'2026-01-06'}, {...base,row:3}, {...base,row:4,side:'Dividend',quantity:'',price:'',amount:'5'}],context,async input=>{calls++;return verifier(input);});
 assert.equal(calls,1);assert.deepEqual(Object.keys(data.prepared),['3']);assert.equal(data.prepared['3'].addition.newAsset?.ticker,'AAPL');assert.equal(data.prepared['3'].addition.purchase?.price,'200');assert.equal(data.prepared['3'].addition.value,'2');assert.ok(data.rows.every(row=>row.currency==='USD'));assert.deepEqual(data.issues,{});
 assert.equal(data.rows[0].notes,'User note');
});
test('exchange conflicts, missing contracts and unknown categories stay unresolved',async()=>{
 const conflict=await identifyTransactionAssets([{...base,symbol:'NYSE:AAPL'}],context,verifier);assert.equal(Object.keys(conflict.prepared).length,0);assert.match(conflict.issues['NYSE:AAPL'],/exchange/);
 const contract=await identifyTransactionAssets([{...base,symbol:'FIXED:CDB Bank'}],context,async()=>{throw Error('must not fetch')});assert.match(contract.issues['FIXED:CDB Bank'],/contract/);
 const category=await identifyTransactionAssets([base],context,async input=>({...await verifier(input),identity:{...identity,exposure:null}} as Awaited<ReturnType<typeof checkTicker>>));assert.match(category.issues[base.symbol],/category/);
});
test('known owned identities need no public lookup and missing fees remain a row correction',async()=>{
 const owned=await identifyTransactionAssets([{...base,commission:''}],{...context,assets:[{id:'owned',name:'Apple',ticker:'AAPL',quoteSymbol:'AAPL',fileSymbol:'NASDAQ:AAPL',assetType:'us-stock',baseCurrency:'USD'}]},async()=>{throw Error('must not fetch')});assert.equal(owned.rows[0].currency,'USD');assert.equal(owned.rows[0].commission,'');assert.deepEqual(owned.prepared,{});
 const fresh=await identifyTransactionAssets([{...base,commission:''}],context,verifier);assert.ok(fresh.prepared['2']);assert.equal(fresh.prepared['2'].addition.purchase?.commission,'');
});
test('ambiguous crypto and European venues never choose a substitute silently',async()=>{
 const crypto=await identifyTransactionAssets([{...base,symbol:'CRYPTO:ABCUSD',currency:'USD'}],context,async()=>({status:'found',symbol:'ABC',provider:'coingecko',priceBrl:1,name:'Coin',quoteDate:'2026-01-05',token:'proof',coins:[{id:'one',name:'One'},{id:'two',name:'Two'}]}));assert.equal(Object.keys(crypto.prepared).length,0);assert.match(crypto.issues['CRYPTO:ABCUSD'],/cryptocurrency/);
 const eu=await identifyTransactionAssets([{...base,symbol:'EURONEXT:FUND'}],context,verifier,async()=>({listings:[{symbol:'FUND.PA',exchange:'Paris',name:'Fund',currency:'EUR'},{symbol:'FUND.AS',exchange:'Amsterdam',name:'Fund',currency:'EUR'}],preferred:null}));assert.equal(Object.keys(eu.prepared).length,0);assert.match(eu.issues['EURONEXT:FUND'],/exact listing/);
});

test('a standard stablecoin uses the exact provider ID rather than an unrelated ticker match',async()=>{
 let chosen:string|undefined;
 const result=await identifyTransactionAssets([{...base,symbol:'CRYPTO:USDCUSD',currency:'USD'}],context,async input=>{chosen=input.coinId;return {status:'found',symbol:'USDC',provider:'coingecko',priceBrl:5,name:'USDC',quoteDate:'2026-01-05',token:'proof',coinId:'usd-coin',coins:[{id:'usd-coin',name:'USDC'},{id:'other',name:'Other'}]};});
 assert.equal(chosen,'usd-coin');assert.ok(result.prepared['2']);assert.deepEqual(result.issues,{});
});
