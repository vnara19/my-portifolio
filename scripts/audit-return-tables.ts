/** Read-only reconciliation of live table inputs in every supported reporting currency. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser} from '../src/lib/user-db';
import {getPortfolioMonths} from '../src/modules/portfolio/application/get-portfolio-months';
import {getPortfolioLedger} from '../src/modules/portfolio/application/get-portfolio-ledger';
import {getOverviewData} from '../src/modules/portfolio/application/get-overview-data';
import {getOverviewPerformance} from '../src/modules/portfolio/application/get-overview-performance';
import {getSp500Benchmark} from '../src/modules/quotes/application/sp500-benchmark';
import {getOverviewBenchmark} from '../src/modules/portfolio/application/get-overview-benchmark';
import {returnBaselineDay} from '../src/modules/portfolio/domain/time-weighted-return';
import {trailingReturns,monthlyReturnYears} from '../src/modules/portfolio/domain/return-comparison';
import {monthlyProfitability} from '../src/modules/portfolio/domain/overview-analytics';
import {quantitativeMetrics} from '../src/modules/portfolio/domain/quantitative-metrics';
import {chartPeriodChange} from '../src/modules/portfolio/domain/period-performance';
async function main(){
 const db=getPrismaClient()!;assert.ok(process.env.AUDIT_USER_EMAIL);
 const user=await db.user.findUniqueOrThrow({where:{email:process.env.AUDIT_USER_EMAIL},select:{id:true,riskFreeRate:true}});
 const close=(a:number|null,b:number|null)=>{if(a===null||b===null)assert.equal(a,b);else assert.ok(Math.abs(a-b)<1e-8);};
 const source=await getSp500Benchmark();assert.equal(source.available,true,'Benchmark source unavailable');
 await runAsUser(user.id,async()=>{
  const months=await getPortfolioMonths(),ledger=await getPortfolioLedger(months);
  for(const currency of ['USD','EUR','BRL'] as const){
   const overview=await getOverviewData(months.at(-1)?.referenceDate,currency);assert.ok(overview);
   const points=await getOverviewPerformance(overview,ledger,currency),asOf=points.at(-1)!.day;
   const benchmark=await getOverviewBenchmark(source,returnBaselineDay(points),asOf,currency);assert.equal(benchmark.available,true,`${currency} converted benchmark unavailable`);
   const trailing=trailingReturns(points,benchmark.points,asOf),monthly=monthlyProfitability(points,benchmark.points,asOf),years=monthlyReturnYears(monthly);
   for(const key of ['1m','3m','ytd','1y'] as const)close(trailing.find(row=>row.key===key)!.portfolio,chartPeriodChange(points,asOf,key,null).percent);
   for(const row of trailing)close(row.difference,row.portfolio!==null&&row.benchmark!==null?row.portfolio-row.benchmark:null);
   for(const year of years){
    const rows=monthly.filter(row=>row.month.startsWith(year.year));
    for(const key of ['portfolio','benchmark'] as const){
     const values=rows.map(row=>row[key]);
     close(year.annual[key],values.every(value=>value!==null)?(values.reduce<number>((n,v)=>n*(1+v!/100),1)-1)*100:null);
     for(const cell of year.months)close(cell[key],monthly.find(row=>row.month===cell.month)?.[key]??null);
    }
    close(year.annual.difference,year.annual.portfolio!==null&&year.annual.benchmark!==null?year.annual.portfolio-year.annual.benchmark:null);
   }
   const rate=user.riskFreeRate.toNumber();
   const quantitative=quantitativeMetrics(monthly,points,benchmark.points,rate);
   assert.equal(quantitative.available,true);
   const complete=monthly.filter(r=>r.complete),n=complete.length;
   const get=(key:string)=>quantitative.metrics.find(m=>m.key===key)!;
   for(const series of ['portfolio','benchmark'] as const){
    const values=complete.map(r=>r[series]!/100),mean=values.reduce((s,v)=>s+v,0)/n;
    const sd=Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/(n-1));
    const downside=Math.sqrt(values.reduce((s,v)=>s+Math.min(0,v-(Math.pow(1+rate/100,1/12)-1))**2,0)/n);
    close(get('annualized')[series],(Math.pow(values.reduce((f,v)=>f*(1+v),1),12/n)-1)*100);
    close(get('deviation')[series],sd*Math.sqrt(12)*100);
    close(get('sharpe')[series],sd>1e-12?(mean-(Math.pow(1+rate/100,1/12)-1))/sd*Math.sqrt(12):null);
    close(get('sortino')[series],downside>1e-12?(mean-(Math.pow(1+rate/100,1/12)-1))/downside*Math.sqrt(12):null);
    close(get('positive')[series],values.filter(v=>v>0).length/n*100);
    assert.ok(get('drawdown')[series]!==null&&get('drawdown')[series]!<=0&&get('drawdown')[series]!>=-100);
   }
   close(get('active').portfolio,get('annualized').portfolio!-get('annualized').benchmark!);
   close(get('beta').benchmark,1);close(get('correlation').benchmark,1);
   const pv=complete.map(r=>r.portfolio!/100),bv=complete.map(r=>r.benchmark!/100);
   const avg=(values:number[])=>values.reduce((s,v)=>s+v,0)/values.length;
   const pm=avg(pv),bm=avg(bv),variance=avg(bv.map(v=>(v-bm)**2));
   const covariance=avg(pv.map((v,i)=>(v-pm)*(bv[i]-bm)));
   const expectedBeta=covariance/variance;
   close(get('beta').portfolio,expectedBeta);
   close(get('correlation').portfolio,covariance/Math.sqrt(variance*avg(pv.map(v=>(v-pm)**2))));
   const monthlyRf=Math.pow(1+rate/100,1/12)-1;
   close(get('alpha').portfolio,(pm-monthlyRf-expectedBeta*(bm-monthlyRf))*1200);
   for(const [key,up] of [['upside',true],['downside',false]] as const){
    const paired=complete.filter(r=>up?r.benchmark!>0:r.benchmark!<0);
    const compound=(values:number[])=>Math.pow(values.reduce((f,v)=>f*(1+v/100),1),12/values.length)-1;
    close(get(key).portfolio,paired.length?compound(paired.map(r=>r.portfolio!))/compound(paired.map(r=>r.benchmark!))*100:null);
   }
   for(const testRate of [0,10]){
    const alternative=quantitativeMetrics(monthly,points,benchmark.points,testRate);
    for(const metric of quantitative.metrics){
     const other=alternative.metrics.find(m=>m.key===metric.key)!;
     if(!['alpha','sharpe','sortino'].includes(metric.key))assert.deepEqual(metric,other);
    }
   }

   assert.equal(quantitativeMetrics(monthly,points,benchmark.points,rate,'10Y').available,false);
   console.log(JSON.stringify({currency,asOf,observations:points.length,trailingPeriods:trailing.length,months:monthly.length,years:years.length,quantitativeMetrics:quantitative.metrics.length,quantitativeMonths:quantitative.months,validated:true}));
  }
 });await db.$disconnect();
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
