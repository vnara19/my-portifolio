import assert from 'node:assert/strict';
import test from 'node:test';
import {transactionAssetSymbol,matchingFileAssets,fillFileTradeCurrencies,type FileAsset} from '@/modules/portfolio/domain/transaction-symbol';
const stock:FileAsset={name:'Apple',ticker:'AAPL',quoteSymbol:'AAPL',assetType:'us-stock',baseCurrency:'USD'};
test('listed assets use verified exchange and ticker, without provider suffixes or MARKET',()=>{
 assert.equal(transactionAssetSymbol({...stock,listingExchange:'NasdaqGS'}),'NASDAQ:AAPL');
 assert.equal(transactionAssetSymbol(stock),null);
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'CSH2.PA'}),'EURONEXT:CSH2');
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'SAP.DE'}),'XETRA:SAP');
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'PETR4.SAO'}),'B3:PETR4');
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
 const assets=[{...stock,fileSymbol:'NASDAQ:AAPL',listingExchange:'NASDAQ'}];
 assert.equal(matchingFileAssets('NASDAQ:AAPL',assets).length,1);assert.equal(matchingFileAssets('MARKET:AAPL',assets).length,1);
 const rows=[{symbol:'NASDAQ:AAPL',side:'Buy',currency:''},{symbol:'NASDAQ:AAPL',side:'Dividend',currency:''},{symbol:'OTHER',side:'Buy',currency:''}];
 const resolved=fillFileTradeCurrencies(rows,assets);assert.deepEqual(resolved.map(row=>row.currency),['USD','','']);
 assert.equal(fillFileTradeCurrencies(resolved,assets),resolved);
 assert.equal(matchingFileAssets('GETTEX:SAME',[{...stock,ticker:'SAME',quoteSymbol:'SAME.DE'},{...stock,ticker:'SAME',quoteSymbol:'SAME.PA'}]).length,0);
 assert.equal(matchingFileAssets('NYSE:AAPL',assets).length,0);
});

test('qualified exchange symbols keep US, Brazilian and German listings separate',()=>{
 const assets=[{...stock,listingExchange:'NASDAQ'},{...stock,name:'Petrobras',ticker:'PETR4',quoteSymbol:'PETR4.SAO',assetType:'br-stock',baseCurrency:'BRL'},{...stock,name:'German listing',ticker:'FUND',quoteSymbol:'FUND.DE',assetType:'eu-market',baseCurrency:'EUR'}];
 const rows=assets.map(asset=>({symbol:transactionAssetSymbol(asset)!,side:'Buy',currency:''}));
 assert.deepEqual(rows.map(row=>row.symbol),['NASDAQ:AAPL','B3:PETR4','XETRA:FUND']);
 assert.deepEqual(fillFileTradeCurrencies(rows,assets).map(row=>row.currency),['USD','BRL','EUR']);
 assert.equal(matchingFileAssets('MARKET:FUND',assets).length,0);
});

test('Brazilian exchange names preserve accented São Paulo identities',()=>{
 assert.equal(transactionAssetSymbol({...stock,quoteSymbol:'PETR4',listingExchange:'São Paulo'}),'B3:PETR4');
});

import {transactionDownloadName,updateTransactionFileRow} from '@/modules/portfolio/domain/transaction-file';
test('download attachment names use the portfolio name and date safely',()=>{
 assert.equal(transactionDownloadName('My Portfolio','2026-12-27'),'My Portfolio-2026-12-27.csv');
 assert.equal(transactionDownloadName('Carteira João','2026-12-27'),'Carteira Joao-2026-12-27.csv');
 assert.doesNotMatch(transactionDownloadName('../"\r\nname','2026-12-27'),/["\r\n/]/);
});

import type {TransactionFileRow} from '@/modules/portfolio/domain/transaction-file';
test('correcting execution fees recalculates the total without rounding asset quantity',()=>{
 const row={side:'Buy',quantity:'0.00123456',price:'100000',commission:'',amount:'123.46'} as TransactionFileRow;
 const changed=updateTransactionFileRow(row,'commission','1');assert.equal(changed.amount,'124.46');assert.equal(changed.quantity,'0.00123456');
 const sale=updateTransactionFileRow({...row,side:'Sell'},'commission','1');assert.equal(sale.amount,'122.46');
});
