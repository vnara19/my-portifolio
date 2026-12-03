import assert from 'node:assert/strict';
import test from 'node:test';
import {csvCell,positionsCsv,POSITIONS_CSV_HEADERS} from '../../src/modules/portfolio/domain/positions-csv';
import type {MonthPosition} from '../../src/modules/portfolio/application/get-month-positions';
import type {HoldingAnalytics} from '../../src/modules/portfolio/application/get-holdings-analytics';
const position:MonthPosition={id:'p',accountId:'a',assetId:'s',assetName:'A "fund", São Paulo\nUCITS',ticker:'ETF',quoteSymbol:'ETF.DE',strategy:null,baseCurrency:'EUR',maturityDate:null,cashAccount:false,assetType:'eu-market',assetTypeInferred:false,productType:'ETF',market:'Europe',quantity:2,quantityText:'2',securityQuantity:'2',valueCurrency:'EUR',nativeValue:20,unitPriceNative:10,liquidated:false,unitPriceBrl:60,totalBrl:120,totalUsd:24,share:100,allocations:[]};
// Independent fixtures have different historical/current FX gains in each currency.
const native={currency:'EUR' as const,value:20,last:10,invested:18,average:9,unrealized:2,unrealizedPercent:100/9,totalGain:2,totalPercent:100/9,daily:1,dailyPercent:100/19,dailyDate:'2026-12-03',annualized:3};
const reporting={...native,currency:'USD' as const,value:24,last:12,invested:17,average:8.5,unrealized:7,unrealizedPercent:700/17,totalGain:7,totalPercent:700/17};
const analytics:HoldingAnalytics={last:10,change:1,changePercent:10,volume:null,averageVolume:null,marketCap:null,exchange:'XETRA',performance:{},beta:{},volatility:{},invested:18,average:9,unrealized:2,unrealizedPercent:100/9,daily:1,dailyPercent:100/19,totalGain:2,totalPercent:100/9,annualized:3,positionMoney:{USD:reporting,native}};
// Parse independently of the CSV writer, including embedded quoted newlines.
function parse(csv:string){return [...csv.replace(/^\uFEFF/,'').matchAll(/(?:"((?:[^"]|"")*)")(,|\r\n)/g)].reduce<string[][]>((rows,match)=>{rows.at(-1)!.push(match[1].replaceAll('""','"'));if(match[2]==='\r\n')rows.push([]);return rows;},[[]]).filter(row=>row.length);}
test('CSV preserves dates, both currencies, decimal values, zeros, quoting and Unicode',()=>{
 const csv=positionsCsv([{position,analytics,firstPurchase:'2024-06-01',accountName:'Main'}],'2026-12-03','USD');
 assert.ok(csv.startsWith('\uFEFF'));const [headers,row]=parse(csv);
 assert.deepEqual(headers,POSITIONS_CSV_HEADERS);assert.equal(row.length,headers.length);
 const cell=(key:string)=>row[headers.indexOf(key)];
 assert.equal(cell('Date'),'2026-12-03');assert.equal(cell('First Purchase Date'),'2024-06-01');assert.equal(cell('Asset'),position.assetName);
 assert.equal(cell('Asset Currency'),'EUR');assert.equal(cell('Reporting Currency'),'USD');
 assert.equal(cell('Asset Value'),'20');assert.equal(cell('Reporting Value'),'24');assert.equal(cell('Asset Unrealized Gain'),'2');assert.equal(cell('Reporting Unrealized Gain'),'7');
 assert.equal(cell('Quantity'),'2');assert.equal(cell('Maturity Date'),'');assert.equal(cell('Account'),'Main');
});
test('CSV blocks spreadsheet formulas in text without corrupting negative numeric returns',()=>{
 for(const value of ['=SUM(A1:A2)',' +cmd','-danger','@function','\t=2+2'])assert.ok(csvCell(value).startsWith('"\''));
 assert.equal(csvCell(-12.5),'"-12.5"');assert.equal(csvCell(0),'"0"');assert.equal(csvCell(NaN),'""');
 assert.equal(csvCell(null),'""');assert.equal(csvCell('CDB, "Bank"'),'"CDB, ""Bank"""');
});
test('CSV includes closed holdings, has header-only empty portfolios and rejects mixed currency data',()=>{
 const closed={...position,liquidated:true,quantity:0,quantityText:'0',securityQuantity:'0'};
 const [headers,row]=parse(positionsCsv([{position:closed}],'2026-12-03','BRL'));
 assert.equal(row[headers.indexOf('Status')],'Closed');assert.equal(row[headers.indexOf('Quantity')],'0');
 assert.equal(row[headers.indexOf('Reporting Value')],'');assert.equal(parse(positionsCsv([],'2026-12-03','EUR')).length,1);
 assert.throws(()=>positionsCsv([{position,analytics}],'2026-12-03','BRL'),/currency mismatch/);
});
