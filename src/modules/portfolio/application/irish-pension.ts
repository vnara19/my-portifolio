import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {Prisma} from '@/generated/prisma/client';
import {getPrismaClient} from '@/lib/prisma';
import {getUserDb,currentUserId,currentPortfolioId,isBulkPortfolioEdit,withUserPensionScope} from '@/lib/user-db';
import {pensionSourceRecords} from './pension-source-records';
import {bondReferenceFx} from './bond-reference-fx';
import {ensureDatedMonth} from './month-rollover';
import {readIrishPension,irishPensionSchema,pensionProfileSchema,pensionLedger,pensionStatistics,pensionEventSchema,pensionParts,pensionMoney,pensionRoles,type IrishPension,type PensionProfile,type PensionEvent} from '../domain/irish-pension';
const money=z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/);
const common=z.object({portfolioId:z.string().uuid(),requestId:z.string().uuid()});
const createSchema=common.extend({name:z.string().trim().min(1).max(120),provider:z.string().trim().min(1).max(120),planType:irishPensionSchema.shape.planType,day:z.string(),balance:money.default('0'),age:z.number().int().min(16).max(100).optional(),earnings:money.optional(),retirementAge:z.number().int().min(50).max(75).nullable().optional()});
const eventSchema=common.extend({assetId:z.string().uuid(),day:z.string(),kind:z.enum(['contribution','valuation','withdrawal','fee']),includedInBalance:z.boolean().default(false),employee:money.default('0'),avc:money.default('0'),employer:money.default('0'),balance:money.optional(),amount:money.optional(),fee:money.default('0'),bonusNotIncluded:money.optional(),expectedProfileRevision:z.string().optional(),note:z.string().max(128).default('')});
function date(day:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||day<'2026-01-01'||day>new Date().toISOString().slice(0,10))throw Error('Choose a date from 2026 on or before today.');return day;}
function db(){const value=getPrismaClient();if(!value)throw Error('Database unavailable.');return value;}
async function allPlans(tx:Prisma.TransactionClient,userId:string){const rows=await withUserPensionScope(()=>tx.asset.findMany({where:{userId,assetType:'pension'},select:{id:true,userId:true,portfolioId:true,name:true,fixedIncomeContract:true}}));return rows.flatMap(row=>{const plan=readIrishPension(row.fixedIncomeContract);return plan?[{...row,plan}]:[];});}
function planRevision(plan:IrishPension){return createHash('sha256').update(JSON.stringify(plan)).digest('hex');}
function latestProfile(plans:{plan:IrishPension}[],year:number){return plans.flatMap(p=>p.plan.profiles).filter(p=>p.year===year).sort((a,b)=>b.revision.localeCompare(a.revision))[0]??null;}
type AccountProfile={year:number;age:number;earnings:string;currency:string;revision:string};
async function savedAccountProfile(tx:Prisma.TransactionClient,userId:string):Promise<AccountProfile|null>{
 const user=await tx.user.findUniqueOrThrow({where:{id:userId},select:{financialAge:true,financialEarnings:true,financialCurrency:true,financialYear:true,financialRevision:true}});
 return user.financialAge!==null&&user.financialEarnings!==null&&user.financialCurrency&&user.financialYear&&user.financialRevision?{year:user.financialYear,age:user.financialAge,earnings:user.financialEarnings,currency:user.financialCurrency,revision:user.financialRevision}:null;
}
async function fiscalProfile(tx:Prisma.TransactionClient,userId:string,rows:Awaited<ReturnType<typeof allPlans>>,year:number){
 const account=await savedAccountProfile(tx,userId);
 if(account?.year===year)return account.currency==='EUR'?pensionProfileSchema.parse(account):null;
 return latestProfile(rows,year);
}
export async function readAccountFinancialProfile(){
 const userId=await currentUserId(),client=db(),year=new Date().getUTCFullYear();
 const [saved,portfolios,plans]=await Promise.all([savedAccountProfile(client,userId),client.portfolio.findMany({where:{userId},select:{enabledCurrencies:true}}),allPlans(client,userId)]);
 const legacy=latestProfile(plans,year),profile=saved?.year===year?saved:legacy?{...legacy,currency:'EUR'}:null;
 return {year,profile,currencies:[...new Set(portfolios.flatMap(p=>p.enabledCurrencies))].filter(c=>['USD','EUR','BRL'].includes(c))};
}
export async function saveAccountFinancialProfile(raw:unknown){
 const input=z.object({age:z.number().int().min(16).max(100),earnings:money,currency:z.enum(['USD','EUR','BRL']),expectedRevision:z.string().nullable()}).parse(raw),userId=await currentUserId(),year=new Date().getUTCFullYear();
 await pensionTransaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  const rows=await allPlans(tx,userId),saved=await savedAccountProfile(tx,userId),legacy=latestProfile(rows,year),current=saved?.year===year?saved:legacy;
  if((current?.revision??null)!==input.expectedRevision)throw Error('The annual profile changed. Reopen the pension form.');
  const portfolios=await tx.portfolio.findMany({where:{userId},select:{enabledCurrencies:true}});
  if(!portfolios.some(p=>p.enabledCurrencies.includes(input.currency)))throw Error('Enable this income currency in one of your portfolios first.');
  const next=revision(current?.revision),earnings=new Prisma.Decimal(input.earnings).toFixed(2);
  await tx.user.update({where:{id:userId},data:{financialYear:year,financialAge:input.age,financialEarnings:earnings,financialCurrency:input.currency,financialRevision:next}});
  if(input.currency==='EUR')await updateProfiles(tx,rows,{year,age:input.age,earnings,revision:next});
 });
}
function checkWithdrawalAge(plan:IrishPension,profile:Pick<PensionProfile,'age'|'year'>|null,day:string){
 if(!plan.retirementAge)return;
 if(!profile)throw Error('Complete the annual age and earnings profile first.');
 const ageAtYearEnd=profile.age+Number(day.slice(0,4))-profile.year;
 if(ageAtYearEnd<plan.retirementAge)throw Error('This withdrawal is before the planned retirement age. Review the plan settings.');
}
let lastRevisionTime=0;
function revision(after=''){lastRevisionTime=Math.max(Date.now(),lastRevisionTime+1,(Date.parse(after.slice(0,24))||0)+1);return new Date(lastRevisionTime).toISOString()+randomUUID();}
async function updateProfiles(tx:Prisma.TransactionClient,rows:Awaited<ReturnType<typeof allPlans>>,profile:PensionProfile){for(const row of rows)await withUserPensionScope(()=>tx.asset.update({where:{id:row.id,userId:row.userId,assetType:"pension"},data:{fixedIncomeContract:{...row.plan,profiles:[...row.plan.profiles.filter(p=>p.year!==profile.year),profile]} as Prisma.InputJsonValue}}));}
async function pensionTransaction<T>(run:(tx:Prisma.TransactionClient)=>Promise<T>){const client=isBulkPortfolioEdit()?(await getUserDb())!:db();return client.$transaction(run,{timeout:120000});}
async function ownership(expected:string){if(expected!==await currentPortfolioId())throw Error('The portfolio changed. Reopen the editor.');}
async function rates(day:string){const [eur,usd]=await Promise.all([bondReferenceFx('EUR',day),bondReferenceFx('USD',day)]);return {fx:new Prisma.Decimal(eur.value).toFixed(8),usdFx:new Prisma.Decimal(usd.value).toFixed(8),fxDay:eur.day,usdFxDay:usd.day};}
async function snapshotRates(first:string){
 const scoped=(await getUserDb())!,today=new Date().toISOString().slice(0,10),months=await scoped.portfolioMonth.findMany({where:{referenceDate:{gte:new Date(first.slice(0,7)+'-01')}},select:{referenceDate:true}}),saved=await scoped.manualQuote.findMany({where:{symbol:{in:['EUR','USD']}},select:{symbol:true,referenceDate:true,valueBrl:true}});
 return new Map(await Promise.all(months.map(async month=>{
  const key=month.referenceDate.toISOString().slice(0,7),end=new Date(Date.UTC(month.referenceDate.getUTCFullYear(),month.referenceDate.getUTCMonth()+1,0)).toISOString().slice(0,10),on=end<today?end:today;
  const eur=saved.find(r=>r.symbol==='EUR'&&r.referenceDate.toISOString().slice(0,7)===key),usd=saved.find(r=>r.symbol==='USD'&&r.referenceDate.toISOString().slice(0,7)===key);
  const [e,u]=await Promise.all([eur?Promise.resolve({value:eur.valueBrl.toNumber(),day:on}):bondReferenceFx('EUR',on),usd?Promise.resolve({value:usd.valueBrl.toNumber(),day:on}):bondReferenceFx('USD',on)]);
  return [key,{fx:new Prisma.Decimal(e.value).toFixed(8),usdFx:new Prisma.Decimal(u.value).toFixed(8)}] as const;
 })));
}
/** This is deliberately user-wide for the tax allowance; financial writes remain portfolio-scoped. */
export async function readPensions(){
 const userId=await currentUserId(),portfolioId=await currentPortfolioId(),rows=await allPlans(db(),userId),year=new Date().getUTCFullYear(),profile=await fiscalProfile(db(),userId,rows,year);
 const accountProfile=await savedAccountProfile(db(),userId),ageProfile=accountProfile?{year:accountProfile.year,age:accountProfile.age}:profile?{year:profile.year,age:profile.age}:null;
 return {portfolioId,ageProfile,plans:rows.filter(r=>r.portfolioId===portfolioId).map(r=>({id:r.id,name:r.name,revision:planRevision(r.plan),plan:r.plan})),profile,statistics:profile?pensionStatistics(rows.map(r=>r.plan),profile):null};
}
export async function readPensionAsset(assetId:string){const owned=await (await getUserDb())?.asset.findFirst({where:{id:assetId,assetType:"pension"},select:{id:true}});if(!owned)return null;const state=await readPensions();return state.plans.some(p=>p.id===assetId)?state:null;}
async function saveSnapshots(tx:Prisma.TransactionClient,userId:string,portfolioId:string,assetId:string,accountId:string,plan:IrishPension,monthlyFx:Awaited<ReturnType<typeof snapshotRates>>){
 const createdAtBase=Date.now(),ledger=pensionLedger(plan.events),sources=pensionSourceRecords(assetId,plan),first=ledger[0]?.event.day;
 const linked=await tx.cashMovement.count({where:{userId,portfolioId,sourceTransactionId:{not:null},assetId}});if(linked)throw Error('Review linked cash records before changing this pension.');
 await tx.positionTransaction.deleteMany({where:{userId,portfolioId,position:{assetId}}});
 if(!first){await tx.position.deleteMany({where:{userId,portfolioId,assetId}});return;}
 await tx.position.deleteMany({where:{userId,portfolioId,assetId,portfolioMonth:{referenceDate:{lt:new Date(first.slice(0,7)+'-01')}}}});
 const months=await tx.portfolioMonth.findMany({where:{userId,portfolioId,referenceDate:{gte:new Date(first.slice(0,7)+'-01')}},orderBy:{referenceDate:'asc'}});
 for(const month of months){
  const monthKey=month.referenceDate.toISOString().slice(0,7),before=ledger.filter(e=>e.event.day.slice(0,7)<monthKey).at(-1)?.balance??'0',entries=ledger.filter(e=>e.event.day.slice(0,7)===monthKey),balance=entries.at(-1)?.balance??before;
  const quote=await tx.manualQuote.findFirst({where:{userId,portfolioId,symbol:'EUR',referenceDate:month.referenceDate},select:{valueBrl:true}}),fallback=monthlyFx.get(monthKey);if(!fallback)throw Error('The dated exchange rate is unavailable for this reporting month.');
  const fx=quote?.valueBrl??new Prisma.Decimal(fallback.fx);
  await tx.manualQuote.createMany({data:[{userId,portfolioId,referenceDate:month.referenceDate,symbol:'EUR',baseCurrency:'EUR',instrumentType:'FIAT',valueBrl:fx},{userId,portfolioId,referenceDate:month.referenceDate,symbol:'USD',baseCurrency:'USD',instrumentType:'FIAT',valueBrl:fallback.usdFx}],skipDuplicates:true});
  const held=await tx.position.findFirst({where:{userId,portfolioId,portfolioMonthId:month.id,assetId,accountId},select:{id:true}}),values={quantity:balance,openingQuantity:before,unitPriceBrl:fx,exchangeRateBrl:fx,totalBrl:new Prisma.Decimal(balance).mul(fx).toFixed(2)};
  const position=held?await tx.position.update({where:{id:held.id,userId,portfolioId},data:values}):await tx.position.create({data:{...values,userId,portfolioId,portfolioMonthId:month.id,assetId,accountId}});
  if(!held)await tx.positionAllocation.create({data:{userId,portfolioId,positionId:position.id,assetClass:'Pension',subclass:'Ireland',duration:'-',weight:'1'}});
  for(const source of sources.filter(s=>s.day.slice(0,7)===monthKey)){
   if(source.pensionKind==='opening'&&new Prisma.Decimal(source.quantity).isZero())continue;
   await tx.positionTransaction.create({data:{id:source.id,userId,portfolioId,positionId:position.id,kind:source.kind,occurredOn:new Date(source.day),quantity:source.quantity,unitPriceBrl:source.fx,amountBrl:source.amountBrl,note:source.note||null,createdAt:new Date(createdAtBase+sources.indexOf(source))}});
  }
  for(const {event} of entries)await tx.dailyQuote.createMany({data:[{symbol:'EUR',quoteDate:new Date(event.fxDay??event.day),instrumentType:'FIAT',baseCurrency:'EUR',valueBrl:event.fx,provider:'frankfurter-ecb',fetchedAt:new Date()},{symbol:'USD',quoteDate:new Date(event.usdFxDay??event.day),instrumentType:'FIAT',baseCurrency:'USD',valueBrl:event.usdFx,provider:'frankfurter-ecb',fetchedAt:new Date()}],skipDuplicates:true});
 }
}
async function accountFor(tx:Prisma.TransactionClient,userId:string,portfolioId:string,assetId:string){
 const held=await tx.position.findFirst({where:{userId,portfolioId,assetId},select:{accountId:true}});if(held)return held.accountId;
 const institution=await tx.institution.findFirst({where:{userId,portfolioId,normalizedName:'pension-plans'}})??await tx.institution.create({data:{userId,portfolioId,normalizedName:'pension-plans',name:'Pension plans'}});
 const account=await tx.account.findFirst({where:{userId,portfolioId,institutionId:institution.id,name:'Pension'}})??await tx.account.create({data:{userId,portfolioId,institutionId:institution.id,name:'Pension'}});return account.id;
}
async function persistPlan(tx:Prisma.TransactionClient,userId:string,portfolioId:string,assetId:string,next:IrishPension,changed:PensionEvent[],monthlyFx:Awaited<ReturnType<typeof snapshotRates>>){
 pensionLedger(next.events);
 const rows=await allPlans(tx,userId);
 for(const row of rows.filter(r=>r.plan.planId===next.planId)){
  const base=row.id===assetId?next:row.plan,records=new Map((base.taxRecords??[]).map(e=>[e.id,e]));for(const event of changed)records.set(event.id,event);
  await withUserPensionScope(()=>tx.asset.update({where:{id:row.id,userId,assetType:'pension'},data:{fixedIncomeContract:{...base,taxRecords:[...records.values()]} as Prisma.InputJsonValue}}));
 }
 await saveSnapshots(tx,userId,portfolioId,assetId,await accountFor(tx,userId,portfolioId,assetId),next,monthlyFx);
}
export async function createPension(raw:unknown){return createPensionRecord(raw,false);}
/** Historical CSV contracts remain importable; new manual plans are company pensions only. */
async function createPensionRecord(raw:unknown,historical:boolean){
 const input=createSchema.parse(raw);if(!historical&&input.retirementAge==null)throw Error('Enter the planned retirement age.');if(!historical&&!['workplace-unconfirmed','occupational-dc'].includes(input.planType))throw Error('Only company pension plans can be created.');await ownership(input.portfolioId);date(input.day);const year=Number(input.day.slice(0,4)),fx=await rates(input.day);await ensureDatedMonth(input.day);
 const monthlyFx=await snapshotRates(input.day),userId=await currentUserId();
 return pensionTransaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  const owned=await tx.portfolio.findFirstOrThrow({where:{id:input.portfolioId,userId}});if(!owned.enabledCurrencies.includes('EUR'))throw Error('Enable EUR for this portfolio before adding an Irish pension.');
  const duplicate=await tx.asset.findFirst({where:{userId,portfolioId:input.portfolioId,normalizedKey:`pension:${input.requestId}`},select:{id:true}});if(duplicate)return duplicate;
  if(await tx.asset.findFirst({where:{userId,portfolioId:input.portfolioId,assetType:'pension',name:{equals:input.name,mode:'insensitive'}}}))throw Error('Choose a different pension plan name.');
  const rows=await allPlans(tx,userId),savedProfile=await fiscalProfile(tx,userId,rows,year),profile=savedProfile??(input.age!==undefined&&input.earnings!==undefined?{year,age:input.age,earnings:input.earnings,revision:revision()}:null);
  const plan:IrishPension={type:'irish-pension',version:1,planId:input.requestId,provider:input.provider,planType:input.planType,retirementAge:input.retirementAge??null,profiles:profile?[profile]:[],events:[{id:randomUUID(),day:input.day,kind:'opening',balance:input.balance,employee:'0',avc:'0',employer:'0',fee:'0',revision:revision(),...fx,note:''}]};
  const institution=await tx.institution.findFirst({where:{userId,portfolioId:input.portfolioId,normalizedName:'pension-plans'}})??await tx.institution.create({data:{userId,portfolioId:input.portfolioId,normalizedName:'pension-plans',name:'Pension plans'}});
  const account=await tx.account.findFirst({where:{userId,portfolioId:input.portfolioId,institutionId:institution.id,name:'Pension'}})??await tx.account.create({data:{userId,portfolioId:input.portfolioId,institutionId:institution.id,name:'Pension'}});
  const asset=await tx.asset.create({data:{userId,portfolioId:input.portfolioId,normalizedKey:`pension:${input.requestId}`,name:input.name,baseCurrency:'EUR',quoteSymbol:'EUR',assetType:'pension',cashAccount:false,fixedIncomeContract:plan as Prisma.InputJsonValue}});
  await saveSnapshots(tx,userId,input.portfolioId,asset.id,account.id,plan,monthlyFx);return {id:asset.id,accountId:account.id};
 });
}
export async function addPensionEvent(raw:unknown){
 const input=eventSchema.parse(raw);await ownership(input.portfolioId);date(input.day);const fx=await rates(input.day);await ensureDatedMonth(input.day);const preflight=await (await getUserDb())!.asset.findFirstOrThrow({where:{id:input.assetId,assetType:'pension'},select:{fixedIncomeContract:true}}),prior=readIrishPension(preflight.fixedIncomeContract);if(!prior)throw Error('This pension plan needs review.');const monthlyFx=await snapshotRates([input.day,...prior.events.filter(e=>!e.deleted).map(e=>e.day)].sort()[0]),userId=await currentUserId();
 return pensionTransaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  const asset=await tx.asset.findFirstOrThrow({where:{id:input.assetId,userId,portfolioId:input.portfolioId,assetType:'pension'}}),plan=readIrishPension(asset.fixedIncomeContract);if(!plan)throw Error('This pension plan needs review.');
  if(plan.events.some(e=>e.id===input.requestId))return;
  if(!input.includedInBalance&&input.day<(plan.events.find(e=>e.kind==='opening'&&!e.deleted)?.day??input.day))throw Error('The contribution cannot precede the opening balance.');
  const rows=await allPlans(tx,userId),year=Number(input.day.slice(0,4));let profile=await fiscalProfile(tx,userId,rows,year);
  if(input.kind==='withdrawal')checkWithdrawalAge(plan,await savedAccountProfile(tx,userId)??profile,input.day);
  if(input.kind!=='contribution'&&input.bonusNotIncluded!==undefined)throw Error('A balance update cannot change annual earnings.');
  if(input.bonusNotIncluded!==undefined){if(!profile)throw Error('Complete the annual age and earnings profile first.');if(input.kind!=='contribution')throw Error('Record the bonus with a pension contribution.');if(input.expectedProfileRevision!==undefined&&input.expectedProfileRevision!==profile.revision)throw Error('The annual profile changed. Reopen the pension form.');if(new Prisma.Decimal(input.avc).lte(0))throw Error('Record the AVC separately from the gross bonus.');profile={...profile,earnings:new Prisma.Decimal(profile.earnings).plus(input.bonusNotIncluded).toFixed(2),revision:revision()};await updateProfiles(tx,rows,profile);const saved=await savedAccountProfile(tx,userId);if(saved?.year===year&&saved.currency==='EUR')await tx.user.update({where:{id:userId},data:{financialEarnings:profile.earnings,financialRevision:profile.revision}});}
  const event:PensionEvent={id:input.requestId,day:input.day,kind:input.kind==='contribution'&&input.includedInBalance?'prior-contribution':input.kind,employee:input.employee,avc:input.avc,employer:input.employer,balance:input.balance,amount:input.amount,fee:input.fee,revision:revision(),...fx,bonusAdded:input.bonusNotIncluded,note:input.note};
  const next=irishPensionSchema.parse({...plan,profiles:profile?[...plan.profiles.filter(p=>p.year!==year),profile]:plan.profiles,events:[...plan.events,event]});pensionLedger(next.events);
  await persistPlan(tx,userId,input.portfolioId,asset.id,next,[event],monthlyFx);
 });
}
export async function updatePensionProfile(raw:unknown){
 const input=common.extend({year:z.number(),age:z.number(),earnings:money,expectedProfileRevision:z.string().nullable().optional()}).parse(raw);await ownership(input.portfolioId);const profile=pensionProfileSchema.parse({...input,revision:revision()}),userId=await currentUserId();
 await pensionTransaction(async tx=>{await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;const plans=await allPlans(tx,userId),current=latestProfile(plans,input.year);if(input.expectedProfileRevision!==undefined&&(current?.revision??null)!==input.expectedProfileRevision)throw Error('The annual profile changed. Reopen the pension form.');if(!plans.some(p=>p.portfolioId===input.portfolioId))throw Error('Create a pension plan first.');await updateProfiles(tx,plans,profile);if(input.year===new Date().getUTCFullYear())await tx.user.update({where:{id:userId},data:{financialYear:input.year,financialAge:input.age,financialEarnings:input.earnings,financialCurrency:'EUR',financialRevision:profile.revision}});});
}

const correctionSchema=z.object({portfolioId:z.string().uuid(),assetId:z.string().uuid(),eventId:z.string().uuid(),expectedRevision:z.string()});
async function changeEvent(input:z.infer<typeof correctionSchema>,change:(event:PensionEvent)=>PensionEvent|PensionEvent[]){
 await ownership(input.portfolioId);
 const scoped=(await getUserDb())!,asset=await scoped.asset.findFirstOrThrow({where:{id:input.assetId,assetType:'pension'},select:{fixedIncomeContract:true}}),before=readIrishPension(asset.fixedIncomeContract);if(!before)throw Error('This pension plan needs review.');
 const old=before.events.find(e=>e.id===input.eventId&&!e.deleted);if(!old)throw Error('This pension record was already deleted.');
 const result=change(old),drafts=Array.isArray(result)?result:[result],changed:PensionEvent[]=[];
 for(const draft of drafts){date(draft.day);const fx=draft.day===old.day?{fx:old.fx,usdFx:old.usdFx,fxDay:old.fxDay,usdFxDay:old.usdFxDay}:await rates(draft.day);changed.push(pensionEventSchema.parse({...draft,...fx,revision:revision(old.revision)}));}
 const replace=(events:PensionEvent[])=>[...events.filter(e=>e.id!==old.id),...changed];pensionLedger(replace(before.events));
 for(const event of changed)await ensureDatedMonth(event.day);
 const first=[...changed.map(e=>e.day),...before.events.map(e=>e.day)].sort()[0],monthlyFx=await snapshotRates(first),userId=await currentUserId();
 await pensionTransaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  const owned=await tx.asset.findFirstOrThrow({where:{id:input.assetId,userId,portfolioId:input.portfolioId,assetType:'pension'}}),plan=readIrishPension(owned.fixedIncomeContract)!;
  const current=plan.events.find(e=>e.id===input.eventId&&!e.deleted);if(!current||(current.revision??'')!==input.expectedRevision)throw Error('This pension record changed. Reopen it before editing.');
  const rows=await allPlans(tx,userId);
  for(const event of changed)if(!event.deleted&&event.kind==='withdrawal')checkWithdrawalAge(plan,await savedAccountProfile(tx,userId)??await fiscalProfile(tx,userId,rows,Number(event.day.slice(0,4))),event.day);
  const next=irishPensionSchema.parse({...plan,events:replace(plan.events)});
  await persistPlan(tx,userId,input.portfolioId,input.assetId,next,changed,monthlyFx);
 });
}
export async function editPensionEvent(raw:unknown){
 const input=correctionSchema.extend({day:z.string(),employee:pensionMoney.default('0'),avc:pensionMoney.default('0'),employer:pensionMoney.default('0'),balance:pensionMoney.optional(),amount:pensionMoney.optional(),fee:pensionMoney.default('0'),note:z.string().max(128).default(''),includedInBalance:z.boolean().optional()}).parse(raw);
 return changeEvent(input,event=>({...event,day:input.day,employee:input.employee,avc:input.avc,employer:input.employer,balance:input.balance,amount:input.amount,fee:event.roleFees&&new Prisma.Decimal(input.fee).eq(Object.values(event.roleFees).reduce((sum,value)=>sum.plus(value??0),new Prisma.Decimal(0)))?event.fee:input.fee,roleFees:event.roleFees&&new Prisma.Decimal(input.fee).eq(Object.values(event.roleFees).reduce((sum,value)=>sum.plus(value??0),new Prisma.Decimal(0)))?event.roleFees:undefined,note:input.note,kind:['contribution','prior-contribution'].includes(event.kind)?input.includedInBalance?'prior-contribution':'contribution':event.kind}));
}
export async function editPensionCell(raw:unknown){
 const input=correctionSchema.extend({role:z.enum(pensionRoles).nullable(),field:z.enum(['date','amount','commission','note']),value:z.string().max(500)}).parse(raw);
 return changeEvent(input,event=>{
  if(input.role&&!['contribution','prior-contribution'].includes(event.kind))throw Error('Choose a contribution source.');
  if(input.field==='date'||input.field==='note'){
   const patch=input.field==='date'?{day:date(input.value)}:{note:z.string().max(128).parse(input.value)};
   if(!input.role||pensionParts(event).length<2)return {...event,...patch};
   const role=input.role,parts=pensionParts(event),part=parts.find(p=>p.role===role);if(!part)throw Error('Choose a contribution source.');
   const retained={...event,[role]:'0',fee:'0',roleFees:Object.fromEntries(parts.filter(p=>p.role!==role).map(p=>[p.role,p.fee]))};
   const detached={...event,id:randomUUID(),employee:'0',avc:'0',employer:'0',[role]:part.amount,fee:part.fee,roleFees:undefined,bonusAdded:undefined,...patch};
   return [retained,detached];
  }
  const value=pensionMoney.parse(input.value);
  if(input.role){
   const fees=Object.fromEntries(pensionParts(event).map(p=>[p.role,p.fee]));
   return input.field==='amount'?{...event,[input.role]:value,fee:'0',roleFees:fees}:{...event,fee:'0',roleFees:{...fees,[input.role]:value}};
  }
  if(input.field==='commission'){if(!['withdrawal','valuation'].includes(event.kind))throw Error('Record a separate pension fee for this adjustment.');return {...event,fee:value};}
  return ['opening','valuation'].includes(event.kind)?{...event,balance:value}:{...event,amount:value};
 });
}
export async function removePensionEvent(raw:unknown){
 const input=correctionSchema.extend({role:z.enum(pensionRoles).nullable().optional()}).parse(raw);
 return changeEvent(input,event=>{
  if(!input.role)return {...event,deleted:true};
  const role=input.role,fees=Object.fromEntries(pensionParts(event).map(p=>[p.role,p.fee])),next={...event,[role]:'0',fee:'0',roleFees:{...fees,[role]:'0'}};
  return {...next,deleted:pensionRoles.every(r=>new Prisma.Decimal(next[r]).isZero())};
 });
}
export async function updatePensionPlan(raw:unknown){
 const input=common.extend({assetId:z.string().uuid(),name:z.string().trim().min(1).max(120),provider:z.string().trim().min(1).max(120),planType:irishPensionSchema.shape.planType,retirementAge:z.number().int().min(50).max(75).nullable(),expectedRevision:z.string().optional()}).parse(raw);await ownership(input.portfolioId);const userId=await currentUserId();
 await pensionTransaction(async tx=>{await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;const asset=await tx.asset.findFirstOrThrow({where:{id:input.assetId,userId,portfolioId:input.portfolioId}}),plan=readIrishPension(asset.fixedIncomeContract);if(!plan)throw Error('This pension plan needs review.');if(input.planType!==plan.planType)throw Error('The pension plan type cannot be changed.');if(input.expectedRevision!==undefined&&input.expectedRevision!==planRevision(plan))throw Error('This pension plan changed. Reopen the form.');if(await tx.asset.findFirst({where:{id:{not:asset.id},userId,portfolioId:input.portfolioId,assetType:'pension',name:{equals:input.name,mode:'insensitive'}}}))throw Error('Choose a different pension plan name.');await tx.asset.update({where:{id:asset.id,userId,portfolioId:input.portfolioId},data:{name:input.name,fixedIncomeContract:{...plan,settingsRevision:revision(),provider:input.provider,planType:input.planType,retirementAge:input.retirementAge} as Prisma.InputJsonValue}});});
}

/** Runs inside the import transaction, including checks that are deliberately rolled back. */
export async function importPensionFileRows(rows:import('../domain/transaction-file').TransactionFileRow[],details:Record<string,z.infer<typeof import('../domain/irish-pension').pensionDetailsSchema>>,bindings:Record<string,string>,replace:boolean){
 const {pensionFileKind,pensionFileIssue}=await import('../domain/pension-file'),userId=await currentUserId(),portfolioId=await currentPortfolioId(),scoped=(await getUserDb())!;
 const groups=new Map<string,typeof rows>();for(const row of rows){const bucket=groups.get(row.symbol)??[];bucket.push(row);groups.set(row.symbol,bucket);}
 const originals=await scoped.asset.findMany({where:{assetType:'pension'},select:{id:true,name:true,fixedIncomeContract:true}});
 if(replace)for(const original of originals){const plan=readIrishPension(original.fixedIncomeContract);if(!plan)throw Error('This pension plan needs review.');const changed=plan.events.filter(e=>!e.deleted).map(e=>({...e,deleted:true,revision:revision()})),first=plan.events.map(e=>e.day).sort()[0];const monthlyFx=first?await snapshotRates(first):new Map();await pensionTransaction(tx=>persistPlan(tx,userId,portfolioId,original.id,{...plan,events:[]},changed,monthlyFx));}
 for(const [symbol,group] of groups){
  for(const row of group){const error=pensionFileIssue(row);if(row.notes.length>128)throw Error(`Row ${row.row}: Use at most 128 characters for the note.`);if(error)throw Error(`Row ${row.row}: ${error}`);}
  const name=symbol.slice(8).trim(),owned=bindings[symbol]?originals.find(a=>a.id===bindings[symbol]):originals.find(a=>a.name.toLocaleLowerCase()===name.toLocaleLowerCase());
  let assetId=owned?.id;
  if(!assetId){const info=details[symbol];if(!info)throw Error('Complete the pension plan details before importing.');const first=[...group].sort((a,b)=>a.date.localeCompare(b.date))[0];const created=await createPensionRecord({portfolioId,requestId:randomUUID(),name,...info,day:first.date.slice(0,10),balance:'0'},true);assetId=created.id;}
  const events:PensionEvent[]=[];
  for(const row of group){const kind=pensionFileKind(row.side),fx=await rates(date(row.date.slice(0,10))),role=row.side.includes('Employee')?'employee':row.side.includes('AVC')?'avc':'employer';events.push(pensionEventSchema.parse({id:randomUUID(),day:row.date.slice(0,10),kind,employee:['contribution','prior-contribution'].includes(kind)&&role==='employee'?row.quantity:'0',avc:['contribution','prior-contribution'].includes(kind)&&role==='avc'?row.quantity:'0',employer:['contribution','prior-contribution'].includes(kind)&&role==='employer'?row.quantity:'0',balance:['opening','valuation'].includes(kind)?row.quantity:undefined,amount:['withdrawal','fee'].includes(kind)?row.quantity:undefined,fee:row.commission||'0',...fx,note:row.notes,revision:revision()}));}
  const first=events.map(e=>e.day).sort()[0];await ensureDatedMonth(first);const priorPlan=owned?readIrishPension(owned.fixedIncomeContract):null;const earliest=[first,...(!replace?priorPlan?.events.filter(e=>!e.deleted).map(e=>e.day)??[]:[])].sort()[0];const monthlyFx=await snapshotRates(earliest);
  await pensionTransaction(async tx=>{
   const asset=await tx.asset.findFirstOrThrow({where:{id:assetId,userId,portfolioId,assetType:'pension'}}),plan=readIrishPension(asset.fixedIncomeContract)!;
   const wasNew=!owned,oldEvents=replace||wasNew?[]:plan.events;
   const ordered=[...oldEvents,...events];if(!ordered.some(e=>e.kind==='opening'&&!e.deleted))ordered.unshift(pensionEventSchema.parse({id:randomUUID(),day:first,kind:'opening',balance:'0',employee:'0',avc:'0',employer:'0',fee:'0',...await rates(first),revision:revision(),note:''}));
   const plans=await allPlans(tx,userId);
   for(const event of events)if(event.kind==='withdrawal')checkWithdrawalAge(plan,await savedAccountProfile(tx,userId)??await fiscalProfile(tx,userId,plans,Number(event.day.slice(0,4))),event.day);
   await persistPlan(tx,userId,portfolioId,assetId!,{...plan,events:ordered},events,monthlyFx);
  });
 }
 return rows.length;
}

/** Removes only the selected owned plan; copied financial histories are independent. */
export async function removePensionPlan(raw:unknown){
 const input=z.object({portfolioId:z.string().uuid(),assetId:z.string().uuid(),expectedRevision:z.string().length(64)}).parse(raw);await ownership(input.portfolioId);const userId=await currentUserId();
 await pensionTransaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  const asset=await tx.asset.findFirstOrThrow({where:{id:input.assetId,userId,portfolioId:input.portfolioId,assetType:'pension'}}),plan=readIrishPension(asset.fixedIncomeContract);if(!plan||planRevision(plan)!==input.expectedRevision)throw Error('This pension plan changed. Reopen the form.');
  if(await tx.cashMovement.count({where:{userId,portfolioId:input.portfolioId,assetId:input.assetId}}))throw Error('Review linked cash records before changing this pension.');
  await tx.positionTransaction.deleteMany({where:{userId,portfolioId:input.portfolioId,position:{assetId:input.assetId}}});
  await tx.position.deleteMany({where:{userId,portfolioId:input.portfolioId,assetId:input.assetId}});
  await tx.asset.delete({where:{id:input.assetId,userId,portfolioId:input.portfolioId}});
 });
}
