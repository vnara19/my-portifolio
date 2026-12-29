import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {Prisma} from '@/generated/prisma/client';
import {getPrismaClient} from '@/lib/prisma';
import {currentPortfolioId,currentUserId,getCurrentPortfolio} from '@/lib/user-db';
import {getUserDb} from '@/lib/user-db';
import {readCurrencySettings} from './currency-settings';
import {validateCurrencySelection} from '../domain/currency-settings';
import {requireBenchmarkCurrency} from '../domain/benchmark';
export const portfolioNameSchema=z.string().trim().min(1).max(80);
export const newPortfolioSchema=z.object({name:portfolioNameSchema,reportingCurrency:z.enum(['USD','EUR','BRL']),enabledCurrencies:z.array(z.enum(['USD','EUR','BRL'])).min(1).max(3).refine(a=>new Set(a).size===a.length),benchmark:z.enum(['SP500','CDI','USD']),riskFreeRate:z.number().min(0).max(100).refine(n=>Math.abs(n*100-Math.round(n*100))<1e-6)}).refine(p=>p.enabledCurrencies.includes(p.reportingCurrency),'Enable the portfolio currency.');
export async function listPortfolios(){const db=getPrismaClient();if(!db)return [];return db.portfolio.findMany({where:{userId:await currentUserId()},orderBy:[{createdAt:'asc'},{id:'asc'}],select:{id:true,name:true}});}
export async function verifyPortfolio(id:string){return getPrismaClient()!.portfolio.findFirstOrThrow({where:{id:z.uuid().parse(id),userId:await currentUserId()}});}
const tables=['institution','account','asset','portfolioMonth','position','positionAllocation','positionTransaction','cashBook','cashMovement','targetPlan','allocationTarget','manualQuote','dataImport'] as const;
type CopyRow=Record<string,unknown>&{id:string};
type Delegate={findMany:(args:object)=>Promise<CopyRow[]>;createMany:(args:{data:object[]})=>Promise<unknown>};
function delegate(tx:Prisma.TransactionClient,key:string){return (tx as unknown as Record<string,Delegate>)[key];}
export async function createPortfolio(input:unknown,copyFrom?:string){
 const data=newPortfolioSchema.parse(input);requireBenchmarkCurrency(data.benchmark,data.enabledCurrencies);
 const userId=await currentUserId(),db=getPrismaClient()!;
 return db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolios'}))`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  if(await tx.portfolio.count({where:{userId}})>=2)throw Error('You can have up to two portfolios.');
  if(await tx.portfolio.findFirst({where:{userId,name:{equals:data.name,mode:'insensitive'}}}))throw Error('Choose a different portfolio name.');
  const source=copyFrom?await tx.portfolio.findFirstOrThrow({where:{id:z.uuid().parse(copyFrom),userId}}):null;
  const created=await tx.portfolio.create({data:{userId,...(source?{reportingCurrency:source.reportingCurrency,enabledCurrencies:source.enabledCurrencies,benchmark:source.benchmark,riskFreeRate:source.riskFreeRate,positionColumns:source.positionColumns??Prisma.DbNull}:data),name:data.name,mcpEnabled:false}});
  if(source){
   const records=new Map<string,CopyRow[]>(),ids=new Map<string,string>();
   for(const table of tables){const rows=await delegate(tx,table).findMany({where:{userId,portfolioId:source.id}});records.set(table,rows);for(const row of rows)ids.set(row.id,randomUUID());}
   for(const rows of records.values())for(const row of rows)if(typeof row.transferId==='string'&&!ids.has(row.transferId))ids.set(row.transferId,randomUUID());
   for(const table of tables){
    const rows=records.get(table)!;if(!rows.length)continue;
    await delegate(tx,table).createMany({data:rows.map(row=>{
     const next:Record<string,unknown>={...row,id:ids.get(row.id),portfolioId:created.id};
     for(const key of ['institutionId','portfolioMonthId','accountId','assetId','positionId','planId','sourceTransactionId','transferId'])if(typeof next[key]==='string'){
      const mapped=ids.get(next[key] as string);if(!mapped)throw Error('The portfolio contains an unresolved reference.');next[key]=mapped;
     }
     if(typeof next.sourceKey==='string')next.sourceKey=next.sourceKey.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi,id=>ids.get(id)??id);
     if(table==='asset'&&next.fixedIncomeContract===null)next.fixedIncomeContract=Prisma.DbNull;
     return next;
    })});
   }
  }else await tx.cashBook.create({data:{userId,portfolioId:created.id}});
  return {id:created.id,name:created.name};
 },{maxWait:15000,timeout:120000});
}
export async function renamePortfolio(name:unknown){
 const value=portfolioNameSchema.parse(name),userId=await currentUserId(),id=await currentPortfolioId(),db=getPrismaClient()!;
 await db.$transaction(async tx=>{await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolios'}))`;
 if(await tx.portfolio.findFirst({where:{userId,id:{not:id},name:{equals:value,mode:'insensitive'}}}))throw Error('Choose a different portfolio name.');
 await tx.portfolio.update({where:{id,userId},data:{name:value}});});
}
export async function deletePortfolio(id:string,confirmation:string){
 const userId=await currentUserId(),db=getPrismaClient()!;
 return db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolios'}))`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  const owned=await tx.portfolio.findMany({where:{userId},orderBy:{createdAt:'asc'}}),target=owned.find(p=>p.id===id);
  if(!target||target.name!==confirmation)throw Error('Enter the portfolio name to confirm deletion.');
  if(owned.length<2)throw Error('Keep at least one portfolio.');
  const financial=await tx.user.findUniqueOrThrow({where:{id:userId},select:{financialCurrency:true}});
  if(financial.financialCurrency&&!owned.some(p=>p.id!==id&&p.enabledCurrencies.includes(financial.financialCurrency!)))throw Error('Change your income currency in Account Settings before deleting this portfolio.');
  // Revocation and deletion are atomic. A copied portfolio never inherits grants.
  await tx.oauthConsent.deleteMany({where:{userId,referenceId:id}});
  await tx.oauthAccessToken.updateMany({where:{userId,referenceId:id},data:{revoked:new Date()}});
  await tx.oauthRefreshToken.updateMany({where:{userId,referenceId:id},data:{revoked:new Date()}});
  await tx.portfolio.delete({where:{id,userId}});
  return owned.find(p=>p.id!==id)!.id;
 },{maxWait:15000,timeout:120000});
}
export async function portfolioCopyDefaults(name:string){const p=await getCurrentPortfolio();return {name,reportingCurrency:p.reportingCurrency,enabledCurrencies:p.enabledCurrencies,benchmark:p.benchmark,riskFreeRate:Number(p.riskFreeRate)};}

/** Validate and save the complete edit as one transaction, without partial settings. */
export async function updatePortfolio(input:unknown,expectedId?:string){
 const data=newPortfolioSchema.parse(input);requireBenchmarkCurrency(data.benchmark,data.enabledCurrencies);
 const userId=await currentUserId(),id=await currentPortfolioId(),db=(await getUserDb())!;
 if(expectedId&&expectedId!==id)throw Error('The portfolio changed. Reopen the editor.');
 await db.$transaction(async tx=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolios'}))`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}),hashtext(${'portfolio-edits'}))`;
  if(await tx.portfolio.findFirst({where:{userId,id:{not:id},name:{equals:data.name,mode:'insensitive'}}}))throw Error('Choose a different portfolio name.');
  const usage=await readCurrencySettings(tx,userId,data.reportingCurrency);
  validateCurrencySelection(data.enabledCurrencies,usage.locked);
  await tx.portfolio.update({where:{id,userId},data});
 },{maxWait:15000,timeout:60000});
}
