import assert from 'node:assert/strict';
import test from 'node:test';
import {transactionAssetSymbol,matchingFileAssets,fillFileTradeCurrencies,type FileAsset} from '@/modules/portfolio/domain/transaction-symbol';
const stock:FileAsset={name:'Apple',ticker:'AAPL',quoteSymbol:'AAPL',assetType:'us-stock',baseCurrency:'USD'};
test('origin-qualified symbols use observed venues only, with an explicit generic fallback',()=>{
 assert.equal(transactionAssetSymbol(stock),'MARKET:AAPL');assert.equal(transactionAssetSymbol(stock,'NasdaqGS'),'NASDAQ:AAPL');
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'CSH2.PA'},'Paris'),'EURONEXT:CSH2');
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'SAP.DE'},'XETRA'),'XETRA:SAP');
 assert.equal(transactionAssetSymbol(stock,'Unknown'),'MARKET:AAPL');
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'GETTEX:UETW'}),'GETTEX:UETW');
 assert.equal(transactionAssetSymbol({...stock,assetType:'crypto',ticker:'BTC'}),'CRYPTO:BTCUSD');
 assert.equal(transactionAssetSymbol({...stock,assetType:'crypto',ticker:'BUSD'}),'CRYPTO:BUSDUSD');
});
test('fixed-income symbols have one maturity date and no acquisition date or currency suffix',()=>{
 const fixed={...stock,name:'CDB Demo Bank 110% CDI · 2031-12-18 · 2024-01-03',assetType:'fixed-income',maturityDate:'2031-12-18'};
 assert.equal(transactionAssetSymbol(fixed),'FIXED:CDB Demo Bank 110% CDI 2031-12-18');
 assert.equal(transactionAssetSymbol({...fixed,assetType:'treasury',quoteSymbol:'TD:SELIC:2031-12-18'}),'TESOURO:SELIC2031-12-18');
 assert.equal(transactionAssetSymbol({...fixed,assetType:'international-bond',bondIdentifier:'US91282CFV81'}),'BOND:US91282CFV81');
});
test('owned trade currencies resolve exactly while unknown or ambiguous listings and receipts stay pending',()=>{
 const assets=[{...stock,fileSymbol:'NASDAQ:AAPL'}];
 assert.equal(matchingFileAssets('NASDAQ:AAPL',assets).length,1);assert.equal(matchingFileAssets('MARKET:AAPL',assets).length,1);
 const rows=[{symbol:'NASDAQ:AAPL',side:'Buy',currency:''},{symbol:'NASDAQ:AAPL',side:'Dividend',currency:''},{symbol:'OTHER',side:'Buy',currency:''}];
 const resolved=fillFileTradeCurrencies(rows,assets);assert.deepEqual(resolved.map(row=>row.currency),['USD','','']);
 assert.equal(fillFileTradeCurrencies(resolved,assets),resolved);
 assert.equal(matchingFileAssets('GETTEX:SAME',[{...stock,ticker:'SAME',quoteSymbol:'SAME.DE'},{...stock,ticker:'SAME',quoteSymbol:'SAME.PA'}]).length,0);
 assert.equal(matchingFileAssets('NYSE:AAPL',assets).length,0);
});
