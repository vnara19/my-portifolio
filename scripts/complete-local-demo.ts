/** Rebuild only the untouched v1 fictional fixtures; never a real portfolio. */
import {readFileSync} from "node:fs";
import {randomUUID} from "node:crypto";
import {config,parse} from "dotenv";
import assert from "node:assert/strict";
import {Prisma} from "../src/generated/prisma/client";
import {getPrismaClient} from "../src/lib/prisma";
import {fixtures} from "./seed-local-demo";
import {purchaseCost,purchaseNote} from "../src/modules/portfolio/domain/purchase-cost";
import {isBusinessDay} from "../src/modules/portfolio/domain/business-days";
import {calculateIncomeMonth} from "../src/modules/portfolio/domain/cdi-valuation";
import {fixedIncomeName,readFixedIncomeContract} from "../src/modules/portfolio/domain/brazilian-fixed-income";
import {readInternationalBond} from "../src/modules/portfolio/domain/international-bond";
import {dividendNote} from "../src/modules/portfolio/domain/dividends";
import {readCashLedger} from "../src/modules/portfolio/application/cash";
import {replayCash} from "../src/modules/portfolio/domain/cash-ledger";
const D=Prisma.Decimal, now=new Date(),today=now.toISOString().slice(0,10);
const first=new Date(Date.UTC(now.getUTCFullYear()-2,0,1));
const key=(d:Date)=>d.toISOString().slice(0,10);
const offset=(on:string)=>Math.round((Date.parse(on)-+first)/86400000);
type Currency='USD'|'EUR'|'BRL';
function fx(on:string,currency:Currency){const n=offset(on);return new D(currency==='BRL'?1:currency==='USD'?5*(1+0.07*Math.sin(n/125)+0.00009*n):6*(1+0.05*Math.sin(n/155+0.3)+0.00006*n)).toDecimalPlaces(8).toNumber();}
function price(on:string,index:number){const n=offset(on),f=fixtures[index];const vol=f.kind==='crypto'?.18:f.kind==='treasury'?.07:.10;return new D(f.price).mul(1+vol*Math.sin(n/(21+index)+index)+.03*Math.sin(n/4.7+index)+(.00013+index*.000002)*n).toDecimalPlaces(8);}
async function main(){
 config({quiet:true});const local=parse(readFileSync('.env.docker'));const {validateDockerEnvironment}=await import('./docker-local.mjs');validateDockerEnvironment(local);Object.assign(process.env,local);
 const db=getPrismaClient()!;
 try{
 const user=await db.user.findUniqueOrThrow({where:{email:'demo@portfolio.test'}});
 assert.equal(await db.user.count(),1,'Dedicated demo database required.');
 const institution=await db.institution.findFirstOrThrow({where:{userId:user.id,normalizedName:{in:['local-demo-v1','local-demo-v2']}}});
 if(institution.normalizedName==='local-demo-v2'){console.info('Complete demo already exists; no data changed.');return;}
 const assets=await db.asset.findMany({where:{userId:user.id},orderBy:{createdAt:'asc'}});
 const transactions=await db.positionTransaction.findMany({where:{userId:user.id},include:{position:{select:{assetId:true}}}});
 assert.equal(assets.length,27);assert.equal(transactions.length,27,'Refusing to overwrite extra/manual demo transactions.');
 assert.ok(transactions.every(t=>t.kind==='CONTRIBUTION'));
 assert.equal(await db.cashMovement.count({where:{userId:user.id}}),3,'Refusing to overwrite added demo cash movements.');
 const account=await db.account.findFirstOrThrow({where:{userId:user.id,institutionId:institution.id}});
 const assetMap=new Map(assets.map(a=>[a.normalizedKey,a]));
 for(const f of fixtures){const a=assetMap.get(`local-demo:${f.symbol??f.name}`);assert.ok(a);const original=transactions.find(t=>t.position.assetId===a.id);assert.ok(original,'Missing fixture purchase.');assert.ok(original.quantity.eq(f.quantity),'Unexpected edited fixture quantity.');const bond=f.kind==='international-bond',originalFx=f.currency==='USD'?5:f.currency==='EUR'?6:1,expected=purchaseCost(bond?'1':f.quantity,f.price,bond?'0':'1',originalFx,'BUY',undefined,true);assert.ok(original.amountBrl.eq(expected.amountBrl),'Unexpected edited fixture payment.');assert.ok(bond?original.unitPriceBrl===null:original.unitPriceBrl?.eq(expected.unitPriceBrl),'Unexpected edited fixture price.');}
 await db.$transaction(async tx=>{
  // Source was backed up first; guard counts above reject portfolios used for tests.
  await tx.portfolioMonth.deleteMany({where:{userId:user.id}});
  await tx.cashMovement.deleteMany({where:{userId:user.id}});
  await tx.dailyQuote.deleteMany({where:{symbol:{in:['USD','EUR','^GSPC',...fixtures.flatMap(f=>f.symbol?[f.symbol]:[])]}}});
  await tx.marketQuote.deleteMany({});await tx.rateObservation.deleteMany({});await tx.rateCoverage.deleteMany({});
  const days=Array.from({length:offset(today)+1},(_,i)=>key(new Date(+first+i*86400000)));
  const rates=days.filter(isBusinessDay).map(date=>({date,dailyPercent:'0.04'}));
  const ipca=days.map(date=>({date,dailyPercent:'0.30'}));
  await tx.rateObservation.createMany({data:[...rates.map(row=>({indexer:'CDI',date:new Date(row.date),dailyPercent:row.dailyPercent,source:'local-demo',fetchedAt:now})),...days.filter(date=>date.endsWith('-01')).map(date=>({indexer:'IPCA',date:new Date(date),dailyPercent:'0.30',source:'local-demo',fetchedAt:now}))]});
  await tx.rateCoverage.create({data:{indexer:'CDI',fromDate:first,throughDate:new Date(today),lastPublishedDate:new Date(today),fetchedAt:now}});
  const quoteRows=days.flatMap(date=>[
   ...(['USD','EUR'] as const).map(currency=>({symbol:currency,quoteDate:new Date(date),instrumentType:'FIAT',baseCurrency:currency,valueBrl:fx(date,currency),provider:'local-demo',fetchedAt:now})),
   {symbol:'^GSPC',quoteDate:new Date(date),instrumentType:'INDEX',baseCurrency:'USD',valueBrl:5000*(1+.0002*offset(date)+.06*Math.sin(offset(date)/55))*fx(date,'USD'),provider:'local-demo',fetchedAt:now},
   ...fixtures.flatMap((f,i)=>f.symbol?[{symbol:f.symbol,quoteDate:new Date(date),instrumentType:f.instrument,baseCurrency:f.currency,valueBrl:price(date,i).mul(fx(date,f.currency)).toNumber(),provider:'local-demo',fetchedAt:now}]:[]),
  ]);
  for(let i=0;i<quoteRows.length;i+=1000)await tx.dailyQuote.createMany({data:quoteRows.slice(i,i+1000)});
  const future=new Date(Date.now()+365*86400000);
  await tx.quoteSymbol.updateMany({data:{status:'ACTIVE',failureCount:0,lastErrorCode:null,lastErrorMessage:null,nextAttemptAt:future,lastSuccessAt:now,lastAttemptAt:now,historyAttemptedAt:now,historySyncedUntil:new Date(today),historyError:null}});
  const qty=new Map(assets.map(a=>[a.id,new D(0)]));
  const fixedMoves=new Map<string,{date:string;kind:'CONTRIBUTION';amount:string}[]>();
  const events=new Map<string,{date:string;coupon:string;redeemedFace:string}[]>();
  const accrued=new Map<string,Prisma.Decimal>();
  let monthIndex=0;
  for(let month=new Date(first);month<=now;month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,1)),monthIndex++){
   const reference=key(month),end=key(new Date(Math.min(+now,Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0))));
   const tradeDay=reference.slice(0,8)+'03';
   const m=await tx.portfolioMonth.create({data:{userId:user.id,referenceDate:month}});
   const positions=new Map<string,string>();
   for(const a of assets){const p=await tx.position.create({data:{userId:user.id,portfolioMonthId:m.id,accountId:account.id,assetId:a.id,quantity:qty.get(a.id)!,openingQuantity:qty.get(a.id)!,totalBrl:0}});positions.set(a.id,p.id);}
   const movement=async(kind:string,on:string,currency:Currency,amount:string,note:string,extra:object={})=>tx.cashMovement.create({data:{userId:user.id,kind,occurredOn:new Date(on),currency,amount,fxBrl:fx(on,currency),usdRateBrl:fx(on,'USD'),eurRateBrl:fx(on,'EUR'),note,...extra}});
   const buyIndexes=monthIndex===0?fixtures.map((_,i)=>i):[monthIndex%3===0?4:0,monthIndex%2===0?11:5,monthIndex%3===0?8:1];
   const costs=new Map<Currency,Prisma.Decimal>();
   for(const i of buyIndexes){const f=fixtures[i],units=monthIndex===0?f.quantity:(f.kind==='crypto'?'0.001':'0.5'),p=monthIndex===0?new D(f.price):price(tradeDay,i),bond=f.kind==='international-bond';const cost=purchaseCost(bond?'1':units,p.toFixed(),bond?'0':'1',fx(tradeDay,f.currency),'BUY',undefined,true);costs.set(f.currency,(costs.get(f.currency)??new D(0)).plus(cost.nativeCost));}
   for(const [currency,cost]of costs)await movement('DEPOSIT',reference,currency,cost.mul(monthIndex===0?'1.08':'1.02').toDecimalPlaces(2).toFixed(),'Fictitious demo contribution');
   for(const i of buyIndexes){
    const f=fixtures[i],a=assetMap.get(`local-demo:${f.symbol??f.name}`)!,bond=f.kind==='international-bond',units=monthIndex===0?f.quantity:f.kind==='crypto'?'0.001':'0.5';
    const p=monthIndex===0?new D(f.price):price(tradeDay,i),cost=purchaseCost(bond?'1':units,p.toFixed(),bond?'0':'1',fx(tradeDay,f.currency),'BUY',undefined,true);
    await tx.positionTransaction.create({data:{userId:user.id,positionId:positions.get(a.id)!,kind:'CONTRIBUTION',occurredOn:new Date(tradeDay),quantity:f.kind==='fixed-income'?cost.amountBrl:units,unitPriceBrl:bond?null:f.kind==='fixed-income'?1:cost.unitPriceBrl,amountBrl:cost.amountBrl,note:f.kind==='fixed-income'?`Fixed-income purchase: BRL ${cost.amountBrl.toFixed()}; quantity ${units}.`:bond?`Bond acquisition: ${f.currency} 980 total paid including accrued interest and fees; FX ${fx(tradeDay,f.currency).toFixed(8)} BRL/${f.currency}.`:purchaseNote({price:p.toFixed(),commission:'1',currency:f.currency,occurredOn:tradeDay},units,fx(tradeDay,f.currency).toFixed(8),true)}});
    qty.set(a.id,qty.get(a.id)!.plus(units));
    if(f.kind==='fixed-income')fixedMoves.set(a.id,[...(fixedMoves.get(a.id)??[]),{date:tradeDay,kind:'CONTRIBUTION',amount:cost.amountBrl.toFixed()}]);
   }
   if(monthIndex>3 && monthIndex%4===0){const f=fixtures[0],a=assetMap.get(`local-demo:${f.symbol}`)!,on=reference.slice(0,8)+'11',p=price(on,0),cost=purchaseCost('0.5',p.toFixed(),'1',fx(on,'USD'),'SELL',undefined,true);await tx.positionTransaction.create({data:{userId:user.id,positionId:positions.get(a.id)!,kind:'WITHDRAWAL',occurredOn:new Date(on),quantity:'0.5',unitPriceBrl:cost.unitPriceBrl,amountBrl:cost.amountBrl,note:purchaseNote({price:p.toFixed(),commission:'1',currency:'USD',occurredOn:on,side:'SELL'},'0.5',fx(on,'USD').toFixed(8),true)}});qty.set(a.id,qty.get(a.id)!.minus('.5'));await movement('WITHDRAWAL',on,'USD','10','Fictitious demo withdrawal');}
   for(const i of [0,4,8]){const f=fixtures[i],a=assetMap.get(`local-demo:${f.symbol}`)!,on=reference.slice(0,8)+'15';if(on>end)continue;const amount=i===8?'25':i===4?'5':'8';const source=await tx.positionTransaction.create({data:{userId:user.id,positionId:positions.get(a.id)!,kind:'INCOME',occurredOn:new Date(on),quantity:0,amountBrl:new D(amount).mul(fx(on,f.currency)).toDecimalPlaces(2),note:dividendNote(f.currency,amount,on,fx(on,f.currency).toFixed(8),'Fictitious demo receipt')}});await movement('DIVIDEND',on,f.currency,amount,'Fictitious demo receipt',{sourceTransactionId:source.id,assetId:a.id,accountId:account.id,scheduledOn:new Date(on),sourceKey:`dividend:${randomUUID()}`});}
   if(monthIndex%6===5){for(const [i,f] of fixtures.entries()){if(f.kind!=='international-bond')continue;const a=assetMap.get(`local-demo:${f.symbol??f.name}`)!,on=reference.slice(0,8)+'18';if(on>end)continue;const source=await tx.positionTransaction.create({data:{userId:user.id,positionId:positions.get(a.id)!,kind:'INCOME',occurredOn:new Date(on),quantity:0,amountBrl:new D(20).mul(fx(on,f.currency)).toDecimalPlaces(2),note:`Bond coupon: ${f.currency} 20; Confirmed receipt for ${on}; FX ${fx(on,f.currency).toFixed(8)} BRL/${f.currency}.`}});await movement('COUPON',on,f.currency,'20','Fictitious demo coupon',{sourceTransactionId:source.id,assetId:a.id,accountId:account.id,scheduledOn:new Date(on),sourceKey:`COUPON:${a.id}:${account.id}:${on}`});events.set(a.id,[...(events.get(a.id)??[]),{date:on,coupon:'20',redeemedFace:'0'}]);void i;}}
   const taxDay=reference.slice(0,8)+'20';if(taxDay<=end)await movement('TAX_FEE',taxDay,'USD','1','Fictitious demo fee');
   if(monthIndex%3===2){const on=reference.slice(0,8)+'21';if(on<=end)await movement('EXCHANGE',on,'USD','10','Fictitious demo conversion',{toCurrency:'EUR',toAmount:new D(10).mul(fx(on,'USD')).div(fx(on,'EUR')).toDecimalPlaces(2),toFxBrl:fx(on,'EUR'),feeCurrency:'USD',fee:'.10'});}
   for(const [i,f]of fixtures.entries()){
    const a=assetMap.get(`local-demo:${f.symbol??f.name}`)!,units=qty.get(a.id)!;let total:Prisma.Decimal;let income='0';
    const fixed=readFixedIncomeContract(a.fixedIncomeContract);
    if(fixed){const result=calculateIncomeMonth({openingBalance:'0',startDate:key(first).slice(0,8)+'03',asOf:key(new Date(Date.parse(end)+86400000)),annualBasis:fixed.basis,parts:[{indexer:fixed.indexer,weight:'1',ratePercent:fixed.rate}],rates,ipcaRates:ipca,verifiedCoverage:[{from:key(first),through:today}],movements:fixedMoves.get(a.id)!});if(result.state!=='calculated')throw Error(`${f.name}: ${result.message}`);total=new D(result.balance);income=total.minus(accrued.get(a.id)??new D(f.price).plus(1)).toFixed(2);accrued.set(a.id,total);}
    else total=f.kind==='international-bond'?new D(980).mul(fx(end,f.currency)):price(end,i).mul(units).mul(fx(end,f.currency));
    if(fixed){await tx.position.update({where:{id:positions.get(a.id)!},data:{openingQuantity:monthIndex===0?0:total.minus(income)}});}
    await tx.position.update({where:{id:positions.get(a.id)!},data:{quantity:fixed?total.toDecimalPlaces(2):units,totalBrl:total.toDecimalPlaces(2),unitPriceBrl:fixed?1:f.kind==='international-bond'?null:price(end,i).mul(fx(end,f.currency)).toDecimalPlaces(8),exchangeRateBrl:fx(end,f.currency),calculationStartDate:fixed?new Date(key(first).slice(0,8)+'03'):null,calculatedIncomeBrl:income,incomeCalculatedThrough:fixed?new Date(end):null,incomeCalculationError:null}});
    const oldAllocation=await tx.positionAllocation.findFirst({where:{userId:user.id,position:{assetId:a.id}}});
    const alloc=f.allocation??{assetClass:f.kind==='crypto'?'Cripto':f.instrument==='EU_ETC'?'Reserva':'Renda Variável',subclass:f.subclass??(f.instrument==='EU_ETC'?'Commoditie':f.kind==='us-market'?'Ações EUA':f.kind==='br-market'?(f.instrument==='FII'?'Imobiliário BR':'Ações BR'):'Ações - Ex: USA'),duration:'-'};
    await tx.positionAllocation.create({data:{userId:user.id,positionId:positions.get(a.id)!,...alloc,weight:1,ratePercent:fixed?fixed.rate:oldAllocation?.ratePercent??undefined}});
   }
   const points=quoteRows.filter(q=>key(q.quoteDate)===end);
   await tx.marketQuote.createMany({data:points.map(q=>({referenceDate:month,symbol:q.symbol,instrumentType:q.instrumentType,baseCurrency:q.baseCurrency,valueBrl:q.valueBrl,quoteDate:q.quoteDate}))});
  }
  for(const f of fixtures){const a=assetMap.get(`local-demo:${f.symbol??f.name}`)!;const bond=readInternationalBond(a.fixedIncomeContract);const fixed=readFixedIncomeContract(a.fixedIncomeContract);await tx.asset.update({where:{id:a.id},data:{appliedOn:new Date(key(first).slice(0,8)+'03'),...(fixed?{name:fixedIncomeName(fixed,key(a.maturityDate!),key(first).slice(0,8)+'03')}:{}),...(bond?{fixedIncomeContract:{...bond,settlementDate:key(first).slice(0,8)+'03',costEvents:events.get(a.id)??[]}}:{})}});}
  replayCash((await readCashLedger(tx)).legs,today);
  await tx.institution.update({where:{id:institution.id},data:{normalizedName:'local-demo-v2'}});
 },{timeout:180000});
 console.info('Complete fictional demo saved: three years of reconciled prices, cash, purchases, sales, dividends and coupons.');
 }finally{await db.$disconnect();}
}main().catch(e=>{console.error(e.message);process.exitCode=1;});
