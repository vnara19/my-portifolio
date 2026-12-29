/** Docker-only integration: migration preservation, independent portfolios and ownership. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {Client} from 'pg';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser,getUserDb,currentPortfolioId,getCurrentPortfolio} from '../src/lib/user-db';
import {createPortfolio,deletePortfolio,renamePortfolio,updatePortfolio} from '../src/modules/portfolio/application/portfolios';
import {changeEnabledCurrencies,getEnabledCurrencySettings} from '../src/modules/portfolio/application/currency-settings';
import {getReportingCurrency} from '../src/modules/portfolio/application/reporting-preference';
import {getCashNotifications} from '../src/modules/portfolio/application/get-cash-notifications';
async function main(){
 const original=process.env.DATABASE_URL!;const url=new URL(original);assert.ok(['localhost','127.0.0.1'].includes(url.hostname)&&url.port==='5433','Docker only');
 const schema=`multi_portfolio_${Date.now()}`,control=new Client({connectionString:original});await control.connect();let db:ReturnType<typeof getPrismaClient>=null;
 try{
  await control.query(`CREATE SCHEMA "${schema}"`);const setup=new Client({connectionString:original,options:`-c search_path="${schema}"`});await setup.connect();
  const userId=randomUUID(),assetId=randomUUID();
  try{
   const migrations=(await readdir('prisma/migrations')).filter(n=>/^\d/.test(n)).sort();
   for(const name of migrations){
    if(name==='20261226193000_multiple_portfolios'){
     await setup.query('INSERT INTO users(id,name,email,updated_at,reporting_currency,enabled_currencies,risk_free_rate,benchmark) VALUES($1,$2,$3,now(),$4,$5,3.5,$6)',[userId,'Existing user',`${userId}@example.invalid`,'BRL',['USD','EUR','BRL'],'CDI']);
     await setup.query('INSERT INTO assets(id,user_id,normalized_key,name,base_currency,asset_type) VALUES($1,$2,$3,$4,$5,$6)',[assetId,userId,'legacy-test','Preserved legacy asset','BRL','br-stock']);
    }
    await setup.query(await readFile(`prisma/migrations/${name}/migration.sql`,'utf8'));
   }
  }finally{await setup.end();}
  url.searchParams.set('schema',schema);process.env.DATABASE_URL=url.toString();process.env.BETTER_AUTH_SECRET='multi-portfolio-fixture-only-secret';db=getPrismaClient()!;
  const first=await db.portfolio.findFirstOrThrow({where:{userId}});assert.equal(first.id,userId);assert.equal(first.reportingCurrency,'BRL');assert.equal(Number(first.riskFreeRate),3.5);assert.equal(first.benchmark,'CDI');
  assert.equal((await db.asset.findUniqueOrThrow({where:{id:assetId}})).portfolioId,first.id);console.log('PASS: migration preserves existing asset IDs and all portfolio preferences.');
  const other=await db.user.create({data:{name:'Other fixture',email:`other-${randomUUID()}@example.invalid`,portfolioName:'Other portfolio'}});assert.equal(await db.portfolio.count({where:{userId:other.id}}),1);
  await runAsUser(userId,async()=>{
   const scoped=(await getUserDb())!;assert.equal(await currentPortfolioId(),first.id);assert.equal(await getReportingCurrency(),'BRL');
   const institution=await scoped.institution.create({data:{userId:'',name:'Fixture',normalizedName:'fixture'}}),account=await scoped.account.create({data:{userId:'',institutionId:institution.id,name:'Main'}}),month=await scoped.portfolioMonth.create({data:{userId:'',referenceDate:new Date('2026-01-01')}});
   const position=await scoped.position.create({data:{userId:'',portfolioMonthId:month.id,accountId:account.id,assetId,quantity:2,totalBrl:70}});
   const trade=await scoped.positionTransaction.create({data:{userId:'',positionId:position.id,kind:'CONTRIBUTION',occurredOn:new Date('2026-01-01'),quantity:2,amountBrl:70,note:'User note'}});
   await scoped.cashBook.create({data:{userId:''}});
   await scoped.cashMovement.create({data:{userId:'',kind:'DEPOSIT',occurredOn:new Date('2026-01-01'),currency:'BRL',amount:100,fxBrl:1,usdRateBrl:5,eurRateBrl:6,sourceKey:'seed'}});
   await scoped.cashMovement.create({data:{userId:'',kind:'TAX_FEE',occurredOn:new Date('2026-01-02'),currency:'BRL',amount:1,fxBrl:1,usdRateBrl:5,eurRateBrl:6,sourceTransactionId:trade.id,sourceKey:`trade:${trade.id}`,assetId,accountId:account.id}});
   const copy=await createPortfolio({name:'Copy',reportingCurrency:'USD',enabledCurrencies:['USD'],benchmark:'SP500',riskFreeRate:2},first.id);
   const saved=await db!.portfolio.findUniqueOrThrow({where:{id:copy.id}});assert.equal(saved.reportingCurrency,'BRL');assert.equal(saved.benchmark,'CDI');assert.equal(Number(saved.riskFreeRate),3.5);
   const copiedAsset=await db!.asset.findFirstOrThrow({where:{portfolioId:copy.id}}),copiedTrade=await db!.positionTransaction.findFirstOrThrow({where:{portfolioId:copy.id}}),copiedCash=await db!.cashMovement.findFirstOrThrow({where:{portfolioId:copy.id,sourceTransactionId:{not:null}}});
   assert.notEqual(copiedAsset.id,assetId);assert.notEqual(copiedTrade.id,trade.id);assert.equal(copiedTrade.note,'User note');assert.equal(copiedCash.sourceTransactionId,copiedTrade.id);assert.equal(copiedCash.assetId,copiedAsset.id);assert.equal(copiedCash.sourceKey,`trade:${copiedTrade.id}`);
   assert.equal(await scoped.asset.count(),1);assert.equal(await scoped.asset.findFirst({where:{id:copiedAsset.id}}),null);
   await assert.rejects(()=>scoped.asset.update({where:{id:assetId},data:{portfolioId:copy.id}}),/portfolio cannot be changed/);
   await assert.rejects(()=>scoped.position.create({data:{userId:'',portfolioMonthId:month.id,accountId:account.id,assetId:copiedAsset.id,quantity:1,totalBrl:1}}));
   await assert.rejects(()=>createPortfolio({name:'Third',reportingCurrency:'USD',enabledCurrencies:['USD'],benchmark:'SP500',riskFreeRate:2}),/up to two/);
   console.log('PASS: exact financial copy remaps references; cross-portfolio reads, writes and third portfolio are blocked.');
   await runAsUser(userId,async()=>{
    const scopedCopy=(await getUserDb())!;assert.equal((await getCurrentPortfolio()).id,copy.id);assert.equal(await scopedCopy.asset.count(),1);
    await scopedCopy.portfolio.update({where:{id:copy.id},data:{reportingCurrency:'EUR',riskFreeRate:7,benchmark:'SP500'}});await changeEnabledCurrencies(['EUR','BRL']);
    await updatePortfolio({name:'Atomic edit',reportingCurrency:'EUR',enabledCurrencies:['EUR','BRL'],benchmark:'SP500',riskFreeRate:7.25});
    const beforeInvalid=await getCurrentPortfolio();
    await assert.rejects(()=>updatePortfolio({name:'Wrong active portfolio',reportingCurrency:'EUR',enabledCurrencies:['EUR','BRL'],benchmark:'SP500',riskFreeRate:2},first.id),/portfolio changed/);
    await assert.rejects(()=>updatePortfolio({name:'Invalid change',reportingCurrency:'EUR',enabledCurrencies:['EUR'],benchmark:'SP500',riskFreeRate:9}),/cannot be disabled/);
    assert.equal((await getCurrentPortfolio()).name,beforeInvalid.name);assert.equal(Number((await getCurrentPortfolio()).riskFreeRate),7.25);
    assert.deepEqual((await getEnabledCurrencySettings()).enabled,['EUR','BRL']);assert.equal(await getReportingCurrency(),'EUR');await renamePortfolio('Renamed copy');
   },copy.id);
   await scoped.asset.update({where:{id:assetId},data:{maturityDate:new Date('2026-02-01')}});
   const notices=await getCashNotifications();assert.ok(notices.some(n=>n.assetId===assetId));
   await runAsUser(userId,async()=>{const isolated=await getCashNotifications();assert.ok(isolated.every(n=>n.assetId!==assetId));assert.ok(!isolated.some(n=>notices.some(original=>original.key===n.key)));},copy.id);
   console.log('PASS: atomic edits roll back invalid currency changes; payment notifications stay in their portfolio.');
   const untouched=await db!.portfolio.findUniqueOrThrow({where:{id:first.id}});assert.equal(untouched.reportingCurrency,'BRL');assert.equal(Number(untouched.riskFreeRate),3.5);assert.equal(untouched.benchmark,'CDI');assert.deepEqual(untouched.enabledCurrencies,['USD','EUR','BRL']);
   await assert.rejects(()=>runAsUser(other.id,()=>getUserDb(),copy.id),/no longer available/);
   await assert.rejects(()=>deletePortfolio(copy.id,'Wrong name'),/confirm deletion/);
   assert.equal(await deletePortfolio(copy.id,'Renamed copy'),first.id);assert.equal(await scoped.asset.count(),1);assert.equal(await db!.asset.count({where:{portfolioId:copy.id}}),0);
   await assert.rejects(()=>deletePortfolio(first.id,first.name),/at least one/);
   console.log('PASS: settings and names stay independent; deletion removes only the confirmed owned portfolio.');
   const attempts=await Promise.allSettled(['Race one','Race two'].map(name=>createPortfolio({name,reportingCurrency:'USD',enabledCurrencies:['USD'],benchmark:'SP500',riskFreeRate:2})));
   assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1);assert.equal(await db!.portfolio.count({where:{userId}}),2);
   const created=attempts.find(x=>x.status==='fulfilled') as PromiseFulfilledResult<{id:string;name:string}>;
   await deletePortfolio(created.value.id,created.value.name);
   console.log('PASS: concurrent creation enforces the two-portfolio limit.');
  });
 }finally{await db?.$disconnect();await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();process.env.DATABASE_URL=original;}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
