import assert from 'node:assert/strict';
import test from 'node:test';
import { monthlyReturnYears, trailingReturns } from '../../src/modules/portfolio/domain/return-comparison';
import type { TwrObservation } from '../../src/modules/portfolio/domain/time-weighted-return';
const close=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
const point=(day:string,value:number,flow=0):TwrObservation=>({day,value,flow,inflow:Math.max(flow,0),outflow:Math.max(-flow,0)});
const pick=(rows:ReturnType<typeof trailingReturns>,key:string)=>rows.find(row=>row.key===key)!;
test('trailing TWR removes funding, aligns benchmark and reports percentage-point differences',()=>{
 const p=[point('2026-11-02',100),point('2026-12-01',100),point('2026-12-02',220,100)];
 const b=[{day:'2026-11-02',value:100},{day:'2026-12-01',value:100},{day:'2026-12-02',value:105}];
 const day=pick(trailingReturns(p,b,'2026-12-02'),'1d');
 close(day.portfolio,10);close(day.benchmark,5);close(day.difference,5);
 const sale=pick(trailingReturns([point('2026-12-01',100),point('2026-12-02',60,-50)],b,'2026-12-02'),'1d');
 close(sale.portfolio,10);
});
test('short history stays unavailable for full trailing ranges; calendar-to-date starts at inception',()=>{
 const p=[point('2026-12-02',110,100)];const b=[{day:'2026-12-01',value:100},{day:'2026-12-02',value:105}];
 const r=trailingReturns(p,b,'2026-12-02');
 assert.equal(pick(r,'1w').portfolio,null);assert.equal(pick(r,'3y').portfolio,null);
 close(pick(r,'mtd').portfolio,10);close(pick(r,'mtd').benchmark,5);
 assert.equal(pick(r,'mtd').from,'2026-12-01');
});
test('annual returns compound monthly values, while annual excess is a difference of compounded returns',()=>{
 const [year]=monthlyReturnYears([{month:'2026-01',portfolio:10,benchmark:5,complete:true},{month:'2026-02',portfolio:-10,benchmark:-5,complete:true}]);
 close(year.annual.portfolio,-1);close(year.annual.benchmark,-0.25);close(year.annual.difference,-0.75);
 close(year.months[0].difference,5);assert.equal(year.months[2].portfolio,null);
 const [missing]=monthlyReturnYears([{month:'2026-01',portfolio:null,benchmark:5,complete:true},{month:'2026-02',portfolio:10,benchmark:5,complete:true}]);
 assert.equal(missing.annual.portfolio,null);assert.equal(missing.annual.difference,null);close(missing.annual.benchmark,10.25);
});
test('CAGR is annualized only after the entire requested span exists; leap-day boundaries clamp',()=>{
 const r=trailingReturns([point('2023-02-28',100),point('2026-02-28',133.1)],[{day:'2023-02-28',value:100},{day:'2026-02-28',value:115.7625}],'2026-02-28');
 close(pick(r,'3y').portfolio,10);close(pick(r,'3y').benchmark,5);close(pick(r,'3y').difference,5);
 assert.equal(pick(r,'5y').portfolio,null);
 assert.equal(pick(trailingReturns([],[],'2024-02-29'),'1y').from,'2023-02-28');
});
test('unavailable benchmark never falls back to a different index or fabricates zero',()=>{
 const p=[point('2026-12-01',100),point('2026-12-02',110)];
 const r=pick(trailingReturns(p,[],'2026-12-02'),'1d');assert.equal(r.portfolio,null);assert.equal(r.benchmark,null);assert.equal(r.difference,null);
 const stale=pick(trailingReturns(p,[{day:'2026-11-01',value:100}],'2026-12-02'),'1d');assert.equal(stale.benchmark,null);
});
test('currency conversion changes relative returns correctly and preserves identical source comparisons',()=>{
 const usd=[point('2026-12-01',100),point('2026-12-02',110)];
 const benchmark=[{day:'2026-12-01',value:100},{day:'2026-12-02',value:105}];
 const dollar=pick(trailingReturns(usd,benchmark,'2026-12-02'),'1d');close(dollar.difference,5);
 // Both portfolio and benchmark use the same dated USD-to-reference conversion.
 for(const factor of [0.9,5]){
  const p=usd.map((p,i)=>({...p,value:p.value!*(i===0?factor:factor*1.1)}));
  const b=benchmark.map((p,i)=>({...p,value:p.value*(i===0?factor:factor*1.1)}));
  const row=pick(trailingReturns(p,b,'2026-12-02'),'1d');close(row.portfolio,21);close(row.benchmark,15.5);close(row.difference,5.5);
 }
});

test('paid dividends remain investment return, while contributions and commissions retain their proper treatment',()=>{
 const b=[{day:'2026-12-01',value:100},{day:'2026-12-02',value:105}];
 const dividends=pick(trailingReturns([point('2026-12-01',100),point('2026-12-02',100,-5)],b,'2026-12-02'),'1d');
 close(dividends.portfolio,5);close(dividends.difference,0);
 const commission=pick(trailingReturns([point('2026-12-02',99,100)],b,'2026-12-02'),'mtd');
 close(commission.portfolio,-1);
});


test('one day uses the latest two actual benchmark dates and the same portfolio window',()=>{
 const p=[point('2026-11-27',100),point('2026-11-30',220,100),point('2026-12-01',500)];
 const b=[{day:'2026-11-27',value:100},{day:'2026-11-30',value:105}];
 const r=pick(trailingReturns(p,b,'2026-12-01'),'1d');
 assert.equal(r.from,'2026-11-27');assert.equal(r.through,'2026-11-30');
 close(r.portfolio,10);close(r.benchmark,5);close(r.difference,5);
 const missing=pick(trailingReturns([p[0],p[2]],b,'2026-12-01'),'1d');
 assert.equal(missing.portfolio,null);assert.equal(missing.difference,null);close(missing.benchmark,5);
 const stale=pick(trailingReturns(p,b,'2026-12-10'),'1d');
 assert.equal(stale.portfolio,null);assert.equal(stale.benchmark,null);
 const unchanged=pick(trailingReturns(p,[b[0],{...b[1],value:100}],'2026-12-01'),'1d');
 close(unchanged.benchmark,0);
 const future=pick(trailingReturns(p,[...b,{day:'2026-12-02',value:200}],'2026-12-01'),'1d');
 close(future.benchmark,5);
});
