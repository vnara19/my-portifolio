import assert from 'node:assert/strict';
import test from 'node:test';
import { assetRiskReturns } from '../../src/modules/portfolio/domain/asset-risk-return';
import { QUANTITATIVE_PERIODS } from '../../src/modules/portfolio/domain/quantitative-metrics';
import { Prisma } from '../../src/generated/prisma/client';
import { tradeReportingFx } from '../../src/modules/portfolio/domain/trade-reporting-fx';
import type { TwrObservation } from '../../src/modules/portfolio/domain/time-weighted-return';

const dates=['2024-12-31','2025-01-31','2025-02-28','2025-03-31'];
const benchmark=dates.map((day,i)=>({day,value:100+i*2}));
const near=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const all=(observations:TwrObservation[],asOf='2025-04-15')=>assetRiskReturns([{id:'asset',name:'Asset',observations}],benchmark,asOf)[0].periods.at(-1)!;

test('asset statistics preserve dated USD EUR BRL conversion, commissions and gross same-day flows',()=>{
 // A BRL holding worth 100 at baseline, with a fee-inclusive contribution and
 // a partial sale on the same day. The fee reduces January return once.
 const values=[100,210,231,207.9],funding=[0,121,0,0],sales=[0,10,0,0];
 const usd=[5,5.5,5,6],eur=[6,6.6,6,6];
 const rateRows={USD:dates.map((day,i)=>({day,rate:new Prisma.Decimal(usd[i]),provider:'test',fetchedAt:new Date(day)})),EUR:dates.map((day,i)=>({day,rate:new Prisma.Decimal(eur[i]),provider:'test',fetchedAt:new Date(day)}))};
 for(const currency of ['USD','EUR','BRL'] as const){
  const rates=currency==='USD'?usd:currency==='EUR'?eur:[1,1,1,1];
  const observations=dates.map((day,i)=>{
   const fx=tradeReportingFx(day,null,currency,rateRows)!;
   return {day,value:values[i]/fx.divisor.toNumber(),flow:(funding[i]-sales[i])/fx.divisor.toNumber(),inflow:funding[i]/fx.divisor.toNumber(),outflow:sales[i]/fx.divisor.toNumber()};
  });
  const returns=[
   (values[1]+sales[1])/(values[0]*rates[1]/rates[0]+funding[1])-1,
   values[2]*rates[1]/(values[1]*rates[2])-1,
   values[3]*rates[2]/(values[2]*rates[3])-1,
  ];
  const mean=returns.reduce((sum,value)=>sum+value,0)/3;
  const expectedRisk=Math.sqrt(returns.reduce((sum,value)=>sum+(value-mean)**2,0)/2)*Math.sqrt(12)*100;
  const expectedReturn=(Math.pow(returns.reduce((factor,value)=>factor*(1+value),1),4)-1)*100;
  const result=all(observations);
  near(result.growth,expectedReturn);near(result.risk,expectedRisk);
 }
});

test('missing historical FX or valuation cannot become a zero return; short periods remain unavailable',()=>{
 const observations=dates.map((day,i)=>({day,value:i===2?null:100+i*10,flow:0}));
 assert.deepEqual(all(observations),{risk:null,growth:null});
 const valid=observations.map(point=>({...point,value:100}));
 const result=assetRiskReturns([{id:'asset',name:'Asset',observations:valid}],benchmark,'2025-04-15')[0];
 assert.deepEqual(result.periods[QUANTITATIVE_PERIODS.indexOf('1Y')],{risk:null,growth:null});
 near(result.periods.at(-1)!.risk,0);near(result.periods.at(-1)!.growth,0);
 const missingFx=valid.map((point,i)=>i===2?{...point,flow:null}:point);
 assert.deepEqual(all(missingFx),{risk:null,growth:null});
});

test('future observations and partial months do not affect a selected historical period',()=>{
 const observations=dates.map((day,i)=>({day,value:100+i*10,flow:0}));
 assert.deepEqual(all([...observations,{day:'2025-04-15',value:9000,flow:0},{day:'2025-12-31',value:1,flow:0}]),all(observations));
 const result=assetRiskReturns([{id:'asset',name:'Asset',observations}],benchmark,'2025-02-15')[0];
 assert.deepEqual(result.periods.at(-1),{risk:null,growth:null});
});

test('asset identities and colors are deterministic for the same holdings and shared names',()=>{
 const observations=dates.map(day=>({day,value:100,flow:0}));
 const first={id:'first',name:'Same name',observations},second={id:'second',name:'Same name',observations};
 const initial=assetRiskReturns([first],benchmark,'2025-04-15');
 const expanded=assetRiskReturns([second,first],benchmark,'2025-04-15');
 assert.deepEqual(initial[0],expanded[1]);
 assert.notEqual(expanded[0].color,expanded[1].color);
 assert.deepEqual(assetRiskReturns([],benchmark,'2025-04-15'),[]);
});

test('vivid asset palette avoids duplicate colors and reserves portfolio and benchmark colors',()=>{
 const assets=Array.from({length:40},(_,i)=>({id:`asset-${String(i).padStart(2,'0')}`,name:'CDB',observations:[]}));
 const result=assetRiskReturns(assets,[],'2025-04-15');
 assert.equal(new Set(result.map(asset=>asset.color)).size,assets.length);
 assert.ok(result.every(asset=>!['#12b5a5','#a1a1aa'].includes(asset.color)));
 const reversed=assetRiskReturns([...assets].reverse(),[],'2025-04-15');
 assert.deepEqual(result.map(asset=>asset.color),reversed.reverse().map(asset=>asset.color));
});
