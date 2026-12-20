/** Owner-provided broker coupon dates. Development only, dry run by default.
 * Preserve historical entitlements and all financial records; future amounts stay unknown.
 */
import 'dotenv/config';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {z} from 'zod';
import {getPrismaClient} from '../src/lib/prisma';
import {getUserDb,runAsUser} from '../src/lib/user-db';
import {internationalBondSchema,bondDay,scheduledBondCoupons} from '../src/modules/portfolio/domain/international-bond';
import {readCashLedger} from '../src/modules/portfolio/application/cash';
import {pendingCashReceipts} from '../src/modules/portfolio/application/cash-receipts';
const planSchema=z.array(z.object({identifier:z.string(),maturity:bondDay,annualRate:z.string(),frequency:z.literal(2),firstCouponDate:bondDay,interestStartDate:bondDay,nextCouponDate:bondDay})).min(1);
const hash=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function main(){
 assert.notEqual(process.env.NODE_ENV,'production');
 assert.equal(new URL(process.env.DATABASE_URL!).hostname.replace('-pooler.','.'),'ep-polished-surf-b6kte70u.c-2.sa-east-1.aws.neon.tech');
 const plan=planSchema.parse(JSON.parse(await readFile(process.argv[2],'utf8')));
 assert.equal(new Set(plan.map(row=>row.identifier)).size,plan.length);
 const base=getPrismaClient()!,today=new Date().toISOString().slice(0,10);
 try{
 const owners=await base.user.findMany({where:{months:{some:{positions:{some:{}}}}},select:{id:true},take:2});assert.equal(owners.length,1);
 await runAsUser(owners[0].id,async()=>{
 const db=(await getUserDb())!;
 const result=await db.$transaction(async tx=>{
 await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${owners[0].id}),hashtext(${'portfolio-edits'}))`;
 const before=await readCashLedger(tx),fingerprint=hash(before),pendingBefore=hash(await pendingCashReceipts(tx,today));
 const assets=await tx.asset.findMany({where:{assetType:'international-bond'}}),changes=[];
 for(const row of plan){
  const matches=assets.filter(asset=>internationalBondSchema.parse(asset.fixedIncomeContract).identifier===row.identifier);assert.equal(matches.length,1);
  const asset=matches[0],bond=internationalBondSchema.parse(asset.fixedIncomeContract);assert.ok(bond.fixedCoupon);
  assert.equal(bond.maturityDate,row.maturity);assert.equal(bond.fixedCoupon.annualRate,row.annualRate);assert.equal(bond.fixedCoupon.frequency,row.frequency);
  assert.ok(row.interestStartDate<row.firstCouponDate&&row.interestStartDate<=bond.settlementDate&&row.nextCouponDate>today);
  const {paymentSchedule:priorSchedule,...regular}=bond.fixedCoupon;
  const terms={...regular,anchorDate:row.firstCouponDate,accrualStartDate:row.interestStartDate};
  const future=scheduledBondCoupons(terms,today,row.maturity,bond.faceAmount);
  assert.equal(future[0]?.date,row.nextCouponDate,'Broker next date must match the generated nominal cycle.');
  // Retain original entitlement dates/amounts, including a due but unconfirmed payment.
  const past=(priorSchedule??[]).filter(payment=>payment.date<=today);
  for(const receipt of before.movements.filter(m=>m.assetId===asset.id&&m.kind==='COUPON'))assert.ok(past.some(payment=>payment.date===receipt.scheduledOn?.toISOString().slice(0,10)));
  const contract=internationalBondSchema.parse({...bond,fixedCoupon:{...terms,paymentSchedule:[...past,...future.map(payment=>({date:payment.date,amountPer1000:null}))]}});
  changes.push({id:asset.id,prior:asset.fixedIncomeContract,contract});
  await tx.asset.update({where:{id:asset.id},data:{fixedIncomeContract:contract}});
 }
 assert.equal(hash(await readCashLedger(tx)),fingerprint,'Trades, cash and confirmed receipts must remain byte-for-byte unchanged.');
 assert.equal(hash(await pendingCashReceipts(tx,today)),pendingBefore,'Existing pending receipts must remain unchanged.');
 const outcome={contracts:changes.length,financialHistoryUnchanged:true,pendingReceiptsUnchanged:true,nextPayments:plan.map(row=>({identifier:row.identifier,date:row.nextCouponDate,amount:null}))};
 if(!process.argv.includes('--apply'))throw Error('DRY_RUN:'+JSON.stringify(outcome));
 await mkdir('backups',{recursive:true,mode:0o700});
 await writeFile(`backups/before-verified-coupon-calendar-${Date.now()}.json`,JSON.stringify(changes.map(row=>({id:row.id,contract:row.prior}))),{mode:0o600,flag:'wx'});
 return outcome;
 },{timeout:120000,maxWait:10000});
 console.log(JSON.stringify({committed:true,...result}));
 });
 }finally{await base.$disconnect();}
}
main().catch(error=>{const message=error instanceof Error?error.message:'Calendar update failed.';if(message.startsWith('DRY_RUN:'))console.log(message.slice(8));else{console.error('Coupon calendar update rolled back.');console.error(message.replace(/postgres(?:ql)?:\/\/\S+/g,'[redacted]'));process.exitCode=1;}});
