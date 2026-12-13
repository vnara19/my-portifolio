import assert from 'node:assert/strict';
import test from 'node:test';
import {assetDailyReturns} from '../../src/modules/portfolio/domain/asset-volatility';
import {assetDrawdowns} from '../../src/modules/portfolio/domain/asset-drawdown';
import {pairedDailyReturns,dailyRollingVolatility,dailyVolatilityForPeriod} from '../../src/modules/portfolio/domain/volatility';
import type {TwrObservation} from '../../src/modules/portfolio/domain/time-weighted-return';
const days=Array.from({length:60},(_,i)=>new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10));
const sessions=days.filter(day=>![0,6].includes(new Date(day).getUTCDay()));
const benchmark=sessions.map((day,i)=>({day,value:100+i}));
const asOf=days.at(-1)!;
const metadata={id:'asset',name:'Asset',color:'#ff4d79'};
const normalized=(observations:TwrObservation[])=>assetDrawdowns([{...metadata,observations}],[metadata],asOf)[0];
const near=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);

test('asset and portfolio volatility use identical session boundaries, including funded first-day fees',()=>{
 const observations=days.map((day,i)=>({day,value:100*(1+i/100),flow:i===0?101:0}));
 const asset=normalized(observations);
 assert.equal(asset.levels[0].day,'2024-12-31');assert.equal(asset.firstObservationDay,'2025-01-01');
 const original=pairedDailyReturns(observations,benchmark,asOf),reused=assetDailyReturns(asset,benchmark,asOf);
 assert.deepEqual(reused,original);
 assert.deepEqual(dailyRollingVolatility(reused,asOf),dailyRollingVolatility(original,asOf));
 assert.deepEqual(dailyVolatilityForPeriod(reused,asOf,'All'),dailyVolatilityForPeriod(original,asOf,'All'));
});

test('asset rolling volatility matches independent dated FX and funding controls in USD EUR BRL',()=>{
 for(const currency of ['USD','EUR','BRL']){
  const rates=days.map((_,i)=>currency==='USD'?5+i*.01:currency==='EUR'?6-i*.01:1);
  let units=1,previous=0,wealth=1;
  const expected=new Map<string,number>();
  const observations=days.map((day,i)=>{
   const price=100*(i%2?1.02:1),inflow=i===0?100/rates[i]:i===10?price/rates[i]:0;
   if(i===10)units++;
   const value=units*price/rates[i];
   wealth*=value/(previous+inflow);expected.set(day,wealth);previous=value;
   return {day,value,flow:inflow,inflow,outflow:0};
  });
  const daily=assetDailyReturns(normalized(observations),benchmark,asOf);
  const returns=sessions.slice(1,22).map((day,i)=>(expected.get(day)!/expected.get(sessions[i])!-1)*100);
  const mean=returns.reduce((sum,value)=>sum+value,0)/21;
  const risk=Math.sqrt(returns.reduce((sum,value)=>sum+(value-mean)**2,0)/20)*Math.sqrt(252);
  near(dailyRollingVolatility(daily,asOf)[0].portfolio,risk);
 }
});

test('missing historical values invalidate volatility and future observations never leak into a selected date',()=>{
 const observations=days.map((day,i)=>({day,value:i===12?null:100,flow:i===0?100:0}));
 const daily=assetDailyReturns(normalized(observations),benchmark,asOf);
 assert.equal(dailyRollingVolatility(daily,asOf)[0].portfolio,null);
 assert.equal(dailyVolatilityForPeriod(daily,asOf,'All').portfolio,null);
 const future=normalized([...observations,{day:'2026-01-01',value:9000,flow:0}]);
 assert.deepEqual(assetDailyReturns(future,benchmark,asOf),daily);
});

test('short asset histories never substitute All for full calendar periods',()=>{
 const observations=days.map((day,i)=>({day,value:100,flow:i===0?100:0}));
 const daily=assetDailyReturns(normalized(observations),benchmark,asOf);
 for(const period of ['1Y','3Y','5Y','10Y'] as const){
  assert.deepEqual(dailyRollingVolatility(daily,asOf,period),[]);
  assert.equal(dailyVolatilityForPeriod(daily,asOf,period).portfolio,null);
 }
 assert.equal(dailyVolatilityForPeriod(daily,asOf,'All').portfolio,0);
});
