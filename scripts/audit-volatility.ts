/** Read-only replay. Prints validation status, never portfolio returns or amounts. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {monthlyProfitability} from '../src/modules/portfolio/domain/overview-analytics';
import {quantitativeMetrics} from '../src/modules/portfolio/domain/quantitative-metrics';
import {rollingVolatility,volatilityComparison,VOLATILITY_WINDOWS} from '../src/modules/portfolio/domain/volatility';
import type {TwrObservation} from '../src/modules/portfolio/domain/time-weighted-return';
const file=process.env.AUDIT_INPUT;assert.ok(file);
const reports=JSON.parse(fs.readFileSync(file,'utf8')) as {currency:string;performance:TwrObservation[];benchmark:{points:{day:string;value:number}[]}}[];
for(const report of reports){
 const asOf=report.performance.at(-1)!.day,rows=monthlyProfitability(report.performance,report.benchmark.points,asOf);
 const metrics=quantitativeMetrics(rows,report.performance,report.benchmark.points,2,'All');
 const all=volatilityComparison(rows,asOf,'All'),std=metrics.metrics.find(m=>m.key==='deviation')!;
 for(const series of ['portfolio','benchmark'] as const){
  assert.ok(all[series]!==null&&std[series]!==null);
  assert.ok(Math.abs(all[series]!-std[series]!)<1e-8);
 }
 const history=rollingVolatility(rows,asOf);
 assert.ok(history.length>0);
 const last=history.at(-1)!,latest=volatilityComparison(rows,asOf,'12M');
 assert.deepEqual(latest,{portfolio:last.portfolio,benchmark:last.benchmark});
 for(const window of VOLATILITY_WINDOWS){
  const measured=volatilityComparison(rows,asOf,window);
  for(const value of Object.values(measured))assert.ok(value===null||Number.isFinite(value)&&value>=0);
 }
 console.log(JSON.stringify({currency:report.currency,windows:4,rollingPoints:history.length,consistentWithQuantitativeMetrics:true}));
}
