
/** All portfolio reads and writes are scoped to the verified user. CLI operations use an explicit runAsUser context. */
import { AsyncLocalStorage } from "node:async_hooks";

import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma";
import { requireSessionUser } from "@/modules/auth/session";


const OWNED_MODELS = new Set([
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

function scope(operation: string, args: Args, userId: string): Args {
  const scoped: Args = { ...args };
  const changes = operation === "upsert" ? args.update : ["update", "updateMany", "updateManyAndReturn"].includes(operation) ? args.data : undefined;
  if(changes && !Array.isArray(changes) && "userId" in changes && changes.userId !== userId)throw new Error("Record ownership cannot be changed.");


  if (WHERE_OPERATIONS.has(operation)) {
    scoped.where = { ...args.where, userId };
  } else if (operation === "create") {
    scoped.data = { ...args.data, userId };
  } else if (operation === "createMany" || operation === "createManyAndReturn") {
    const rows = Array.isArray(args.data) ? args.data : [args.data ?? {}];
    scoped.data = rows.map((row) => ({ ...row, userId }));
  } else if (operation === "upsert") {
    scoped.where = { ...args.where, userId };
    scoped.create = { ...args.create, userId };
  } else {
    throw new Error(`Operation ${operation} without user scope.`);
  }

  return scoped;
}

const globalForScoped = globalThis as unknown as { scopedClients?: Map<string, { base: PrismaClient; client: PrismaClient }> };
const scopedClients = (globalForScoped.scopedClients ??= new Map());


export function scopedPrisma(base: PrismaClient, userId: string): PrismaClient {
  const cached = scopedClients.get(userId);

  if (cached?.base === base) {
    return cached.client;
  }

  const client = base.$extends({
    name: "user-scope",
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          const scoped=OWNED_MODELS.has(model)?scope(operation,args as Args,userId):args;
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

  scopedClients.set(userId, { base, client });
  return client;
}

const userContext = new AsyncLocalStorage<{ userId: string; database?: PrismaClient; bulkEdit?: boolean; clock?:number; sequence?:number }>();

export function isBulkPortfolioEdit(){return userContext.getStore()?.bulkEdit===true;}

/** Reuse the same user-scoped transaction for an atomic import, including nested application edits. */
export async function inUserTransaction<T>(operation:()=>Promise<T>){
 const database=await getUserDb(),userId=await currentUserId();
 if(!database)throw new Error("Database unavailable.");
 if(userContext.getStore()?.database)throw new Error("An import is already running.");
 return database.$transaction(async tx=>{
  const facade=new Proxy(tx,{get(target,key){
   if(key==="$transaction")return (run:((client:typeof tx)=>Promise<unknown>)|Promise<unknown>[])=>typeof run==="function"?run(tx):Promise.all(run);
   const value=Reflect.get(target,key);return typeof value==="function"?value.bind(target):value;
  }});
  return userContext.run({userId,database:facade as unknown as PrismaClient,bulkEdit:true,clock:Date.now(),sequence:0},operation);
 },{maxWait:15000,timeout:120000});
}


export function runAsUser<T>(userId: string, operation: () => Promise<T>) {
  return userContext.run({ userId }, operation);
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

  return scopedPrisma(prisma, await currentUserId());
}
