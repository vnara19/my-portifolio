import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compoundCdi} from '@/modules/portfolio/domain/cdi-benchmark';
import {benchmarkInReference} from '@/modules/portfolio/domain/benchmark-reporting';
import {parseBenchmark,requireBenchmarkCurrency} from '@/modules/portfolio/domain/benchmark';
import {riskMetrics} from '@/modules/portfolio/domain/overview-analytics';
const points=[{day:'2026-01-02',value:100},{day:'2026-01-05',value:110}];
const usd=[{day:'2026-01-02',rate:5,provider:'ecb'},{day:'2026-01-05',rate:6,provider:'ecb'}];
const eur=[{day:'2026-01-02',rate:6,provider:'ecb'},{day:'2026-01-05',rate:7.2,provider:'ecb'}];
test('benchmark identity and CDI permission do not depend on venue or holdings',()=>{
 assert.equal(parseBenchmark('CDI'),'CDI');assert.equal(parseBenchmark('usd'),null);
 assert.throws(()=>requireBenchmarkCurrency('CDI',['USD','EUR']),/BRL/);
 requireBenchmarkCurrency('CDI',['BRL']);requireBenchmarkCurrency('SP500',['EUR']);
});
test('all nine native/reporting benchmark crosses use levels and dated FX exactly once',()=>{
 const rates={BRL:[1,1],USD:[5,6],EUR:[6,7.2]};
 for(const native of ['USD','EUR','BRL'] as const)for(const reference of ['USD','EUR','BRL'] as const){
  const converted=benchmarkInReference(points,reference,usd,eur,native)!;
  converted.forEach((point,index)=>assert.ok(Math.abs(point.value-points[index].value*rates[native][index]/rates[reference][index])<1e-10));
 }
 assert.equal(benchmarkInReference(points,'EUR',usd,eur.map(p=>({...p,provider:'other'})),'USD'),null);
 assert.equal(benchmarkInReference([{day:'2026-02-01',value:100}],'USD',usd,eur,'BRL'),null);
});
test('USD cash is flat in USD and follows the dated currency cross elsewhere',()=>{
 const dollar=points.map(point=>({...point,value:1}));
 assert.deepEqual(benchmarkInReference(dollar,'USD',[],[]),dollar);
 const brl=benchmarkInReference(dollar,'BRL',usd,eur)!;
 assert.ok(Math.abs((brl[1].value/brl[0].value-1)*100-20)<1e-10);
 const rows=[{month:'2026-01',portfolio:1,benchmark:0,complete:true},{month:'2026-02',portfolio:2,benchmark:0,complete:true}];
 assert.equal(riskMetrics(rows,2).beta,null);assert.equal(riskMetrics(rows,2).benchmarkSharpe,null);
});
test('CDI compounds daily fixings, carries Friday overnight to Monday and never annualizes a daily input twice',()=>{
 const rows=[{date:'2026-01-02',dailyPercent:'0.1'},{date:'2026-01-05',dailyPercent:'0.2'},{date:'2026-01-06',dailyPercent:'0.3'}];
 const index=compoundCdi(rows,'2026-01-06');
 assert.equal(index[0].value,100);assert.equal(index[1].value,100.1);assert.equal(index[2].value,100.3002);
 assert.equal(compoundCdi(rows,'2026-01-05').length,2);
 assert.throws(()=>compoundCdi([...rows,rows[2]],'2026-01-06'));
 assert.throws(()=>compoundCdi([{date:'2026-01-02',dailyPercent:'-1'}],'2026-01-06'));
 assert.deepEqual(compoundCdi([],'2026-01-06'),[]);
});
