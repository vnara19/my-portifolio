/** Read-only, opt-in reconciliation against the selected account. Never writes portfolio data. */
import 'dotenv/config';
import {monthlyReturnYears,trailingReturns} from '../src/modules/portfolio/domain/return-comparison';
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
import {overviewPerformanceMetrics} from '../src/modules/portfolio/domain/overview-performance-metrics';
import {monthlyProfitability,profitHistory,riskMetrics} from '../src/modules/portfolio/domain/overview-analytics';
import {CHART_PERIODS} from '../src/modules/portfolio/domain/chart-period';
import {chartPeriodChange,portfolioPeriodStart} from '../src/modules/portfolio/domain/period-performance';
import {timeWeightedReturns,returnBaselineDay,type TwrObservation} from '../src/modules/portfolio/domain/time-weighted-return';
import {getSp500Benchmark} from '../src/modules/quotes/application/sp500-benchmark';
import {readTreasuryBook} from '../src/modules/quotes/infrastructure/treasury';
import {getOverviewBenchmark} from '../src/modules/portfolio/application/get-overview-benchmark';
import {getCashState} from '../src/modules/portfolio/application/cash';
import {getCashFx} from '../src/modules/portfolio/application/cash-valuation';
import {cashGains,cashValuationFx} from '../src/modules/portfolio/domain/cash-reporting';
import {getPortfolioGains} from '../src/modules/portfolio/application/get-portfolio-gains';

/** Independent arithmetic oracle for linked returns and monthly population risk ratios. */
function independentReturns(points:TwrObservation[]){
 let factor=1,previous=0,valid=true;
 return points.map((point,index)=>{
  const incoming=point.inflow??Math.max(point.flow??0,0),outgoing=point.outflow??Math.max(-(point.flow??0),0);
  if(point.value===null||point.flow===null||point.inflow===null||point.outflow===null)valid=false;
  if(valid){
   if(index===0&&incoming===0&&outgoing===0){previous=point.value!;return 0;}
   const capital=previous+incoming,ending=point.value!+outgoing;
   if(capital>0)factor*=ending/capital;else if(Math.abs(ending)>1e-7)valid=false;
  }
  previous=point.value??0;return valid?(factor-1)*100:null;
 });
}
function independentRisk(rows:ReturnType<typeof monthlyProfitability>,annual:number){
 const complete=rows.filter(row=>row.complete);
 const empty={beta:null,sharpe:null,sortino:null,benchmarkSharpe:null,benchmarkSortino:null};
 if(complete.length<2||complete.some(row=>row.portfolio===null||row.benchmark===null))return empty;
 const p=complete.map(row=>row.portfolio!/100),b=complete.map(row=>row.benchmark!/100),mean=(v:number[])=>v.reduce((sum,n)=>sum+n,0)/v.length;
 const pm=mean(p),bm=mean(b),bv=mean(b.map(n=>(n-bm)**2));
 const ratios=(v:number[])=>{const m=mean(v),excess=m-(Math.pow(1+annual/100,1/12)-1),sd=Math.sqrt(v.reduce((sum,n)=>sum+(n-m)**2,0)/(v.length-1)),down=Math.sqrt(mean(v.map(n=>Math.min(n-(Math.pow(1+annual/100,1/12)-1),0)**2)));return {sharpe:sd>1e-12?excess/sd*Math.sqrt(12):null,sortino:down>1e-12?excess/down*Math.sqrt(12):null};};
 const pr=ratios(p),br=ratios(b);
 return {beta:bv>1e-12?mean(p.map((n,i)=>(n-pm)*(b[i]-bm)))/bv:null,...pr,benchmarkSharpe:br.sharpe,benchmarkSortino:br.sortino};
}

async function main(){
 const db=getPrismaClient();assert.ok(db,'Database unavailable');
 const email=process.env.AUDIT_USER_EMAIL;
 const owners=await db.user.findMany({where:email?{email}:{months:{some:{positions:{some:{}}}}},select:{id:true,riskFreeRate:true},take:2});
 assert.equal(owners.length,1,'Set AUDIT_USER_EMAIL explicitly when the portfolio owner is ambiguous');
 const user=owners[0];
 const close=(a:number,b:number,tolerance=.011)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tolerance,`Currency reconciliation failed: ${a} vs ${b}`);
 // Resolve the shared official origin once before comparing currency runs. A cold
 // CSV download can exceed the UI's bounded eight-second origin wait; availability
 // must not be mistaken for a currency-dependent change to native performance.
 await readTreasuryBook();
 const benchmark=await getSp500Benchmark();
 const report=await runAsUser(user.id,async()=>{
  const months=await getPortfolioMonths();const month=await getMonthPositions(months.at(-1)?.referenceDate);assert.ok(month);
  const ledger=await getPortfolioLedger(months);const output=[];
  const fx=await db.dailyQuote.findMany({where:{symbol:{in:['USD','EUR']}},orderBy:{quoteDate:'asc'},select:{symbol:true,quoteDate:true,valueBrl:true}});
  const datedRate=(currency:string,day:string)=>currency==='BRL'?1:fx.filter(q=>q.symbol===currency&&q.quoteDate.toISOString().slice(0,10)<=day&&Date.parse(day)-+q.quoteDate<=7*86400000).at(-1)?.valueBrl.toNumber()??null;
  const nativeMarket=new Map<string,string>();
  for(const currency of ['USD','EUR','BRL'] as const){
   console.log(`Checking ${currency}.`);
   const rate=currency==='BRL'?1:currency==='EUR'?month.eurRate:month.usdRate;assert.ok(rate);
   const overview=await getOverviewData(month.referenceDate,currency);assert.ok(overview);
   console.log(`Loaded ${currency} overview.`);
   const performance=await getOverviewPerformance(overview,ledger,currency);
   console.log(`Loaded ${currency} history.`);
   const holdings=await getHoldingsAnalytics(month,ledger,currency);
   console.log(`Loaded ${currency} holdings.`);
   const cash=await getCashState(),cashFx=await getCashFx();
   const cashResult=cash?cashGains(cash.legs,performance.at(-1)!.day,currency,cashValuationFx({USD:month.usdRate??null,EUR:month.eurRate??null},cashFx,performance.at(-1)!.day)):null;
   assert.equal(overview.accountingCurrency,currency);
   close(overview.reporting.total[currency]!,overview.totalBrl/rate);
   close(overview.distribution.assets.reduce((n,p)=>n+p.valueUsd,0),overview.reporting.total[currency]!,.05);
   assert.ok(performance.length,'Missing portfolio observations');
   const asOf=performance.at(-1)!.day;
   const metrics=overviewPerformanceMetrics(performance,asOf);
   const returns=timeWeightedReturns(performance);
   const oracle=independentReturns(performance);
   returns.forEach((point,index)=>{if(point.percent!==null&&oracle[index]!==null)close(point.percent,oracle[index]!,1e-8);else assert.equal(point.percent,oracle[index]);});
   const profits=profitHistory(performance,performance,overview.realizedHistory,[],true);
   if(profits.at(-1)?.profit!=null&&overview.gains.totalUsd!==null)close(profits.at(-1)!.profit!,overview.gains.totalUsd,.15);
   if(profits.at(-1)?.realized!=null&&overview.gains.realizedUsd!==null)close(profits.at(-1)!.realized!,overview.gains.realizedUsd);
   const periods=CHART_PERIODS.map(period=>{
    const result=chartPeriodChange(performance,asOf,period.key,1);
    const cutoff=portfolioPeriodStart(Date.parse(asOf),period.key);
    const baseline=period.key==='all'?returnBaselineDay(performance)!:new Date(cutoff-(period.key==='ytd'?86400000:0)).toISOString().slice(0,10);
    const before=performance.filter(p=>p.day<=baseline).at(-1),window=performance.filter(p=>p.day>baseline);
    if(result.usd!==null){close(result.usd,window.at(-1)!.value!-(before?.value??0)-window.reduce((sum,p)=>sum+p.flow!,0),.00001);}
    return {period:period.key,...result};
   });
   const convertedBenchmark=await getOverviewBenchmark(benchmark,returnBaselineDay(performance),asOf,currency);
   const monthly=monthlyProfitability(performance,convertedBenchmark.points,asOf);
   const trailing=trailingReturns(performance,convertedBenchmark.points,asOf);
   for(const key of ['1m','3m','ytd','1y'] as const){
    const table=trailing.find(row=>row.key===key)!;
    const chart=chartPeriodChange(performance,asOf,key,null).percent;
    if(table.portfolio!==null&&chart!==null)close(table.portfolio,chart,1e-8);
    if(table.difference!==null)close(table.difference,table.portfolio!-table.benchmark!,1e-8);
   }
   for(const year of monthlyReturnYears(monthly)){
    const selected=monthly.filter(row=>row.month.startsWith(year.year));
    for(const key of ['portfolio','benchmark'] as const){
     const values=selected.map(row=>row[key]);
     if(values.every(value=>value!==null))close(year.annual[key]!, (values.reduce<number>((n,v)=>n*(1+v!/100),1)-1)*100,1e-8);
     else assert.equal(year.annual[key],null);
     year.months.forEach(row=>assert.equal(row[key],monthly.find(point=>point.month===row.month)?.[key]??null));
    }
    if(year.annual.difference!==null)close(year.annual.difference,year.annual.portfolio!-year.annual.benchmark!,1e-8);
   }
   const risk=riskMetrics(monthly,user.riskFreeRate.toNumber());
   const expectedRisk=independentRisk(monthly,user.riskFreeRate.toNumber());
   for(const key of ['beta','sharpe','sortino','benchmarkSharpe','benchmarkSortino'] as const){
    if(risk[key]!==null&&expectedRisk[key]!==null)close(risk[key]!,expectedRisk[key]!,1e-8);else assert.equal(risk[key],expectedRisk[key]);
   }
   for(const view of ['assets','classes','products','currencies','sectors'] as const){
    close(overview.distribution[view].reduce((sum,row)=>sum+row.valueUsd,0),overview.reporting.total[currency]!,.05);
    close(overview.distribution[view].reduce((sum,row)=>sum+row.share,0),100,.00001);
   }
   for(const point of overview.history){
    const expected=currency==='BRL'?point.totalBrl:currency==='EUR'?point.totalEur:point.totalUsd;
    if(expected!=null)close(point.totalReference!,expected,.00001);else assert.equal(point.totalReference,null);
    if(point.totalReference!==null){
     close(Object.values(point.byClassReference??{}).reduce((sum,v)=>sum+v,0),point.totalReference!,.05);
     close(Object.values(point.byCurrencyReference??{}).reduce((sum,v)=>sum+v,0),point.totalReference!,.05);
    }
   }
   const reconciled=await getPortfolioGains(month.referenceDate,rate,currency,undefined,holdings.positions);
   const rows=[];
   for(const position of holdings.positions){
    const analytics=holdings.data[position.id];
    const market=JSON.stringify({last:analytics.last,change:analytics.change,changePercent:analytics.changePercent,volume:analytics.volume,averageVolume:analytics.averageVolume,marketCap:analytics.marketCap,performance:analytics.performance,beta:analytics.beta,volatility:analytics.volatility});
    if(currency==='USD')nativeMarket.set(position.id,market);else assert.equal(market,nativeMarket.get(position.id),'Native Price/Performance/Risk changed with reporting currency');
    const metrics=analytics.positionMoney!;
    assert.equal(metrics.USD.currency,currency);
    if(!position.liquidated)close(metrics.USD.value!,position.totalBrl/rate);
    for(const metric of [metrics.USD,metrics.native]){
     if(metric.daily!==null&&metric.dailyBase!=null&&metric.dailyBase>0)close(metric.dailyPercent!,metric.daily/metric.dailyBase*100,1e-8);
     for(const value of Object.values(metric))if(typeof value==='number')assert.ok(Number.isFinite(value));
     if(metric.invested!==null&&metric.invested>0&&metric.unrealized!==null){
      close(metric.invested*metric.unrealizedPercent!/100,metric.unrealized);
      close(metric.value!-metric.invested,metric.unrealized);
     }
    }
    if(position.valueCurrency===currency)for(const key of ['value','last','invested','unrealized','unrealizedPercent','totalGain','totalPercent','daily','dailyPercent'] as const){
     assert.equal(metrics.USD[key],metrics.native[key],`Native identity: ${key}`);
    }
    const details=position.liquidated?null:{composition:reconciled.holdingCompositions.get(`${position.accountId}:${position.assetId}`),issue:reconciled.issue};
    if(details?.composition){
     const c=details.composition;close(c.priceUsd+c.fxUsd+c.adjustmentUsd,c.totalUsd,.00001);
     close(c.totalUsd,metrics.USD.unrealized!);
     if(position.valueCurrency===currency)close(c.fxUsd,0);
    }
    rows.push({assetId:position.assetId,accountId:position.accountId,market:JSON.parse(market),metrics,composition:details?.composition,issue:details?.issue});
   }
   const reconciliationIssues:string[]=[];
   for(const key of ['unrealized','totalGain'] as const){const field=key==='unrealized'?'unrealizedUsd':'totalUsd';if(overview.gains[field]!==null&&rows.every(r=>r.metrics.USD[key]!==null)){const sum=rows.reduce((sum,row)=>sum+row.metrics.USD[key]!,0)+(cashResult?.[key==='unrealized'?'unrealized':'total']??0);if(Math.abs(sum-overview.gains[field]!)>rows.length*.0051)reconciliationIssues.push(`${key}: holdings differ from portfolio by ${sum-overview.gains[field]!}`);}}
   console.log(`Validated ${currency}: portfolio, charts, distributions and native holdings.`);
   output.push({currency,reconciliationIssues,metrics,risk,periods,monthly,performance,benchmark:convertedBenchmark,accounts:new Set(rows.map(row=>row.accountId)).size,compositionUnavailable:rows.filter(row=>!row.composition).length,overview:{total:overview.reporting.total[currency],gains:overview.gains},observations:performance.length,unavailable:rows.filter(r=>r.metrics.USD.unrealized===null).length,rows});
  }
  const brl=output.find(row=>row.currency==='BRL')!;
  for(const result of output.filter(row=>row.currency!=='BRL')){
   const reference=new Map(result.performance.map(point=>[point.day,point]));
   for(const point of brl.performance){const other=reference.get(point.day),rate=datedRate(result.currency,point.day);if(rate!==null&&point.value!==null&&other?.value!==null&&other?.value!==undefined)close(other.value,point.value/rate,.02);}
  }
  return output;
 });
 if(process.env.AUDIT_OUTPUT)fs.writeFileSync(process.env.AUDIT_OUTPUT,JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify(report.map(r=>({currency:r.currency,holdings:r.rows.length,observations:r.observations,accounts:r.accounts,portfolioTwrAvailable:r.metrics.totalPercent!==null,riskMonths:r.risk.months,benchmarkAvailable:r.benchmark.available,compositionUnavailable:r.compositionUnavailable,unavailable:r.unavailable,validated:r.reconciliationIssues.length===0}))));
 await db.$disconnect();
 assert.ok(report.every(r=>r.reconciliationIssues.length===0),JSON.stringify(report.flatMap(r=>r.reconciliationIssues.map(issue=>`${r.currency}: ${issue}`))));
}
main().catch(error=>{console.error(error.stack ?? error.message);process.exitCode=1});
