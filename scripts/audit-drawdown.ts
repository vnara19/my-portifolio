/** Read-only replay of a private multi-currency audit; never outputs portfolio amounts. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {drawdownHistory,DRAWDOWN_PERIODS} from '../src/modules/portfolio/domain/drawdown';
import type {TwrObservation} from '../src/modules/portfolio/domain/time-weighted-return';
const file=process.env.AUDIT_INPUT;assert.ok(file);
const reports=JSON.parse(fs.readFileSync(file,'utf8')) as {currency:string;performance:TwrObservation[];benchmark:{points:{day:string;value:number}[]}}[];
for(const report of reports){
 for(const period of DRAWDOWN_PERIODS){
  const points=drawdownHistory(report.performance,report.benchmark.points,report.performance.at(-1)!.day,period);
  if(!points.length){assert.notEqual(period,'All');continue;}
  for(const point of points)for(const value of [point.portfolio,point.benchmark])assert.ok(value===null||Number.isFinite(value)&&value<=1e-10&&value>=-100);
  // Independently reconstruct daily wealth over the exact window, with initial inflows and terminal outflows.
  const first=points[0].day;let wealth=1,peak=1;let previous=report.performance.findLast(p=>p.day<=first)?.value??0;
  for(const observation of report.performance.filter(p=>p.day>first)){
   if(observation.value===null||observation.flow===null)break;
   const start=previous+(observation.inflow??Math.max(observation.flow,0));
   if(start>0)wealth*=(observation.value+(observation.outflow??Math.max(-observation.flow,0)))/start;
   peak=Math.max(peak,wealth);const actual=points.find(p=>p.day===observation.day)?.portfolio;
   if(actual!==null&&actual!==undefined)assert.ok(Math.abs(actual-(wealth/peak-1)*100)<1e-7);
   previous=observation.value;
  }
 }
 console.log(JSON.stringify({currency:report.currency,periods:DRAWDOWN_PERIODS.length,observations:report.performance.length,drawdownValidated:true}));
}
