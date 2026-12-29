import test from 'node:test';
import assert from 'node:assert/strict';
import {holdingCurrencyMetrics,holdingObservationFlows} from '../../src/modules/portfolio/domain/holding-currency-metrics';
import {portfolioGains} from '../../src/modules/portfolio/domain/portfolio-gains';
import {positionColumns,positionCellText,VIEW_COLUMNS} from '../../src/modules/portfolio/ui/holding-table-columns';
import type {MonthPosition} from '../../src/modules/portfolio/application/get-month-positions';
import type {HoldingAnalytics} from '../../src/modules/portfolio/application/get-holdings-analytics';
const close=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const gains=(cost:number,value:number)=>portfolioGains([{holding:'a',kind:'CONTRIBUTION',quantity:1,amountBrl:cost,usdRate:1,transferId:null}],[{holding:'a',quantity:1,valueUsd:value}]);
test('one EUR purchase: native price return and USD FX-inclusive return use matching bases',()=>{
 const flows=[{day:'2026-01-01',kind:'CONTRIBUTION',quantity:1,amount:100}];
 const native=holdingCurrencyMetrics({currency:'EUR',value:110,last:110,units:1,gains:gains(100,110),flows,asOf:'2026-01-02',complete:true,
  observations:[{day:'2026-01-01',value:100,...holdingObservationFlows('2026-01-01',flows)},{day:'2026-01-02',value:110,flow:0,inflow:0,outflow:0}]});
 const usdFlows=flows.map(f=>({...f,amount:120}));
 const usd=holdingCurrencyMetrics({currency:'USD',value:121,last:121,units:1,gains:gains(120,121),flows:usdFlows,asOf:'2026-01-02',complete:true,
  observations:[{day:'2026-01-01',value:120,...holdingObservationFlows('2026-01-01',usdFlows)},{day:'2026-01-02',value:121,flow:0,inflow:0,outflow:0}]});
 close(native.unrealized,10);close(native.unrealizedPercent,10);close(native.totalPercent,10);close(native.daily,10);close(native.dailyPercent,10);
 close(usd.unrealized,1);close(usd.unrealizedPercent,100/120);close(usd.totalPercent,100/120);close(usd.daily,1);close(usd.dailyPercent,100/120);close(usd.average,120);
});
test('multiple purchases use total invested cost rather than time-weighted return',()=>{
 const movements=[{holding:'a',kind:'CONTRIBUTION' as const,quantity:1,amountBrl:100,usdRate:1,transferId:null},{holding:'a',kind:'CONTRIBUTION' as const,quantity:9,amountBrl:990,usdRate:1,transferId:null}];
 const metric=holdingCurrencyMetrics({currency:'USD',value:1100,last:110,units:10,gains:portfolioGains(movements,[{holding:'a',quantity:10,valueUsd:1100}]),funded:1090,flows:[],asOf:'2026-01-03',complete:true,
  observations:[{day:'2026-01-01',value:100,flow:100},{day:'2026-01-02',value:110,flow:0},{day:'2026-01-03',value:1100,flow:990}]});
 close(metric.unrealizedPercent,10/1090*100);close(metric.totalPercent,10/1090*100);close(metric.daily,0);close(metric.average,109);
});
test('cash payouts and partial sales are outflows; realized results stay in total gain',()=>{
 const flows=[{day:'2026-01-01',kind:'CONTRIBUTION',quantity:10,amount:1000},{day:'2026-01-02',kind:'WITHDRAWAL',quantity:5,amount:600},{day:'2026-01-02',kind:'INCOME',quantity:0,amount:20}];
 const g=portfolioGains(flows.map(f=>({holding:'a',kind:f.kind as 'CONTRIBUTION'|'WITHDRAWAL'|'INCOME',quantity:f.quantity,amountBrl:f.amount,usdRate:1,transferId:null})),[{holding:'a',quantity:5,valueUsd:600}]);
 const metric=holdingCurrencyMetrics({currency:'USD',value:600,last:120,units:5,gains:g,flows,asOf:'2026-01-02',complete:true,
  observations:[{day:'2026-01-01',value:1000,...holdingObservationFlows('2026-01-01',flows)},{day:'2026-01-02',value:600,...holdingObservationFlows('2026-01-02',flows)}]});
 close(metric.unrealized,100);close(metric.totalGain,220);close(metric.totalPercent,22);close(metric.daily,220);close(metric.dailyPercent,22);
});
test('missing dated FX suppresses return and daily metrics rather than substituting current FX',()=>{
 const result=holdingCurrencyMetrics({currency:'USD',value:120,last:120,units:1,gains:gains(100,120),flows:[],asOf:'2026-01-02',complete:true,
  observations:[{day:'2026-01-01',value:null,flow:100},{day:'2026-01-02',value:120,flow:0,inflow:0,outflow:0}]});
 assert.equal(result.totalPercent,null);assert.equal(result.daily,null);assert.equal(result.dailyPercent,null);
 assert.equal(holdingObservationFlows('2026-01-01',[{day:'2026-01-01',kind:'CONTRIBUTION',quantity:1,amount:null}]).flow,null);
});
test('Position projection changes all money fields together and preserves fixed market views',()=>{
 const p={valueCurrency:'EUR',nativeValue:110,unitPriceNative:110} as MonthPosition;
 const native={currency:'EUR',value:110,last:110,average:100,invested:100,unrealized:10,unrealizedPercent:10,daily:10,dailyPercent:10,totalGain:10,totalPercent:10,annualized:null} as const;
 const usd={...native,currency:'USD',value:121,last:121,average:120,invested:120,unrealized:1,unrealizedPercent:100/120,daily:1,dailyPercent:100/120,totalGain:1,totalPercent:100/120} as const;
 const m={positionMoney:{native,USD:usd}} as unknown as HoldingAnalytics;
 for(const mode of ['USD','native'] as const){const columns=positionColumns(mode);for(const id of ['productType','country','currency'])assert.equal(columns.some(c=>c.id===id),true);assert.equal(columns.some(c=>c.id==='exchange'),true);
  const value=columns.find(c=>c.id==='totalBrl')!;assert.equal(value.get(p,m),mode==='USD'?121:110);assert.match(positionCellText(value,p,m,mode),new RegExp(mode==='USD'?'USD':'EUR'));
  assert.equal(columns.find(c=>c.id==='totalPercent')?.label,'Total Gain %');}
 assert.equal(VIEW_COLUMNS.price.find(c=>c.id==='last')?.get(p,m),110);
});

test('average price retains unrounded acquisition cost instead of reconstructing it from rounded P&L',()=>{
 let cost:number|undefined;
 const g=portfolioGains([{holding:'a',kind:'CONTRIBUTION',quantity:'0.12345678',amountBrl:'100.12345678',usdRate:1,transferId:null}],
  [{holding:'a',quantity:'0.12345678',valueUsd:110}],undefined,undefined,undefined,undefined,value=>{cost=value;});
 const metric=holdingCurrencyMetrics({currency:'USD',value:110,last:891,units:0.12345678,cost,gains:g,observations:[],flows:[],asOf:'2026-01-02',complete:true});
 close(metric.average,100.12345678/0.12345678);
});

test('total gain percentage includes purchase costs of closed lots, while unrealized uses remaining cost',()=>{
 let cost=0,funded=0;
 const g=portfolioGains([{holding:'a',kind:'CONTRIBUTION',quantity:10,amountBrl:1000,usdRate:1,transferId:null},
  {holding:'a',kind:'WITHDRAWAL',quantity:5,amountBrl:600,usdRate:1,transferId:null}],
  [{holding:'a',quantity:5,valueUsd:550}],undefined,undefined,undefined,undefined,(c,f)=>{cost=c;funded=f;});
 const m=holdingCurrencyMetrics({currency:'USD',value:550,last:110,units:5,cost,funded,gains:g,observations:[],flows:[],asOf:'2026-01-02',complete:true});
 close(m.unrealized,50);close(m.unrealizedPercent,10);close(m.totalGain,150);close(m.totalPercent,15);
});

test('account reporting currency labels and values stay aligned in EUR and BRL',()=>{
 const p={valueCurrency:'USD',nativeValue:100,unitPriceNative:100} as MonthPosition;
 for(const currency of ['EUR','BRL'] as const){
  const metrics={currency,value:currency==='EUR'?90:500,last:currency==='EUR'?90:500} as import('../../src/modules/portfolio/domain/holding-currency-metrics').PositionMoneyMetrics;
  const m={positionMoney:{USD:metrics}} as unknown as HoldingAnalytics;
  const columns=positionColumns('USD',currency),column=columns.find(c=>c.id==='totalBrl')!;
  assert.equal(column.get(p,m),metrics.value);
  assert.match(positionCellText(column,p,m,'USD'),new RegExp(currency));
  assert.equal(VIEW_COLUMNS.price.find(c=>c.id==='last')?.get(p,m),100);
 }
});


test('price and FX columns use the selected money projection and keep missing attribution unavailable',()=>{
 const p={valueCurrency:'EUR'} as MonthPosition;
 for(const currency of ['USD','EUR','BRL'] as const){
  const m={positionMoney:{USD:{currency,priceGain:20,fxGain:-7},native:{currency:'EUR',priceGain:18,fxGain:0}}} as unknown as HoldingAnalytics;
  for(const mode of ['USD','native'] as const){
   const columns=positionColumns(mode,currency);
   for(const id of ['priceGain','fxGain'] as const){
    const column=columns.find(c=>c.id===id)!;
    assert.equal(column.get(p,m),m.positionMoney![mode][id]);
    assert.match(positionCellText(column,p,m,mode),new RegExp(mode==='native'?'EUR':currency));
    assert.equal(column.get(p,undefined),null);
   }
  }
 }
});
test('monetary pensions never display invented security quantities or unit prices',()=>{
 const p={assetType:'pension',securityQuantity:null,unitPriceNative:1,valueCurrency:'EUR',liquidated:false} as MonthPosition;
 for(const id of ['quantity','average','last']){const column=positionColumns('native').find(c=>c.id===id)!;assert.equal(positionCellText(column,p,undefined,'native'),'—');}
});
