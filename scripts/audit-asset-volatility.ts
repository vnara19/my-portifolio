/** Read-only independent check of displayed 21-session asset volatility. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser} from '../src/lib/user-db';
import {getPortfolioMonths} from '../src/modules/portfolio/application/get-portfolio-months';
import {getPortfolioLedger} from '../src/modules/portfolio/application/get-portfolio-ledger';
import {getMonthPositions} from '../src/modules/portfolio/application/get-month-positions';
import {getOverviewData} from '../src/modules/portfolio/application/get-overview-data';
import {getOverviewPerformanceWithAssets} from '../src/modules/portfolio/application/get-overview-performance';
import {getSp500Benchmark} from '../src/modules/quotes/application/sp500-benchmark';
import {getOverviewBenchmark} from '../src/modules/portfolio/application/get-overview-benchmark';
import {assetDrawdowns} from '../src/modules/portfolio/domain/asset-drawdown';
import {assetDailyReturns} from '../src/modules/portfolio/domain/asset-volatility';
import {dailyRollingVolatility} from '../src/modules/portfolio/domain/volatility';
async function main(){
 const db=getPrismaClient()!;
 try{
 const owners=await db.user.findMany({where:{months:{some:{positions:{some:{}}}}},select:{id:true},take:2});assert.equal(owners.length,1);
 const raw=await getSp500Benchmark();
 await runAsUser(owners[0].id,async()=>{
 const months=await getPortfolioMonths(),month=await getMonthPositions(months.at(-1)?.referenceDate);assert.ok(month);
 const ledger=await getPortfolioLedger(months);
 for(const currency of ['USD','EUR','BRL'] as const){
 const overview=await getOverviewData(month.referenceDate,currency);assert.ok(overview);
 const history=await getOverviewPerformanceWithAssets(overview,ledger,currency),asOf=history.portfolio.at(-1)!.day;
 const benchmark=await getOverviewBenchmark(raw,history.portfolio[0]?.day,asOf,currency);
 const assets=await db.asset.findMany({where:{id:{in:Object.keys(history.assets)}},select:{id:true,name:true}});
 const series=assetDrawdowns(Object.entries(history.assets).map(([id,observations])=>({id,name:assets.find(a=>a.id===id)?.name??id,observations})),assets.map(a=>({...a,color:'#fff'})),asOf);
 let checked=0;const peaks=[];
 for(const asset of series){
 const daily=assetDailyReturns(asset,benchmark.points,asOf),actual=dailyRollingVolatility(daily,asOf);
 for(let i=20;i<daily.length;i++){
 const window=daily.slice(i-20,i+1),values=window.map(p=>p.portfolio);
 const expected=values.some(v=>v===null)||window.some(p=>p.benchmark===null)?null:(()=>{const v=values as number[],mean=v.reduce((a,b)=>a+b,0)/21;return Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/20)*Math.sqrt(252);})();
 const plotted=actual[i-20]?.portfolio;assert.ok(expected===null?plotted===null:plotted!=null&&Math.abs(plotted-expected)<1e-8);checked++;
 }
 if(/2065/.test(asset.name))peaks.push({asset:asset.name,onScreenshotDate:actual.find(p=>p.day==='2026-10-27')?.portfolio,max:Math.max(...actual.flatMap(p=>p.portfolio===null?[]:[p.portfolio]))});
 }
 console.log(JSON.stringify({currency,checked,treasury:peaks,validated:true}));
 }
 });
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e.stack??e.message);process.exitCode=1;});
