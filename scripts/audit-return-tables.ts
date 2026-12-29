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
   console.log(JSON.stringify({currency,asOf,observations:points.length,trailingPeriods:trailing.length,months:monthly.length,years:years.length,validated:true}));
  }
 });await db.$disconnect();
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
