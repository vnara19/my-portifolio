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

import {pairedDailyReturns,dailyRollingVolatility,dailyVolatilityComparison} from '../../src/modules/portfolio/domain/volatility';
import type {TwrObservation} from '../../src/modules/portfolio/domain/time-weighted-return';
const days=Array.from({length:60},(_,i)=>new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10));
const sessions=days.filter(day=>![0,6].includes(new Date(day).getUTCDay()));
const obs=days.map(day=>({day,value:100,flow:0})) satisfies TwrObservation[];
const market=sessions.map((day,i)=>({day,value:100*(i%2?1.01:1)}));
test('daily volatility uses actual common market sessions and 21 returns',()=>{
 const paired=pairedDailyReturns(obs,market,days.at(-1)!);
 assert.equal(paired.length,sessions.length-1);
 assert.ok(paired.every(row=>row.portfolio===0));
 const chart=dailyRollingVolatility(paired,days.at(-1)!);
 assert.equal(chart.length,paired.length-20);
 assert.equal(chart[0].day,sessions[21]);
 assert.equal(chart[0].portfolio,0);
 const sample=paired.slice(0,21).map(row=>row.benchmark!);
 const avg=sample.reduce((s,n)=>s+n,0)/21;
 const expected=Math.sqrt(sample.reduce((s,n)=>s+(n-avg)**2,0)/20)*Math.sqrt(252);
 assert.ok(Math.abs(chart[0].benchmark!-expected)<1e-10);
 assert.equal(dailyVolatilityComparison(paired,days.at(-1)!,'12M').portfolio,null);
 assert.equal(dailyVolatilityComparison(paired,days.at(-1)!,'All').portfolio,0);
});
test('daily returns retain weekend movements and remove funding; missing prices stay unknown',()=>{
 const observations=[{day:'2025-01-03',value:100,flow:0},{day:'2025-01-04',value:110,flow:10},{day:'2025-01-05',value:121,flow:0},{day:'2025-01-06',value:121,flow:0}];
 const result=pairedDailyReturns(observations,[{day:'2025-01-03',value:100},{day:'2025-01-06',value:101}],'2025-01-06');
 assert.ok(Math.abs(result[0].portfolio!-10)<1e-10);
 const incomplete=pairedDailyReturns(obs.filter(p=>p.day!==sessions[10]),market,days.at(-1)!);
 assert.equal(incomplete[9].portfolio,null);
 assert.equal(dailyRollingVolatility(incomplete,days.at(-1)!)[0].portfolio,null);
});

test('standardized volatility table periods match independently selected daily observations',async()=>{
 const {dailyVolatilityForPeriod}=await import('../../src/modules/portfolio/domain/volatility');
 const paired=pairedDailyReturns(obs,market,days.at(-1)!);
 assert.deepEqual(dailyVolatilityForPeriod(paired,days.at(-1)!,'All'),dailyVolatilityComparison(paired,days.at(-1)!,'All'));
 assert.equal(dailyVolatilityForPeriod(paired,days.at(-1)!,'10Y').portfolio,null);
 assert.equal(dailyVolatilityForPeriod(paired,days.at(-1)!,'1Y').benchmark,null);
});
