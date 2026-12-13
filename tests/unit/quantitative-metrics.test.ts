import assert from 'node:assert/strict';
import test from 'node:test';
import { quantitativeMetrics, riskReturnStatistics, QUANTITATIVE_PERIODS } from '../../src/modules/portfolio/domain/quantitative-metrics';
import { riskMetrics, type MonthlyProfitability } from '../../src/modules/portfolio/domain/overview-analytics';
import type { TwrObservation } from '../../src/modules/portfolio/domain/time-weighted-return';
const near=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const rows:MonthlyProfitability[]=Array.from({length:12},(_,i)=>({month:`2025-${String(i+1).padStart(2,'0')}`,portfolio:i%2?-4:8,benchmark:i%2?-2:4,complete:true}));
const metric=(result:ReturnType<typeof quantitativeMetrics>,key:string)=>result.metrics.find(m=>m.key===key)!;
test('quantitative statistics use paired returns, sample annualized volatility and CAPM alpha',()=>{
 const result=quantitativeMetrics(rows,[],[],0,'1Y');
 assert.equal(result.available,true);assert.equal(result.metrics.length,12);
 const p=(Math.pow(1.08*.96,6)-1)*100,b=(Math.pow(1.04*.98,6)-1)*100;
 near(metric(result,'annualized').portfolio,p);near(metric(result,'annualized').benchmark,b);
 near(metric(result,'deviation').portfolio,Math.sqrt(12*.06**2/11)*Math.sqrt(12)*100);
 near(metric(result,'beta').portfolio,2);near(metric(result,'correlation').portfolio,1);near(metric(result,'alpha').portfolio,0);
 near(metric(result,'positive').portfolio,50);near(metric(result,'active').portfolio,p-b);
 near(metric(result,'sharpe').portfolio,.02/Math.sqrt(12*.06**2/11)*Math.sqrt(12));
 near(metric(result,'sortino').portfolio,.02/Math.sqrt(.04**2/2)*Math.sqrt(12));
 const risk=riskMetrics(rows,0);near(metric(result,'sharpe').portfolio,risk.sharpe!);
 near(metric(result,'upside').portfolio,(Math.pow(1.08,12)-1)/(Math.pow(1.04,12)-1)*100);
 near(metric(result,'downside').portfolio,(Math.pow(.96,12)-1)/(Math.pow(.98,12)-1)*100);
});
test('identical portfolio and benchmark have no active return or alpha and capture 100%',()=>{
 const result=quantitativeMetrics(rows.map(r=>({...r,portfolio:r.benchmark})),[],[],2);
 for(const key of ['alpha','active'])near(metric(result,key).portfolio,0);
 for(const key of ['upside','downside'])near(metric(result,key).portfolio,100);
 near(metric(result,'beta').portfolio,1);near(metric(result,'correlation').portfolio,1);
 near(metric(result,'sharpe').portfolio,metric(result,'sharpe').benchmark!);
});
test('incomplete years, missing months and missing rates never fabricate statistics',()=>{
 assert.equal(quantitativeMetrics(rows.slice(1),[],[],2,'1Y').available,false);
 assert.equal(quantitativeMetrics(rows,[],[],2,'3Y').available,false);
 assert.equal(quantitativeMetrics(rows.filter((_,i)=>i!==5),[],[],2).available,false);
 assert.equal(quantitativeMetrics(rows.map((r,i)=>i===5?{...r,portfolio:null}:r),[],[],2).available,false);
 const noRate=quantitativeMetrics(rows,[],[],null);
 assert.equal(metric(noRate,'alpha').portfolio,null);assert.equal(metric(noRate,'sharpe').portfolio,null);
 near(metric(noRate,'beta').portfolio,2);
 const partial=quantitativeMetrics([...rows,{month:'2026-01',portfolio:900,benchmark:900,complete:false}],[],[],0);
 near(metric(partial,'annualized').portfolio,metric(quantitativeMetrics(rows,[],[],0),'annualized').portfolio!);
});
test('zero variation, absent up/down months and total loss have defined boundaries',()=>{
 const flat=quantitativeMetrics(rows.map(r=>({...r,portfolio:0,benchmark:0})),[],[],0);
 assert.equal(metric(flat,'correlation').portfolio,null);assert.equal(metric(flat,'beta').portfolio,null);
 assert.equal(metric(flat,'sharpe').portfolio,null);assert.equal(metric(flat,'upside').portfolio,null);
 assert.equal(metric(flat,'downside').portfolio,null);near(metric(flat,'positive').portfolio,0);
 const lost=quantitativeMetrics(rows.map((r,i)=>({...r,portfolio:i===3?-100:0})),[],[],0);
 near(metric(lost,'annualized').portfolio,-100);
});
test('daily drawdown catches intramonth losses and excludes added capital',()=>{
 const observations:TwrObservation[]=[{day:'2024-12-31',value:100,flow:0}];
 const benchmark=[{day:'2024-12-31',value:100}];
 for(let t=Date.parse('2025-01-01');t<=Date.parse('2025-12-31');t+=86400000){
  const day=new Date(t).toISOString().slice(0,10);
  const dip=day==='2025-01-15',funded=day>='2025-01-16';
  observations.push({day,value:dip?80:funded?200:100,flow:day==='2025-01-16'?100:0});
  benchmark.push({day,value:dip?90:100});
 }
 const result=quantitativeMetrics(rows,observations,benchmark,0);
 near(metric(result,'drawdown').portfolio,-20);near(metric(result,'drawdown').benchmark,-10);
 const missing=observations.map(p=>p.day==='2025-02-01'?{...p,value:null}:p);
 assert.equal(metric(quantitativeMetrics(rows,missing,benchmark,0),'drawdown').portfolio,null);
});
test('dated currency conversion changes metrics symmetrically for the same investments',()=>{
 for(const fxReturn of [.01,-.02]){
  const converted=rows.map(r=>({...r,portfolio:((1+r.benchmark!/100)*(1+fxReturn)-1)*100,benchmark:((1+r.benchmark!/100)*(1+fxReturn)-1)*100}));
  const result=quantitativeMetrics(converted,[],[],2);
  near(metric(result,'active').portfolio,0);near(metric(result,'beta').portfolio,1);
  near(metric(result,'sharpe').portfolio,metric(result,'sharpe').benchmark!);
 }
});

test('account risk-free rate affects only alpha, Sharpe and Sortino in either reporting currency',()=>{
 for(const fxReturn of [0,.01,-.02]){
  const converted=rows.map(r=>({...r,portfolio:((1+r.portfolio!/100)*(1+fxReturn)-1)*100,benchmark:((1+r.benchmark!/100)*(1+fxReturn)-1)*100}));
  const zero=quantitativeMetrics(converted,[],[],0),higher=quantitativeMetrics(converted,[],[],10);
  for(const key of ['annualized','deviation','drawdown','correlation','beta','active','upside','downside','positive'])assert.deepEqual(metric(zero,key),metric(higher,key));
  for(const key of ['sharpe','sortino'])assert.ok(metric(higher,key).portfolio!<metric(zero,key).portfolio!);
  const delta=(Math.pow(1.1,1/12)-1)*1200*(metric(zero,'beta').portfolio!-1);
  near(metric(higher,'alpha').portfolio!-metric(zero,'alpha').portfolio!,delta);
  near(metric(higher,'sharpe').portfolio,riskMetrics(converted,10).sharpe!);
  near(metric(higher,'sortino').portfolio,riskMetrics(converted,10).sortino!);
 }
});
test('YTD uses only completed months of the displayed current year',()=>{
 const prior=rows.map(row=>({...row,month:row.month.replace('2025','2024')}));
 const current=[...rows.slice(0,3),{...rows[3],complete:false}];
 const result=quantitativeMetrics([...prior,...current],[],[],2,'YTD');
 assert.equal(result.months,3);
 assert.equal(result.from,'2024-12-31');
 assert.equal(result.through,'2025-03-31');
 assert.equal(result.available,true);
 assert.equal(quantitativeMetrics([...prior,{...rows[0],complete:false}],[],[],2,'YTD').available,false);
});

test('lightweight scatter statistics match the full metric suite in every period and currency scenario',()=>{
 for(const fxReturn of [0,.01,-.02])for(const missing of [false,true])for(const period of QUANTITATIVE_PERIODS){
  const converted=rows.map((row,index)=>({...row,portfolio:missing&&index===4?null:((1+row.portfolio!/100)*(1+fxReturn)-1)*100,benchmark:((1+row.benchmark!/100)*(1+fxReturn)-1)*100}));
  const full=quantitativeMetrics(converted,[],[],3,period),fast=riskReturnStatistics(converted,period);
  for(const key of ['portfolio','benchmark'] as const){
   assert.equal(fast[key].growth,metric(full,'annualized')[key]);
   assert.equal(fast[key].risk,metric(full,'deviation')[key]);
  }
 }
});
