/** Read-only, opt-in reconciliation against the selected account. Never writes portfolio data. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser} from '../src/lib/user-db';
import {getPortfolioMonths} from '../src/modules/portfolio/application/get-portfolio-months';
import {getPortfolioLedger} from '../src/modules/portfolio/application/get-portfolio-ledger';
import {getMonthPositions} from '../src/modules/portfolio/application/get-month-positions';
import {getHoldingsAnalytics} from '../src/modules/portfolio/application/get-holdings-analytics';
import {getOverviewData} from '../src/modules/portfolio/application/get-overview-data';
import {getOverviewPerformance} from '../src/modules/portfolio/application/get-overview-performance';
import {getPortfolioGains} from '../src/modules/portfolio/application/get-portfolio-gains';

async function main(){
 const db=getPrismaClient();assert.ok(db,'Database unavailable');
 const email=process.env.AUDIT_USER_EMAIL;assert.ok(email,'Set AUDIT_USER_EMAIL explicitly');
 const user=await db.user.findUniqueOrThrow({where:{email},select:{id:true}});
 const close=(a:number,b:number,tolerance=.011)=>assert.ok(Math.abs(a-b)<=tolerance,'Currency reconciliation failed');
 const report=await runAsUser(user.id,async()=>{
  const months=await getPortfolioMonths();const month=await getMonthPositions(months.at(-1)?.referenceDate);assert.ok(month);
  const ledger=await getPortfolioLedger(months);const output=[];
  for(const currency of ['USD','EUR','BRL'] as const){
   const rate=currency==='BRL'?1:currency==='EUR'?month.eurRate:month.usdRate;assert.ok(rate);
   const overview=await getOverviewData(month.referenceDate,currency);assert.ok(overview);
   const performance=await getOverviewPerformance(overview,ledger,currency);
   const holdings=await getHoldingsAnalytics(month,ledger,currency);
   assert.equal(overview.accountingCurrency,currency);
   close(overview.reporting.total[currency]!,overview.totalBrl/rate);
   close(overview.distribution.assets.reduce((n,p)=>n+p.valueUsd,0),overview.reporting.total[currency]!,.05);
   assert.ok(performance.length,'Missing portfolio observations');
   const rows=[];
   for(const position of holdings.positions){
    const metrics=holdings.data[position.id].positionMoney!;
    assert.equal(metrics.USD.currency,currency);
    if(!position.liquidated)close(metrics.USD.value!,position.totalBrl/rate);
    for(const metric of [metrics.USD,metrics.native]){
     for(const value of Object.values(metric))if(typeof value==='number')assert.ok(Number.isFinite(value));
     if(metric.invested!==null&&metric.invested>0&&metric.unrealized!==null){
      close(metric.invested*metric.unrealizedPercent!/100,metric.unrealized);
      close(metric.value!-metric.invested,metric.unrealized);
     }
    }
    if(position.valueCurrency===currency)for(const key of ['value','last','invested','unrealized','unrealizedPercent','totalGain','totalPercent','daily','dailyPercent'] as const){
     assert.equal(metrics.USD[key],metrics.native[key],`Native identity: ${key}`);
    }
    const details=position.liquidated?null:await getPortfolioGains(month.referenceDate,rate,currency,{assetId:position.assetId,accountId:position.accountId,valuations:holdings.positions.filter(p=>p.assetId===position.assetId&&!p.liquidated)});
    if(details?.composition){
     const c=details.composition;close(c.priceUsd+c.fxUsd+c.adjustmentUsd,c.totalUsd,.00001);
     close(c.totalUsd,metrics.USD.unrealized!);
     if(position.valueCurrency===currency)close(c.fxUsd,0);
    }
    rows.push({assetId:position.assetId,metrics,composition:details?.composition,issue:details?.issue});
   }
   output.push({currency,overview:{total:overview.reporting.total[currency],gains:overview.gains},observations:performance.length,unavailable:rows.filter(r=>r.metrics.USD.unrealized===null).length,rows});
  }
  return output;
 });
 if(process.env.AUDIT_OUTPUT)fs.writeFileSync(process.env.AUDIT_OUTPUT,JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify(report.map(r=>({currency:r.currency,holdings:r.rows.length,observations:r.observations,unavailable:r.unavailable,validated:true}))));
 await db.$disconnect();
}
main().catch(error=>{console.error(error.message);process.exitCode=1});
