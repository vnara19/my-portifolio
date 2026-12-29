
/** All portfolio reads and writes are scoped to the verified user. CLI operations use an explicit runAsUser context. */
import { cookies } from "next/headers";
import { resolvePortfolioForUser } from "./portfolio-context";
import { AsyncLocalStorage } from "node:async_hooks";

import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma";
import { requireSessionUser } from "@/modules/auth/session";


export const PORTFOLIO_MODELS = new Set(["DataImport","Institution","Account","Asset","PortfolioMonth","Position","PositionAllocation","PositionTransaction","CashBook","CashMovement","TargetPlan","AllocationTarget","ManualQuote"]);
const OWNED_MODELS = new Set([
  "Portfolio",
  "DataImport",
  "Institution",
  "Account",
  "Asset",
  "PortfolioMonth",
  "Position",
  "PositionAllocation",
  "PositionTransaction",
  "CashBook",
  "CashMovement",
  "TargetPlan",
  "AllocationTarget",
  "ManualQuote",


  "FamilyContact",
  "FamilySeries",
  "FamilyEntry",


  "IncomeMonth",
  "IncomePayslip",

  "IncomeHourRecord",

  "OvertimeMonth",
  "OvertimeDay",
  "OvertimeRule",
  "OvertimePayment",
]);

const WHERE_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
]);

type Args = { where?: object; data?: object | object[]; create?: object; update?: object };


export const SCOPED_USER = "";

export function isOwnedModel(model: string) {
  return OWNED_MODELS.has(model);
}

function scope(operation: string, args: Args, userId: string, portfolioId?:string): Args {
  const scoped: Args = { ...args };
  const ownership={userId,...(portfolioId?{portfolioId}:{})};
  const changes = operation === "upsert" ? args.update : ["update", "updateMany", "updateManyAndReturn"].includes(operation) ? args.data : undefined;
  if(changes && !Array.isArray(changes) && "portfolioId" in changes && changes.portfolioId !== portfolioId)throw new Error("Record portfolio cannot be changed.");
  if(changes && !Array.isArray(changes) && "userId" in changes && changes.userId !== userId)throw new Error("Record ownership cannot be changed.");


  if (WHERE_OPERATIONS.has(operation)) {
    scoped.where = { ...args.where, ...ownership };
  } else if (operation === "create") {
    scoped.data = { ...args.data, ...ownership };
  } else if (operation === "createMany" || operation === "createManyAndReturn") {
    const rows = Array.isArray(args.data) ? args.data : [args.data ?? {}];
    scoped.data = rows.map((row) => ({ ...row, ...ownership }));
  } else if (operation === "upsert") {
    scoped.where = { ...args.where, ...ownership };
    scoped.create = { ...args.create, ...ownership };
  } else {
    throw new Error(`Operation ${operation} without user scope.`);
  }

  return scoped;
}

const globalForScoped = globalThis as unknown as { scopedClients?: Map<string, { base: PrismaClient; client: PrismaClient }> };
const scopedClients = (globalForScoped.scopedClients ??= new Map());


export function scopedPrisma(base: PrismaClient, userId: string, portfolioId=userId): PrismaClient {
  const key=`${userId}:${portfolioId}`;
  const cached = scopedClients.get(key);

  if (cached?.base === base) {
    return cached.client;
  }

  const client = base.$extends({
    name: "user-scope",
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          const pensionWide=model==="Asset"&&userContext.getStore()?.pensionWide===true&&(args as Args).where&&"assetType" in (args as Args).where!&&((args as Args).where as {assetType?:string}).assetType==="pension";
          const scoped=OWNED_MODELS.has(model)?scope(operation,args as Args,userId,PORTFOLIO_MODELS.has(model)&&!pensionWide?portfolioId:undefined):args;
          const batch=userContext.getStore();
          if(batch?.bulkEdit&&["PositionTransaction","CashMovement"].includes(model)&&operation==="create"){
            const data=(scoped as Args).data;
            if(data&&!Array.isArray(data)&&!("createdAt" in data))(scoped as Args).data={...data,createdAt:new Date(batch.clock!+batch.sequence!++)};
          }
          return query(scoped);
        },
      },
    },
  }) as unknown as PrismaClient;

  scopedClients.set(key, { base, client });
  return client;
}

const userContext = new AsyncLocalStorage<{ userId: string; portfolioId?:string; database?: PrismaClient; bulkEdit?: boolean; clock?:number; sequence?:number; pensionWide?:boolean }>();

export function isBulkPortfolioEdit(){return userContext.getStore()?.bulkEdit===true;}

/** Reuse the same user-scoped transaction for an atomic import, including nested application edits. */
export async function inUserTransaction<T>(operation:()=>Promise<T>){
 const database=await getUserDb(),userId=await currentUserId(),portfolioId=await currentPortfolioId();
 if(!database)throw new Error("Database unavailable.");
 if(userContext.getStore()?.database)throw new Error("An import is already running.");
 return database.$transaction(async tx=>{
  const facade=new Proxy(tx,{get(target,key){
   if(key==="$transaction")return (run:((client:typeof tx)=>Promise<unknown>)|Promise<unknown>[])=>typeof run==="function"?run(tx):Promise.all(run);
   const value=Reflect.get(target,key);return typeof value==="function"?value.bind(target):value;
  }});
  return userContext.run({userId,portfolioId,database:facade as unknown as PrismaClient,bulkEdit:true,clock:Date.now(),sequence:0},operation);
 },{maxWait:15000,timeout:120000});
}


export function runAsUser<T>(userId: string, operation: () => Promise<T>, portfolioId?:string) {
  return userContext.run({ userId, portfolioId }, operation);
}


export async function currentUserId() {
  return userContext.getStore()?.userId ?? (await requireSessionUser()).id;
}


export async function getUserDb(): Promise<PrismaClient | null> {
  const active=userContext.getStore()?.database;
  if(active)return active;
  const prisma = getPrismaClient();

  if (!prisma) {
    return null;
  }

  return scopedPrisma(prisma, await currentUserId(), await currentPortfolioId());
}

export async function currentPortfolioId(){
 const context=userContext.getStore(),userId=await currentUserId();
 if(context?.portfolioId){
  const selected=await resolvePortfolioForUser(userId,context.portfolioId);
  if(selected.id!==context.portfolioId)throw Error('This portfolio is no longer available.');
  return selected.id;
 }
 let requested:string|undefined;
 if(!context){try{requested=(await cookies()).get('portfolio-id')?.value;}catch{}}
 const selected=await resolvePortfolioForUser(userId,requested);
 if(context)context.portfolioId=selected.id;
 return selected.id;
}
export async function getCurrentPortfolio(){
 const db=await getUserDb();if(!db)throw Error('Database unavailable.');
 return db.portfolio.findFirstOrThrow({where:{id:await currentPortfolioId()}});
}

/** Only Asset queries explicitly constrained to pension may share a user's fiscal profile. */
export async function withUserPensionScope<T>(run:()=>Promise<T>){
 const current=userContext.getStore();
 const context=current??{userId:await currentUserId(),portfolioId:await currentPortfolioId()};
 return userContext.run({...context,pensionWide:true},run);
}
