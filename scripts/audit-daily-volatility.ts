/** Read-only multi-currency replay with independent sample-variance checks. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pairedDailyReturns,dailyRollingVolatility,dailyVolatilityComparison,dailyVolatilityForPeriod,VOLATILITY_WINDOWS} from '../src/modules/portfolio/domain/volatility';
import {DRAWDOWN_PERIODS,drawdownHistory,maximumDrawdown} from '../src/modules/portfolio/domain/drawdown';
import {monthlyProfitability} from '../src/modules/portfolio/domain/overview-analytics';
import {quantitativeMetrics,QUANTITATIVE_PERIODS} from '../src/modules/portfolio/domain/quantitative-metrics';
import type {TwrObservation} from '../src/modules/portfolio/domain/time-weighted-return';
const file=process.env.AUDIT_INPUT;assert.ok(file);
const reports=JSON.parse(fs.readFileSync(file,'utf8')) as {currency:string;performance:TwrObservation[];benchmark:{points:{day:string;value:number}[]}}[];
const std=(values:number[])=>{const avg=values.reduce((s,n)=>s+n,0)/values.length;return Math.sqrt(values.reduce((s,n)=>s+(n-avg)**2,0)/(values.length-1))*Math.sqrt(252);};
for(const report of reports){
 const asOf=report.performance.at(-1)!.day,daily=pairedDailyReturns(report.performance,report.benchmark.points,asOf);
 assert.ok(daily.length>21);
 for(const row of daily)assert.ok(![0,6].includes(new Date(row.day).getUTCDay()));
 const points=dailyRollingVolatility(daily,asOf);
 for(let i=0;i<points.length;i++)for(const key of ['portfolio','benchmark'] as const){
  const sample=daily.slice(i,i+21).map(row=>row[key]);
  if(sample.some(v=>v===null))assert.equal(points[i][key],null);
  else assert.ok(Math.abs(points[i][key]!-std(sample as number[]))<1e-8);
 }
 const all=dailyVolatilityComparison(daily,asOf,'All');
 for(const key of ['portfolio','benchmark'] as const)assert.ok(Math.abs(all[key]!-std(daily.map(r=>r[key]!)))<1e-8);
 for(const period of DRAWDOWN_PERIODS){
  for(const row of dailyRollingVolatility(daily,asOf,period))for(const value of [row.portfolio,row.benchmark])assert.ok(value===null||Number.isFinite(value)&&value>=0);
  for(const value of Object.values(dailyVolatilityForPeriod(daily,asOf,period)))assert.ok(value===null||Number.isFinite(value)&&value>=0);
  const chart=drawdownHistory(report.performance,report.benchmark.points,asOf,period),summary=maximumDrawdown(chart);
  for(const key of ['portfolio','benchmark'] as const){
   if(chart.length>1&&chart.every(row=>row[key]!==null))assert.equal(summary[key],Math.min(0,...chart.map(row=>row[key]!)));
   else assert.equal(summary[key],null);
  }
 }
 for(const window of VOLATILITY_WINDOWS)for(const value of Object.values(dailyVolatilityComparison(daily,asOf,window)))assert.ok(value===null||Number.isFinite(value)&&value>=0);
 const monthly=monthlyProfitability(report.performance,report.benchmark.points,asOf);
 for(const period of QUANTITATIVE_PERIODS){const result=quantitativeMetrics(monthly,report.performance,report.benchmark.points,2,period);for(const row of result.metrics)for(const value of [row.portfolio,row.benchmark])assert.ok(value===null||Number.isFinite(value));}
 console.log(JSON.stringify({currency:report.currency,pairedSessions:daily.length,rollingPoints:points.length,periods:DRAWDOWN_PERIODS.length,validated:true}));
}
