/** Saves fictional lots only in a disposable schema; never runs against public. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {getPrismaClient,databaseSchema} from '@/lib/prisma';
import {runAsUser} from '@/lib/user-db';
import {addPosition} from '@/modules/portfolio/application/month-editing';
import {applyMaturityExits} from '@/modules/portfolio/application/maturity-exits';
import {refreshBondsForUser} from '@/modules/portfolio/application/international-bonds';
import {readTransactions} from '@/modules/portfolio/application/get-position-history';
import {getPortfolioGains} from '@/modules/portfolio/application/get-portfolio-gains';
import {getPortfolioLedger} from '@/modules/portfolio/application/get-portfolio-ledger';
import {getPortfolioMonths} from '@/modules/portfolio/application/get-portfolio-months';
import {getOverviewData} from '@/modules/portfolio/application/get-overview-data';
import {getOverviewPerformance} from '@/modules/portfolio/application/get-overview-performance';
import {getHoldingsAnalytics} from '@/modules/portfolio/application/get-holdings-analytics';
import {timeWeightedReturns} from '@/modules/portfolio/domain/time-weighted-return';
import {getMonthPositions} from '@/modules/portfolio/application/get-month-positions';
import {currentReferenceMonth,addMonths,toDateKey} from '@/modules/quotes/domain/calendar';
import {internationalBondSchema,readInternationalBond} from '@/modules/portfolio/domain/international-bond';
import {treasuryMarketValue} from '@/modules/portfolio/domain/us-treasury-market';
async function main(){
 assert.match(databaseSchema(process.env.DATABASE_URL??'')??'',/^english099_[a-f0-9]+$/);
 const db=getPrismaClient()!,id=randomUUID(),original=globalThis.fetch;
 const today=new Date().toISOString().slice(0,10),current=currentReferenceMonth();
 const firstPurchase=addMonths(current,-9);
 while([0,6].includes(firstPurchase.getUTCDay()))firstPurchase.setUTCDate(firstPurchase.getUTCDate()+1);
 const purchase=toDateKey(firstPurchase),year=current.getUTCFullYear(),maturity=`${year+3}-11-15`,dated=`${year-2}-11-15`,first=`${year-1}-05-15`;
 const sessions=new Map<string,string>();let sequence=0;
 function prices(date:string){return `<h2>Prices For: ${new Intl.DateTimeFormat('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(date))}</h2><table><tr>${['CUSIP','SECURITY TYPE','RATE','MATURITY DATE','CALL DATE','BUY','SELL','END OF DAY'].map(x=>`<th>${x}</th>`).join('')}</tr><tr><td>91282CJP7</td><td>MARKET BASED NOTE</td><td>4.000%</td><td>11/15/${year+3}</td><td></td><td>100</td><td>99.500000</td><td>100</td></tr></table>`;}
 globalThis.fetch=async(input,init)=>{
  const url=String(input);
  if(url.includes('auctions_query'))return Response.json({data:[{cusip:'91282CJP7',security_type:'Note',issue_date:dated,dated_date:dated,maturity_date:maturity,int_rate:'4.000000',int_payment_frequency:'Semi-Annual',first_int_period:'Normal',first_int_payment_date:first,inflation_index_security:'No',floating_rate:'No',callable:'No'}]});
  if(url.includes('todaySecurityPriceDetail'))return new Response(prices(today));
  if(url.includes('selectSecurityPriceDate')){
   if(init?.method==='POST'){
    const cookie=new Headers(init.headers).get('cookie')!;sessions.set(cookie,new URLSearchParams(String(init.body)).get('priceDate')!);
    return new Response(null,{status:302,headers:{location:'/GA-FI/FedInvest/securityPriceDetail'}});
   }
   const cookie=`PUBLIC_SESSION=s${sequence++}`;return new Response(`<input name="priceDate" value="${today}"/><input name="_csrf" value="anonymous-token"/>`,{headers:{'set-cookie':cookie+'; Path=/; Secure'}});
  }
  if(url.includes('securityPriceDetail'))return new Response(prices(sessions.get(new Headers(init?.headers).get('cookie')!)!));
  throw new Error('Unmocked public provider');
 };
 try{
  await db.user.create({data:{id,name:'Treasury Integration',email:`${id}@portfolio.invalid`}});
  const institution=await db.institution.create({data:{userId:id,name:'Test Broker',normalizedName:'test broker'}});
  const account=await db.account.create({data:{userId:id,institutionId:institution.id,name:'Test'}});
  const month=await db.portfolioMonth.create({data:{userId:id,referenceDate:current,status:'DRAFT'}});
  const dates:string[]=[];for(let date=Date.parse(purchase);date<=Date.parse(today);date+=86400000)dates.push(new Date(date).toISOString().slice(0,10));
  for(let offset=0;offset<dates.length;offset+=50)await db.dailyQuote.createMany({data:dates.slice(offset,offset+50).flatMap(day=>[{symbol:'USD',quoteDate:new Date(day),instrumentType:'FIAT',baseCurrency:'USD',valueBrl:day===purchase?4:5,provider:'test',fetchedAt:new Date()},{symbol:'EUR',quoteDate:new Date(day),instrumentType:'FIAT',baseCurrency:'EUR',valueBrl:6,provider:'test',fetchedAt:new Date()}]),skipDuplicates:true});
  const monthDates=[...new Set(dates.map(day=>day.slice(0,7)))];
  await db.marketQuote.createMany({data:monthDates.flatMap(month=>[{symbol:'USD',referenceDate:new Date(month+'-01'),instrumentType:'FIAT',baseCurrency:'USD',valueBrl:5,quoteDate:new Date(month===today.slice(0,7)?today:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10))},{symbol:'EUR',referenceDate:new Date(month+'-01'),instrumentType:'FIAT',baseCurrency:'EUR',valueBrl:6,quoteDate:new Date(month===today.slice(0,7)?today:new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10))}]),skipDuplicates:true});
  await runAsUser(id,async()=>{
   const bond=internationalBondSchema.parse({type:'international-bond',identifier:'91282CJP7',issuer:'U.S. Treasury',issuerCountry:'United States',family:'Sovereign',currency:'USD',structure:'Fixed',faceAmount:'10000',faceValuePerBond:'1000',settlementDate:purchase,maturityDate:maturity,totalPaid:'9950',accruedInterestPaid:'50',fixedCoupon:{annualRate:'4',frequency:2,anchorDate:maturity,dayCount:'Manual'},valuationMode:'Cost',quotes:[]});
   await addPosition({monthId:month.id,addition:{accountId:account.id,value:bond.faceAmount,allocations:[],strategy:null,newAsset:{kind:'international-bond',name:'Treasury',ticker:null,maturityDate:maturity,manualPriceBrl:null,quoteCheckToken:null,bondContract:bond,treasuryMarketRequested:true}}});
   const asset=await db.asset.findFirstOrThrow({where:{userId:id}}),saved=readInternationalBond(asset.fixedIncomeContract)!;
   assert.ok(saved.treasuryMarket);assert.equal(saved.valuationMode,'Market');
   const native=treasuryMarketValue(saved,today,'10000').total.toNumber();
   const currentPosition=await db.position.findFirstOrThrow({where:{assetId:asset.id,portfolioMonthId:month.id}});
   assert.equal(currentPosition.totalBrl.toNumber(),Math.round(native*500)/100);
   assert.equal(currentPosition.quantity.toString(),'10000');
   assert.equal(await db.positionTransaction.count({where:{userId:id}}),1,'No cash receipt or reinvestment is persisted');
   const rows=await readTransactions(asset.id),coupons=rows.filter(r=>r.kind==='INCOME');
   assert.ok(coupons.length>0);assert.ok(coupons.every(r=>r.quantity===0&&r.automatic&&r.locked));
   const paid=coupons.length*200;
   const positions=await getMonthPositions(current);assert.ok(positions);
   const holding=positions.positions.find(p=>p.assetId===asset.id)!;
   assert.equal(holding.bondAtCost,false);assert.equal(holding.securityQuantity,'10');
   assert.ok(Math.abs(holding.unitPriceNative!-native/10)<0.001);
   const ledger=await getPortfolioLedger(await getPortfolioMonths());
   assert.ok(ledger);
   for(const [currency,rate] of [['USD',5],['EUR',6],['BRL',1]] as const){
    const gains=await getPortfolioGains(current,rate,currency,undefined,positions.positions);
    // Native USD acquisition uses its purchase fixing; EUR/BRL preserve the actual historical FX effect.
    const expected=currency==='USD'?native+paid-9950:(native*5+paid*5-9950*4)/rate;
    assert.ok(gains.totalUsd!==null,`${currency} total gain is available`);
    assert.ok(Math.abs(gains.totalUsd!-expected)<0.02,`${currency}: ${gains.totalUsd} != ${expected}`);
    const analytics=await getHoldingsAnalytics(positions,ledger,currency);
    const money=analytics.data[holding.id].positionMoney!;
    assert.ok(Math.abs(money.USD.value!-native*5/rate)<0.02,`${currency} position value`);
    assert.ok(Math.abs(money.USD.last!*10-money.USD.value!)<0.02,`${currency} per-bond price`);
    const overview=await getOverviewData(current,currency);
    const observations=await getOverviewPerformance(overview,ledger,currency);
    assert.ok(observations.length>1,`${currency} TWR history`);
    assert.ok(observations.every(point=>point.value!==null),`${currency} required valuation boundaries are covered`);
    assert.notEqual(timeWeightedReturns(observations).at(-1)?.percent,null,`${currency} TWR is calculated`);
    assert.ok(observations.length<dates.length,'Missing historical weekdays are not invented as flat-price observations');
   }
   const before=JSON.stringify((await db.asset.findUniqueOrThrow({where:{id:asset.id}})).fixedIncomeContract);
   await refreshBondsForUser();await refreshBondsForUser();
   assert.equal(JSON.stringify((await db.asset.findUniqueOrThrow({where:{id:asset.id}})).fixedIncomeContract),before,'Refresh is idempotent');
   assert.equal(await db.positionTransaction.count({where:{userId:id}}),1);
   const maturityMonth=await db.portfolioMonth.create({data:{userId:id,referenceDate:new Date(maturity.slice(0,7)+'-01'),status:'DRAFT'}});
   const last=await db.position.create({data:{userId:id,portfolioMonthId:maturityMonth.id,accountId:account.id,assetId:asset.id,quantity:10000,openingQuantity:10000,totalBrl:49750,unitPriceBrl:'4.975',exchangeRateBrl:5}});
   await db.dailyQuote.create({data:{symbol:'USD',quoteDate:new Date(maturity),instrumentType:'FIAT',baseCurrency:'USD',valueBrl:5,provider:'test',fetchedAt:new Date()}});
   await applyMaturityExits(new Date(maturity));
   const exit=await db.positionTransaction.findFirstOrThrow({where:{positionId:last.id,kind:'WITHDRAWAL'}});
   assert.equal(exit.amountBrl.toString(),'50000','Maturity repays nominal principal, not the last market price');
   assert.equal((await db.position.findUniqueOrThrow({where:{id:last.id}})).quantity.toString(),'0');
   assert.equal((await db.position.findUniqueOrThrow({where:{id:currentPosition.id}})).quantity.toString(),'10000','Earlier holdings remain historical');
   assert.equal(await db.asset.count({where:{userId:id}}),1,'No synthetic cash asset is created');
   console.log('Isolated Treasury save, historical carry, coupons, USD/EUR/BRL gains, idempotent refresh and maturity repayment passed. No cash position was created.');
  });
 }finally{
  globalThis.fetch=original;
  await db.position.deleteMany({where:{userId:id}});await db.asset.deleteMany({where:{userId:id}});await db.account.deleteMany({where:{userId:id}});await db.institution.deleteMany({where:{userId:id}});await db.user.deleteMany({where:{id}});await db.$disconnect();
 }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
