/** Docker-only disposable schema: no user portfolio is changed. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {Client} from 'pg';
import {getAuth} from '../src/modules/auth/auth';
import {getPrismaClient} from '../src/lib/prisma';
import {runAsUser,getUserDb} from '../src/lib/user-db';
import {createPension,addPensionEvent,readPensions,updatePensionProfile,editPensionCell,removePensionEvent,removePensionPlan,readAccountFinancialProfile,saveAccountFinancialProfile,updatePensionPlan} from '../src/modules/portfolio/application/irish-pension';
import {checkTransactionImport,applyTransactionImport} from '../src/modules/portfolio/application/transaction-import';
import {csvRecords,transactionRows} from '../src/modules/portfolio/domain/transaction-file';
import {createPortfolio} from '../src/modules/portfolio/application/portfolios';
import {getMonthlyFunding} from '../src/modules/portfolio/application/get-monthly-funding';
import {readCashLedger} from '../src/modules/portfolio/application/cash';
import {exportBackup,restoreBackup} from '../src/modules/backup/application/backup';
import {exportTransactionFile} from '../src/modules/portfolio/application/transaction-file-export';
import {getPortfolioGains} from '../src/modules/portfolio/application/get-portfolio-gains';
import {editPosition} from '../src/modules/portfolio/application/month-editing';
async function main(){
 process.env.BETTER_AUTH_SECRET??=randomUUID()+randomUUID();
 const original=process.env.DATABASE_URL!,url=new URL(original);assert.ok(['localhost','127.0.0.1'].includes(url.hostname)&&url.port==='5433','Docker only');
 const schema=`pension_${Date.now()}`,control=new Client({connectionString:original});await control.connect();let db:ReturnType<typeof getPrismaClient>=null;
 try{
  await control.query(`CREATE SCHEMA "${schema}"`);const setup=new Client({connectionString:original,options:`-c search_path="${schema}"`});await setup.connect();try{for(const name of (await readdir('prisma/migrations')).filter(n=>/^\d/.test(n)).sort())await setup.query(await readFile(`prisma/migrations/${name}/migration.sql`,'utf8'));}finally{await setup.end();}
  url.searchParams.set('schema',schema);process.env.DATABASE_URL=url.toString();db=getPrismaClient()!;
  const registered=await getAuth().api.signUpEmail({body:{name:'Profile registration fixture',portfolioName:'New profile',email:`${randomUUID()}@example.invalid`,password:'Profile!Fixture2026',reportingCurrency:'EUR',enabledCurrencies:['EUR'],riskFreeRate:2,financialAge:35,financialEarnings:'60000',financialCurrency:'EUR'}});
  const registeredProfile=await db.user.findUniqueOrThrow({where:{id:registered.user.id}});assert.equal(registeredProfile.financialAge,35);assert.equal(registeredProfile.financialYear,new Date().getUTCFullYear());assert.ok(registeredProfile.financialRevision);
  const user=await db.user.create({data:{name:'Pension fixture',email:`${randomUUID()}@example.invalid`,portfolioName:'Fixture'}}),portfolio=await db.portfolio.findFirstOrThrow({where:{userId:user.id}});
  await db.portfolio.update({where:{id:portfolio.id},data:{enabledCurrencies:['USD','EUR']}});
  // Saved observations make integration deterministic and prevent network calls.
  for(const [symbol,value] of [['EUR','6.12345678'],['USD','5.12345678']])for(const date of ['2026-01-05','2026-01-10','2026-01-15','2026-02-05',...Array.from({length:12},(_,m)=>{const end=new Date(Date.UTC(2026,m+1,0)).toISOString().slice(0,10),today=new Date().toISOString().slice(0,10);return end<today?end:today;})])await db.dailyQuote.create({data:{symbol,quoteDate:new Date(date),instrumentType:'FIAT',baseCurrency:symbol,valueBrl:value,provider:'fixture',fetchedAt:new Date()}});
  await runAsUser(user.id,async()=>{
   const accountBefore=await readAccountFinancialProfile();assert.equal(accountBefore.profile,null);
   await assert.rejects(()=>saveAccountFinancialProfile({age:35,earnings:'50000',currency:'BRL',expectedRevision:null}),/Enable this income currency/);
   await saveAccountFinancialProfile({age:35,earnings:'50000',currency:'EUR',expectedRevision:null});
   const accountAfter=await readAccountFinancialProfile();assert.equal(accountAfter.profile?.currency,'EUR');assert.equal(accountAfter.profile?.earnings,'50000.00');
   await assert.rejects(()=>saveAccountFinancialProfile({age:36,earnings:'50000',currency:'EUR',expectedRevision:null}),/profile changed/);
   const key=randomUUID(),input={portfolioId:portfolio.id,requestId:key,name:'Company pension',provider:'Example',planType:'workplace-unconfirmed',day:'2026-01-05',balance:'10000',age:35,earnings:'50000'};
   const created=await createPension(input);await createPension(input);assert.equal(await db!.asset.count({where:{userId:user.id}}),1);
   const event={portfolioId:portfolio.id,requestId:randomUUID(),assetId:created.id,day:'2026-01-10',kind:'contribution',employee:'250',avc:'2000',employer:'300',bonusNotIncluded:'2000',note:'Bonus AVC'};
   await addPensionEvent(event);await addPensionEvent(event);
   let state=await readPensions();assert.equal(state.profile?.earnings,'52000.00');assert.equal(state.statistics?.personal,'2250.00');assert.equal(state.statistics?.cap,'10400.00');assert.equal(state.statistics?.employer,'300.00');
   assert.equal((await db!.position.findFirstOrThrow({where:{assetId:created.id},orderBy:{portfolioMonth:{referenceDate:'desc'}}})).quantity.toFixed(),'12550');
   await addPensionEvent({...event,requestId:randomUUID(),day:'2026-01-15',kind:'valuation',balance:'13000',employee:'0',avc:'0',employer:'0',bonusNotIncluded:undefined});
   await addPensionEvent({...event,requestId:randomUUID(),day:'2026-01-05',includedInBalance:true,employee:'100',avc:'0',employer:'120',bonusNotIncluded:undefined});
   state=await readPensions();assert.equal(state.statistics?.personal,'2350.00');assert.equal((await db!.position.findFirstOrThrow({where:{assetId:created.id},orderBy:{portfolioMonth:{referenceDate:'desc'}}})).quantity.toFixed(),'13000');
   const gains=await getPortfolioGains(new Date('2026-01-01'),6.12345678,'EUR');assert.ok(Math.abs(gains.totalUsd!-450)<0.02,`Unexpected gain: ${gains.totalUsd}`);
   const csv=await exportTransactionFile({download:true});assert.ok(csv.includes('PENSION:Company pension'));assert.ok(csv.includes('Pension AVC'));assert.ok(!csv.includes('[Portfolio:'));
   const backup=await exportBackup();assert.ok(backup?.tables.assets.some(a=>(a.fixedIncomeContract as {type?:string})?.type==='irish-pension'));
   const scoped=(await getUserDb())!,cash=await readCashLedger(scoped);assert.equal(cash.legs.length,0);
   const count=await db!.positionTransaction.count({where:{userId:user.id}});
   await assert.rejects(()=>addPensionEvent({...event,requestId:randomUUID(),employee:'0',avc:'0',employer:'0',bonusNotIncluded:undefined}),/at least one/);assert.equal(await db!.positionTransaction.count({where:{userId:user.id}}),count);
   await assert.rejects(()=>addPensionEvent({...event,requestId:randomUUID(),assetId:randomUUID()}));
   const held=await db!.position.findFirstOrThrow({where:{assetId:created.id}});await assert.rejects(()=>editPosition({monthId:held.portfolioMonthId,edit:{positionId:held.id,allocations:[]}} as never),/Pension form/);
   await assert.rejects(()=>updatePensionProfile({portfolioId:portfolio.id,requestId:randomUUID(),year:2026,age:40,earnings:'52000',expectedProfileRevision:'stale'}),/profile changed/);

   await updatePensionProfile({portfolioId:portfolio.id,requestId:randomUUID(),year:2026,age:40,earnings:'52000'});assert.equal((await readPensions()).statistics?.cap,'13000.00');
   const copy=await createPortfolio({name:'Copy',reportingCurrency:'USD',enabledCurrencies:['USD','EUR'],benchmark:'SP500',riskFreeRate:2},portfolio.id);
   await runAsUser(user.id,async()=>{
    const state=await readPensions();assert.equal(state.statistics?.personal,'2350.00');
    const copied=state.plans[0];await addPensionEvent({...event,requestId:randomUUID(),portfolioId:copy.id,assetId:copied.id,day:'2026-02-05',employee:'50',avc:'0',employer:'60',bonusNotIncluded:undefined});
    assert.equal((await readPensions()).statistics?.personal,'2400.00');
   },copy.id);
   const roundTrip=await exportBackup();await restoreBackup(roundTrip,{trustedSharedQuotes:true});assert.equal((await readPensions()).statistics?.personal,'2400.00');
   const current=await readPensions(),originalPlan=current.plans.find(p=>p.id===created.id)!,source=originalPlan.plan.events.find(e=>e.id===event.requestId)!;
   await editPensionCell({portfolioId:portfolio.id,assetId:created.id,eventId:source.id,expectedRevision:source.revision??'',role:'avc',field:'amount',value:'2100'});
   const corrected=(await readPensions()).plans.find(p=>p.id===created.id)!.plan.events.find(e=>e.id===source.id)!;
   assert.equal((await readPensions()).statistics?.personal,'2500.00');
   await assert.rejects(()=>editPensionCell({portfolioId:portfolio.id,assetId:created.id,eventId:source.id,expectedRevision:source.revision??'',role:'avc',field:'amount',value:'2200'}),/changed/);
   await removePensionEvent({portfolioId:portfolio.id,assetId:created.id,eventId:corrected.id,expectedRevision:corrected.revision??'',role:'avc'});
   assert.equal((await readPensions()).statistics?.personal,'400.00');
   await runAsUser(user.id,async()=>assert.equal((await readPensions()).statistics?.personal,'400.00'),copy.id);
   assert.equal((await readPensions()).profile?.earnings,'52000');

   const linked=(await readPensions()).plans.find(p=>p.id===created.id)!.plan.events.find(e=>e.id===source.id)!;
   await editPensionCell({portfolioId:portfolio.id,assetId:created.id,eventId:linked.id,expectedRevision:linked.revision??'',role:'employer',field:'note',value:'Employer note only'});
   const detached=(await readPensions()).plans.find(p=>p.id===created.id)!.plan.events;
   assert.equal(detached.find(e=>e.id===source.id)?.note,'Bonus AVC');assert.ok(detached.some(e=>e.note==='Employer note only'&&e.employer==='300.00'));assert.equal((await readPensions()).statistics?.personal,'400.00');
   const annualBefore=(await readPensions()).statistics?.personal;
   const rows=transactionRows(csvRecords('Symbol,Side,Qty,Fill Price,Commission,Closing Time,Notes\r\nPENSION:Company pension,Pension Employee,25,1,1,2026-02-05,Literal note'));
   const request={rows,replace:false,bindings:{},prepared:{}};
   const financialBefore=await db!.positionTransaction.count({where:{userId:user.id}}),review=await checkTransactionImport(request);
   assert.equal((await readPensions()).statistics?.personal,annualBefore,'Dry run must roll back pension JSON');
   assert.equal(await db!.positionTransaction.count({where:{userId:user.id}}),financialBefore,'Dry run must roll back source rows');
   await applyTransactionImport(request,review.token);assert.equal((await readPensions()).statistics?.personal,'425.00');
   await assert.rejects(()=>applyTransactionImport(request,review.token),/changed/);
   const downloaded=transactionRows(csvRecords(await exportTransactionFile({download:true}))).filter(r=>r.symbol.startsWith('PENSION:'));
   const replacement={rows:downloaded,replace:true,bindings:{},prepared:{}},preview=await checkTransactionImport(replacement);
   assert.equal((await readPensions()).statistics?.personal,'425.00','Replacement preview must roll back tax tombstones');
   await applyTransactionImport(replacement,preview.token);assert.equal((await readPensions()).statistics?.personal,'425.00','Replacement must not double count copied contributions');
   const invalid={...request,rows:[{...rows[0],currency:'USD'}]};await assert.rejects(()=>checkTransactionImport(invalid),/EUR/);
   const missing={...request,rows:[{...rows[0],symbol:'PENSION:Unknown'}]};await assert.rejects(()=>checkTransactionImport(missing),/details/);
   const afterErrors=await readPensions();assert.equal(afterErrors.statistics?.personal,'425.00');
   const newRows=rows.map(row=>({...row,symbol:'PENSION:Second plan'})),newRequest={...request,rows:newRows,pensions:{'PENSION:Second plan':{provider:'Other provider',planType:'prsa',age:40,earnings:'52000'}}};
   const assetCount=await db!.asset.count({where:{userId:user.id}}),newReview=await checkTransactionImport(newRequest);assert.equal(await db!.asset.count({where:{userId:user.id}}),assetCount,'New plan must not survive preview');
   await applyTransactionImport(newRequest,newReview.token);assert.equal((await readPensions()).statistics?.personal,'450.00');
   const months=await getMonthlyFunding('2026-12-28','EUR'),selectedPlan=(await readPensions()).plans.find(p=>p.id===created.id)!;
   const external=selectedPlan.plan.events.filter(e=>!e.deleted&&['contribution','prior-contribution'].includes(e.kind)).reduce((sum,e)=>sum+Number(e.employee)+Number(e.avc)+Number(e.employer),0);
   assert.ok(Math.abs(months.reduce((sum,m)=>sum+(m.net??0),0)-external-25)<.02,'Funding must include contributions once and exclude opening balances and valuations.');
   await addPensionEvent({portfolioId:portfolio.id,assetId:created.id,requestId:randomUUID(),day:'2026-02-05',kind:'valuation',balance:'0'});
   const zeroGain=await getPortfolioGains(new Date('2026-02-01'),6.12345678,'EUR');assert.notEqual(zeroGain.totalUsd,null);assert.ok(zeroGain.totalUsd!<0,'Zero balance must report the recorded loss.');

   const currentPlan=(await readPensions()).plans.find(p=>p.id===created.id)!,valuation=currentPlan.plan.events.find(e=>e.kind==='valuation'&&e.balance==='0')!;
   await editPensionCell({portfolioId:portfolio.id,assetId:created.id,eventId:valuation.id,expectedRevision:valuation.revision??'',role:null,field:'commission',value:'12.34'});
   const valued=(await readPensions()).plans.find(p=>p.id===created.id)!.plan.events.find(e=>e.id===valuation.id)!;assert.equal(valued.fee,'12.34');assert.equal(Number(valued.balance),0,'Editing valuation fee must not subtract from the reported balance again');
   const feeGains=await getPortfolioGains(new Date('2026-02-01'),6.12345678,'EUR');assert.ok(Math.abs([...feeGains.recordedTotals].find(([key])=>key.endsWith(created.id))![1].commission!-13.34)<.001,'Recorded fees must include the valuation fee at its captured FX.');
   const planToRemove=(await readPensions()).plans.find(p=>p.name==='Second plan')!;
   await updatePensionPlan({portfolioId:portfolio.id,assetId:planToRemove.id,requestId:randomUUID(),expectedRevision:planToRemove.revision,name:'Second plan',provider:'Other provider',planType:'prsa',retirementAge:60});
   await assert.rejects(()=>addPensionEvent({portfolioId:portfolio.id,assetId:planToRemove.id,requestId:randomUUID(),day:'2026-02-05',kind:'withdrawal',amount:'1'}),/planned retirement age/);
   await assert.rejects(()=>updatePensionPlan({portfolioId:portfolio.id,assetId:planToRemove.id,requestId:randomUUID(),expectedRevision:planToRemove.revision,name:'Overwrite stale',provider:'Other',planType:'prsa',retirementAge:60}),/changed/);
   const removing=(await readPensions()).plans.find(p=>p.id===planToRemove.id)!;
   const beforeRemoveCash=(await readCashLedger((await getUserDb())!)).legs;
   await assert.rejects(()=>removePensionPlan({portfolioId:portfolio.id,assetId:planToRemove.id,expectedRevision:'f'.repeat(64)}),/changed/);
   await assert.rejects(()=>removePensionPlan({portfolioId:copy.id,assetId:planToRemove.id,expectedRevision:planToRemove.revision}),/portfolio changed/);
   await removePensionPlan({portfolioId:portfolio.id,assetId:planToRemove.id,expectedRevision:removing.revision});assert.equal(await db!.asset.count({where:{id:planToRemove.id}}),0);assert.equal(await db!.position.count({where:{assetId:planToRemove.id}}),0);assert.deepEqual((await readCashLedger((await getUserDb())!)).legs,beforeRemoveCash);
   await runAsUser(user.id,async()=>assert.equal((await readPensions()).plans.length,1,'Removing a plan must preserve copies in the other portfolio'),copy.id);
   console.log('PASS: editable valuation fees preserve net balance; owned plan removal is revision-checked, portfolio-scoped and cash-neutral.');
   console.log('PASS: correction, stale revision, deletion, copied fiscal totals, pension CSV append, dry-run rollback, replacement, invalid currency and missing metadata.');
   console.log('PASS: native balance, roles, explicit bonus, duplicate requests, valuation, included contributions, shared allowance, copied events, cash isolation and ownership.');
  },portfolio.id);
  await runAsUser(registered.user.id,async()=>{
   const registeredPortfolio=await db!.portfolio.findFirstOrThrow({where:{userId:registered.user.id}});
   const created=await createPension({portfolioId:registeredPortfolio.id,requestId:randomUUID(),name:'Empty plan',provider:'Example',planType:'prsa',retirementAge:60,day:'2026-01-05'});
   assert.equal((await db!.position.findFirstOrThrow({where:{assetId:created.id}})).quantity.toFixed(),'0');
   await addPensionEvent({portfolioId:registeredPortfolio.id,assetId:created.id,requestId:randomUUID(),day:'2026-01-10',kind:'contribution',employee:'100',avc:'20',employer:'80'});
   assert.equal((await readPensions()).statistics?.personal,'120.00');
   const before=await readAccountFinancialProfile();
   await db!.portfolio.update({where:{id:registeredPortfolio.id},data:{enabledCurrencies:['EUR','USD']}});
   await saveAccountFinancialProfile({age:35,earnings:'60000',currency:'USD',expectedRevision:before.profile!.revision});
   assert.equal((await readPensions()).statistics,null,'A USD salary must never be treated as EUR for Irish tax limits.');
   assert.equal((await db!.position.findFirstOrThrow({where:{assetId:created.id}})).quantity.toFixed(),'200','Changing the account profile must preserve the plan balance.');
   await assert.rejects(()=>addPensionEvent({portfolioId:registeredPortfolio.id,assetId:created.id,requestId:randomUUID(),day:'2026-01-10',kind:'withdrawal',amount:'1'}),/planned retirement age/);
   const csv=await exportTransactionFile({download:true});assert.ok(csv.includes('PENSION:Empty plan'));assert.ok(csv.includes('Pension AVC'));
  });
  console.log('PASS: signup stores the current-year profile; a zero-opening plan receives contributions; changing income currency preserves balances and never assumes EUR.');
 }finally{await db?.$disconnect();await control.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await control.end();process.env.DATABASE_URL=original;}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
