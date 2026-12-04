import {test} from 'node:test';
import assert from 'node:assert/strict';
import {annualizedVolatility,rollingVolatility,volatilityComparison} from '../../src/modules/portfolio/domain/volatility';
import type {MonthlyProfitability} from '../../src/modules/portfolio/domain/overview-analytics';
const rows=Array.from({length:24},(_,i)=>({month:new Date(Date.UTC(2024,i,1)).toISOString().slice(0,7),portfolio:i%2?2:0,benchmark:i%2?4:0,complete:true})) as MonthlyProfitability[];
test('annualized sample volatility matches an independently known series',()=>{
 assert.ok(Math.abs(annualizedVolatility([0,2])!-Math.sqrt(24))<1e-10);
 assert.equal(annualizedVolatility([2,2,2]),0);
 assert.equal(annualizedVolatility([1]),null);
 assert.equal(annualizedVolatility([NaN,1]),null);
});
test('rolling windows align with table, exclude partial months and require full history',()=>{
 const history=rollingVolatility(rows,'2026-01-02');
 assert.equal(history.length,13);
 assert.equal(history[0].day,'2024-12-31');
 assert.deepEqual(volatilityComparison(rows,'2026-01-02','12M'),{portfolio:history.at(-1)!.portfolio,benchmark:history.at(-1)!.benchmark});
 assert.equal(volatilityComparison(rows.slice(0,11),'2026-01-02','12M').portfolio,null);
 assert.equal(volatilityComparison(rows,'2025-02-02','YTD').portfolio,null);
 assert.equal(volatilityComparison(rows,'2025-06-02','YTD').portfolio,annualizedVolatility([0,2,0,2,0]));
 assert.equal(volatilityComparison([...rows,{...rows[0],month:'2026-01',portfolio:99}],'2026-01-02','All').portfolio,volatilityComparison(rows,'2026-01-02','All').portfolio);
});
test('missing months or missing paired returns are never silently dropped or filled',()=>{
 assert.equal(volatilityComparison(rows.filter(r=>r.month!=='2024-06'),'2026-01-02','All').portfolio,null);
 assert.equal(rollingVolatility(rows.map(r=>r.month==='2024-06'?{...r,benchmark:null}:r),'2026-01-02')[0].portfolio,null);
});
test('USD EUR BRL input returns are measured independently without changing scale conventions',()=>{
 for(const factor of [1,1.3,0.7]){
  const converted=rows.map(r=>({...r,portfolio:r.portfolio!*factor,benchmark:r.benchmark!*factor}));
  const result=volatilityComparison(converted,'2026-01-02','All');
  assert.ok(Math.abs(result.portfolio!-annualizedVolatility(rows.map(r=>r.portfolio!))!*factor)<1e-10);
  assert.ok(Math.abs(result.benchmark!-2*result.portfolio!)<1e-10);
 }
});
