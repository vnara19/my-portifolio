/** Opt-in isolated integration test; never writes public or real portfolio data. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser} from '../src/lib/user-db';
import {addPosition} from '../src/modules/portfolio/application/month-editing';
import {currentReferenceMonth} from '../src/modules/quotes/domain/calendar';
async function main(){
 assert.match(new URL(process.env.DATABASE_URL!).searchParams.get('schema')??'',/^cash_[a-f0-9]+$/);
 const db=getPrismaClient()!;
 const user=await db.user.create({data:{name:'Cash fixture',email:'cash-fixture@portfolio.invalid',emailVerified:true}});
 const other=await db.user.create({data:{name:'Other fixture',email:'cash-other@portfolio.invalid',emailVerified:true}});
 const date=currentReferenceMonth(),day=new Date().toISOString().slice(0,10);
 const month=await db.portfolioMonth.create({data:{userId:user.id,referenceDate:date,status:'REVIEWED'}});
 for(const [symbol,rate] of [['USD',5],['EUR',6]] as const){
  await db.dailyQuote.create({data:{symbol,baseCurrency:symbol,instrumentType:'FIAT',quoteDate:new Date(day),valueBrl:rate,provider:'fixture',fetchedAt:new Date()}});
  await db.marketQuote.create({data:{symbol,baseCurrency:symbol,instrumentType:'FIAT',referenceDate:date,quoteDate:new Date(day),valueBrl:rate}});
 }
 await runAsUser(user.id,async()=>{
  for(const [kind,currency,rate] of [['brl-cash','BRL',1],['usd-balance','USD',5],['eur-balance','EUR',6]] as const){
   await addPosition({monthId:month.id,addition:{newAsset:{ticker:null,maturityDate:null,quoteCheckToken:null,manualPriceBrl:null,name:`Cash ${currency}`,kind,appliedOn:day,cashAccount:true,autoIncome:false},strategy:null,value:'1000',initialKind:'CONTRIBUTION',allocations:[]}});
   const p=await db.position.findFirstOrThrow({where:{userId:user.id,asset:{assetType:kind}},include:{asset:true,allocations:true,transactions:true}});
   assert.equal(p.asset.autoIncome,false);assert.equal(p.asset.baseCurrency,currency);
   assert.equal(p.quantity.toNumber(),1000);assert.equal(p.totalBrl.toNumber(),1000*rate);
   assert.equal(p.allocations[0].assetClass,'Caixa');assert.equal(p.allocations[0].subclass,'Cash');
   assert.equal(p.transactions.length,1);assert.equal(p.transactions[0].amountBrl.toNumber(),1000*rate);
   assert.equal(p.transactions[0].occurredOn.toISOString().slice(0,10),day);
  }
  await assert.rejects(addPosition({monthId:month.id,addition:{newAsset:{ticker:null,maturityDate:null,quoteCheckToken:null,manualPriceBrl:null,name:'Bad',kind:'brl-cash',appliedOn:day,autoIncome:true},strategy:null,value:'100',initialKind:'CONTRIBUTION',allocations:[]}}));
 });
 assert.equal(await db.position.count({where:{userId:other.id}}),0);
 console.log('Cash integration: three currencies, dated acquisition, allocations, no accrual, independent user holdings passed.');
 await db.$disconnect();
}
main().catch(e=>{console.error(e);process.exitCode=1});
