/** Owner-supplied historical broker credits. Development only, dry run by default. */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {z} from 'zod';
import {getPrismaClient} from '../src/lib/prisma';
import {getUserDb,runAsUser} from '../src/lib/user-db';
import {readInternationalBond} from '../src/modules/portfolio/domain/international-bond';
import {reconcileConfirmedCoupons,type ConfirmedCouponCorrection} from '../src/modules/portfolio/application/reconcile-confirmed-coupons';
import {exportBackup} from '../src/modules/backup/application/backup';
import {fetchReferenceFxLatest} from '../src/modules/quotes/infrastructure/frankfurter';
const schema=z.array(z.object({identifier:z.string(),oldDate:z.string(),oldAmount:z.string(),date:z.string(),amount:z.string()})).length(5);
async function main(){
 assert.notEqual(process.env.NODE_ENV,'production');
 assert.equal(new URL(process.env.DATABASE_URL!).hostname.replace('-pooler.','.'),'ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech');
 const plan=schema.parse(JSON.parse(await readFile(process.argv[2],'utf8'))),base=getPrismaClient()!;
 try {
  const users=await base.user.findMany({take:2,select:{id:true}});assert.equal(users.length,1);
  await runAsUser(users[0].id,async()=>{
   const db=(await getUserDb())!,assets=await db.asset.findMany({where:{assetType:'international-bond'}});
   const corrections: ConfirmedCouponCorrection[] = [];
   for(const entry of plan){
    const asset=assets.find(asset=>readInternationalBond(asset.fixedIncomeContract)?.identifier===entry.identifier);assert.ok(asset);
    const matches=await db.cashMovement.findMany({where:{assetId:asset.id,kind:'COUPON',occurredOn:{in:[new Date(entry.oldDate),new Date(entry.date)]}}});assert.equal(matches.length,1);
    corrections.push({id:matches[0].id,expectedDate:entry.oldDate,expectedAmount:entry.oldAmount,date:entry.date,amount:entry.amount});
   }
   const backup=await exportBackup();assert.ok(backup);await mkdir('backups',{recursive:true,mode:0o700});
   await writeFile(`backups/before-coupon-correction-${Date.now()}.json`,JSON.stringify(backup),{mode:0o600,flag:'wx'});
   // Dated public FX observations are shared quote data, never personal financial writes.
   for(const date of new Set(plan.map(row=>row.date)))for(const currency of ['USD','EUR'] as const){
    const known=await db.dailyQuote.findFirst({where:{symbol:currency,quoteDate:new Date(date),valueBrl:{gt:0}},select:{id:true}});if(known)continue;
    const point=await fetchReferenceFxLatest(currency,date);
    await db.dailyQuote.createMany({data:[{symbol:currency,quoteDate:new Date(point.day),instrumentType:'FIAT',baseCurrency:currency,valueBrl:point.value,provider:'frankfurter-ecb',fetchedAt:new Date()}],skipDuplicates:true});
   }
   const result=await db.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${users[0].id}),hashtext(${'portfolio-edits'}))`;
    const outcome=await reconcileConfirmedCoupons(tx,corrections);
    if(!process.argv.includes('--apply'))throw new Error(`DRY_RUN:${JSON.stringify(outcome)}`);
    return outcome;
   },{timeout:180000,maxWait:10000});
   console.log(JSON.stringify({committed:true,...result}));
  });
 }finally{await base.$disconnect();}
}
main().catch(error=>{const message=error instanceof Error?error.message:'';if(message.startsWith('DRY_RUN:'))console.log(message.slice(8));else{console.error('Coupon correction rolled back. No partial financial changes were saved.');console.error(message.replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'));process.exitCode=1;}});
