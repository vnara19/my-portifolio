/** Explicit owner-provided future estimates only. Never confirms or rewrites income. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile,chmod} from 'node:fs/promises';
import {z} from 'zod';
import {getPrismaClient} from '../src/lib/prisma';
import {getUserDb,runAsUser} from '../src/lib/user-db';
import {internationalBondSchema} from '../src/modules/portfolio/domain/international-bond';
import {readCashLedger} from '../src/modules/portfolio/application/cash';
import {pendingCashReceipts} from '../src/modules/portfolio/application/cash-receipts';
import {exportBackup} from '../src/modules/backup/application/backup';
const planSchema=z.array(z.object({identifier:z.string(),maturity:z.string(),payments:z.array(z.object({date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),amount:z.string().regex(/^\d+(?:\.\d{1,2})?$/)})).min(1)})).min(1);
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function main(){
 const host=new URL(process.env.DATABASE_URL!).hostname.replace('-pooler.','.');
 assert.equal(host,'ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech');
 assert.notEqual(process.env.NODE_ENV,'production');
 const plan=planSchema.parse(JSON.parse(await readFile(process.argv[2],'utf8'))),base=getPrismaClient()!;
 try {
  const users=await base.user.findMany({take:2,select:{id:true}});assert.equal(users.length,1);
  await runAsUser(users[0].id,async()=>{
   const db=(await getUserDb())!,before=await readCashLedger(db),beforeHash=hash(before);
   const changes: { id: string; prior: string; contract: z.infer<typeof internationalBondSchema> }[] = [];
   for(const entry of plan){
    const candidates=await db.asset.findMany({where:{assetType:'international-bond',maturityDate:new Date(entry.maturity)}});
    const asset=candidates.find(row=>internationalBondSchema.parse(row.fixedIncomeContract).identifier===entry.identifier);assert.ok(asset);
    const bond=internationalBondSchema.parse(asset.fixedIncomeContract);assert.ok(bond.fixedCoupon);assert.equal(bond.currency,'USD');
    assert.ok(entry.payments.every(row=>row.date>new Date().toISOString().slice(0,10)&&row.date<=entry.maturity));
    const {Prisma}=await import('../src/generated/prisma/client');
    const paymentSchedule=entry.payments.map(row=>({date:row.date,amountPer1000:new Prisma.Decimal(row.amount).mul(1000).div(bond.faceAmount).toFixed()}));
    const contract=internationalBondSchema.parse({...bond,fixedCoupon:{...bond.fixedCoupon,paymentSchedule}});
    changes.push({id:asset.id,prior:hash(asset.fixedIncomeContract),contract});
   }
   if(!process.argv.includes('--apply')){console.log(JSON.stringify({dryRun:true,changes:changes.map(row=>({identifier:row.contract.identifier,payments:row.contract.fixedCoupon?.paymentSchedule}))}));return;}
   await mkdir('backups',{recursive:true,mode:0o700});
   const backup=`backups/before-broker-coupon-estimates-${Date.now()}.json`;
   await writeFile(backup,JSON.stringify(await exportBackup()),{mode:0o600});await chmod(backup,0o600);
   await db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${users[0].id}),hashtext(${'portfolio-edits'}))`;
    for(const row of changes){const current=await tx.asset.findFirstOrThrow({where:{id:row.id}});assert.equal(hash(current.fixedIncomeContract),row.prior);await tx.asset.update({where:{id:row.id},data:{fixedIncomeContract:row.contract}});}
    assert.equal(hash(await readCashLedger(tx)),beforeHash,'Financial history and balances must remain identical.');
    const pending=await pendingCashReceipts(tx,new Date().toISOString().slice(0,10));
    assert.ok(!pending.some(row=>changes.some(change=>change.id===row.assetId)&&row.kind==='COUPON'),'Incorrect old anchors must no longer create due coupons.');
   },{timeout:60000});
   console.log(JSON.stringify({applied:true,updatedContracts:changes.length,financialHistoryUnchanged:true,pastReceiptsChanged:0}));
  });
 }finally{await base.$disconnect();}
}
main().catch(()=>{console.error('Broker estimate update failed. Inspect the dry run; no partial contract update is committed.');process.exitCode=1;});
