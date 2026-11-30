/** Disposable schema fixture and migration validation; never runs against public. */
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {getAuth,withSignUpOverride} from '../src/modules/auth/auth';
import {currentReferenceMonth} from '../src/modules/quotes/domain/calendar';

async function main(){
 assert.match(new URL(process.env.DATABASE_URL!).searchParams.get('schema')??'',/^currency_[a-f0-9]+$/);
 const db=getPrismaClient()!;
 await db.positionTransaction.deleteMany();
 await db.positionAllocation.deleteMany();
 await db.position.deleteMany();
 await db.account.deleteMany();
 await db.institution.deleteMany();
 await db.portfolioMonth.deleteMany();
 await db.asset.deleteMany();
 await db.user.deleteMany({where:{email:{in:['currency-owner@portfolio.invalid','currency-other@portfolio.invalid']}}});
 await db.marketQuote.deleteMany();
 await db.dailyQuote.deleteMany();
 const users=[];
 for(const name of ['owner','other']){
  const created=await withSignUpOverride(()=>getAuth().api.signUpEmail({body:{name:`Currency ${name}`,email:`currency-${name}@portfolio.invalid`,password:'Currency!Test2026Demo'}}));
  users.push(created.user);
  assert.equal((await db.user.findUniqueOrThrow({where:{id:created.user.id}})).reportingCurrency,'USD');
 }
 await db.user.update({where:{id:users[0].id},data:{reportingCurrency:'EUR'}});
 assert.equal((await db.user.findUniqueOrThrow({where:{id:users[1].id}})).reportingCurrency,'USD');
 await assert.rejects(db.user.update({where:{id:users[0].id},data:{reportingCurrency:'GBP'}}));
 await db.user.update({where:{id:users[0].id},data:{reportingCurrency:'USD'}});
 const userId=users[0].id,date=currentReferenceMonth();
 const institution=await db.institution.create({data:{userId,name:'Fixture Broker',normalizedName:'fixture broker'}});
 const account=await db.account.create({data:{userId,institutionId:institution.id,name:'Fixture Account'}});
 const month=await db.portfolioMonth.create({data:{userId,referenceDate:date,status:'REVIEWED'}});
 const asset=await db.asset.create({data:{userId,name:'Currency Fixture ETF',normalizedKey:'currency-fixture',ticker:'FIXTURE',quoteSymbol:'FIXTURE',assetType:'eu-market',baseCurrency:'EUR'}});
 const position=await db.position.create({data:{userId,portfolioMonthId:month.id,accountId:account.id,assetId:asset.id,quantity:2,openingQuantity:0,totalBrl:1331,unitPriceBrl:665.5}});
 await db.positionAllocation.create({data:{userId,positionId:position.id,assetClass:'Renda Variável',subclass:'ETF Europa',duration:'-',weight:1}});
 const trade=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),2));
 await db.positionTransaction.create({data:{userId,positionId:position.id,kind:'CONTRIBUTION',occurredOn:trade,quantity:2,unitPriceBrl:600,amountBrl:1200,note:'Purchase: 2 × EUR 100; commission EUR 0; FX 6 BRL/EUR.'}});
 const now=new Date(),prior=new Date(+now-86400000);
 for(const [symbol,baseCurrency,valueBrl,instrumentType] of [['USD','USD',5.5,'FIAT'],['EUR','EUR',6.05,'FIAT'],['FIXTURE','EUR',665.5,'EU_ETF']] as const){
  await db.marketQuote.create({data:{referenceDate:date,symbol,baseCurrency,valueBrl,instrumentType,quoteDate:now}});
  for(const day of [trade,prior,now])await db.dailyQuote.create({data:{symbol,baseCurrency,valueBrl:day===trade?(symbol==='USD'?5:symbol==='EUR'?6:600):valueBrl,instrumentType,quoteDate:day,provider:'fixture',fetchedAt:now}});
 }
 console.log('Currency migration: USD default, independent user preferences, unsupported currency rejected; isolated browser fixture ready.');
 await db.$disconnect();
}
main().catch(error=>{console.error(error);process.exitCode=1});
