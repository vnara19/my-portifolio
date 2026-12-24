/** Read-only chart/ledger audit, restricted to the fictional loopback portfolio. */
import assert from "node:assert/strict";
import {getCashState} from "../src/modules/portfolio/application/cash";
import {getCashFx} from "../src/modules/portfolio/application/cash-valuation";
import {cashHistorySeries} from "../src/modules/portfolio/domain/cash-history-series";
import {dividendHistorySeries} from "../src/modules/portfolio/domain/dividend-history-series";
import {CHART_PERIODS} from "../src/modules/portfolio/domain/chart-period";
import {readFileSync} from "node:fs";
import {config,parse} from "dotenv";
import {getPrismaClient} from "../src/lib/prisma";
import {runAsUser} from "../src/lib/user-db";
import {getPortfolioMonths} from "../src/modules/portfolio/application/get-portfolio-months";
import {getPortfolioLedger} from "../src/modules/portfolio/application/get-portfolio-ledger";
import {getOverviewData} from "../src/modules/portfolio/application/get-overview-data";
import {getOverviewPerformanceWithAssets} from "../src/modules/portfolio/application/get-overview-performance";
import {timeWeightedReturns} from "../src/modules/portfolio/domain/time-weighted-return";
async function main(){
 config({quiet:true});const local=parse(readFileSync('.env.docker'));const {validateDockerEnvironment}=await import('./docker-local.mjs');validateDockerEnvironment(local);Object.assign(process.env,local);
 const db=getPrismaClient()!;
 try{
 const user=await db.user.findUniqueOrThrow({where:{email:'demo@portfolio.test'}});
 await runAsUser(user.id,async()=>{
 const months=await getPortfolioMonths(),ledger=await getPortfolioLedger(months);
 console.info(JSON.stringify({assets:await db.asset.count({where:{userId:user.id}}),transactions:await db.positionTransaction.groupBy({by:['kind'],where:{userId:user.id},_count:true}),cash:await db.cashMovement.groupBy({by:['kind'],where:{userId:user.id},_count:true}),months:months.length}));
 for(const currency of ['USD','EUR','BRL'] as const){
 const overview=await getOverviewData(months.at(-1)?.referenceDate,currency);
 const series=await getOverviewPerformanceWithAssets(overview,ledger,currency);
 const twr=timeWeightedReturns(series.portfolio);
 assert.ok(series.portfolio.length>=1000);assert.ok(series.portfolio.every(row=>row.value!==null),`${currency}: portfolio gap`);assert.ok(twr.every(row=>row.percent!==null),`${currency}: return gap`);
 assert.ok(overview?.gains.totalUsd!==null,`${currency}: unavailable profit ${overview?.gains.issue}`);assert.ok(overview!.realizedHistory.length>20);
 const cash=await getCashState(),cashFx=await getCashFx();assert.ok(cash);const through=series.portfolio.at(-1)!.day;
 const cashPoints=cashHistorySeries(cash.legs,through,currency,cashFx);assert.ok(cashPoints.every(row=>row.value!==null));
 const payments=cash.movements.map(row=>({kind:row.kind,day:row.occurredOn.toISOString().slice(0,10),currency:row.currency as 'USD'|'EUR'|'BRL',amount:row.amount.toFixed(),fxBrl:row.fxBrl.toFixed(),usdRateBrl:row.usdRateBrl?.toFixed()??null,eurRateBrl:row.eurRateBrl?.toFixed()??null}));
 for(const period of CHART_PERIODS){const points=dividendHistorySeries(payments,through,currency,period.key,series.portfolio[0].day);assert.ok(points.every(row=>row.value!==null));assert.ok(points.at(-1)!.value!>0);}
 const missing=Object.entries(series.assets).map(([id,rows])=>({name:ledger?.originals.find(t=>t.assetId===id)?.assetName,valid:rows.filter(r=>r.value!==null).length,points:rows.length})).filter(row=>row.valid<row.points*.95);
 assert.equal(missing.length,0);
 console.info(JSON.stringify({currency,profit:overview?.gains.totalUsd,dividends:overview?.dividendsReceived,cashPoints:cashPoints.length,history:overview?.history.length,points:series.portfolio.length,valid:series.portfolio.filter(r=>r.value!==null).length,twrValid:twr.filter(p=>p.percent!==null).length,first:series.portfolio[0],last:series.portfolio.at(-1),missingAssets:missing}));
 }
 });
 }finally{await db.$disconnect();}
}main().catch(e=>{console.error(e.message);process.exitCode=1;});
