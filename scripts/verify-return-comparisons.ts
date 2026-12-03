/** Reconcile the pure tables against an existing private, read-only currency audit. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {trailingReturns,monthlyReturnYears} from '../src/modules/portfolio/domain/return-comparison';
import {chartPeriodChange} from '../src/modules/portfolio/domain/period-performance';
import {monthlyProfitability} from '../src/modules/portfolio/domain/overview-analytics';
import type {TwrObservation} from '../src/modules/portfolio/domain/time-weighted-return';
import type {BenchmarkPoint} from '../src/modules/quotes/application/sp500-benchmark';
const file=process.env.AUDIT_INPUT;assert.ok(file,'Set AUDIT_INPUT to a private currency audit.');
const reports=JSON.parse(fs.readFileSync(file,'utf8')) as {currency:string;performance:TwrObservation[];benchmark:{points:BenchmarkPoint[]}}[];
assert.deepEqual(reports.map(row=>row.currency).sort(),['BRL','EUR','USD']);
const close=(a:number|null,b:number|null)=>{if(a===null||b===null)assert.equal(a,b);else assert.ok(Math.abs(a-b)<1e-8);};
for(const report of reports){
 const points=report.performance,asOf=points.at(-1)!.day;
 const monthly=monthlyProfitability(points,report.benchmark.points,asOf);
 const tables=trailingReturns(points,report.benchmark.points,asOf);
 for(const key of ['1m','3m','ytd','1y'] as const)close(tables.find(row=>row.key===key)!.portfolio,chartPeriodChange(points,asOf,key,null).percent);
 for(const row of tables)close(row.difference,row.portfolio!==null&&row.benchmark!==null?row.portfolio-row.benchmark:null);
 const years=monthlyReturnYears(monthly);
 for(const year of years){
  const actual=monthly.filter(row=>row.month.startsWith(year.year));
  for(const key of ['portfolio','benchmark'] as const){
   const values=actual.map(row=>row[key]);
   close(year.annual[key],values.every(value=>value!==null)?(values.reduce<number>((factor,value)=>factor*(1+value!/100),1)-1)*100:null);
   for(const cell of year.months)close(cell[key],monthly.find(row=>row.month===cell.month)?.[key]??null);
  }
  close(year.annual.difference,year.annual.portfolio!==null&&year.annual.benchmark!==null?year.annual.portfolio-year.annual.benchmark:null);
 }
 console.log(JSON.stringify({currency:report.currency,observations:points.length,asOf,trailingPeriods:tables.length,months:monthly.length,years:years.length,validated:true}));
}
