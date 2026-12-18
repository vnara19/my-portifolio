import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { SCOPED_USER } from "@/lib/user-db";
import { cashRate, cashReferenceRates, readCashLedger } from "./cash";
import { planCashFunding, replayCash } from "../domain/cash-ledger";
import { readInternationalBond, bondValue, bondCostState } from "../domain/international-bond";
import { cashFundingNote } from "../domain/cash-funding-note";
import { readMonthQuoteValues } from "@/modules/quotes/application/month-quote-values";
import { lastDayOf } from "@/modules/quotes/domain/calendar";
export type ConfirmedCouponCorrection = { id: string; expectedDate: string; expectedAmount: string; date: string; amount: string };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const day = (value: Date) => value.toISOString().slice(0,10);
/** One-time owner-approved history correction, called inside the portfolio edit lock.
 * Only confirmed coupons, their cost recovery and migration funding may change. */
export async function reconcileConfirmedCoupons(tx: Prisma.TransactionClient, corrections: ConfirmedCouponCorrection[]) {
  const before = await readCashLedger(tx);
  assert.ok([...replayCash(before.legs).balances.values()].every(value => value.isZero()));
  assert.equal(new Set(corrections.map(row=>row.id)).size,corrections.length);
  const couponSourceIds = new Set(before.movements.filter(row=>corrections.some(c=>c.id===row.id)).map(row=>row.sourceTransactionId));
  const originalTrades = hash(before.sources.filter(row=>!couponSourceIds.has(row.id)));
  const untouchedCash = hash(before.movements.filter(row=>!corrections.some(c=>c.id===row.id) && !row.sourceKey?.startsWith("migration:")));
  const changedAssets = new Map<string,{ oldDate:string; oldAmount:string; date:string; amount:string }[]>();
  for(const correction of corrections) {
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(correction.date) && new Date(correction.date).toISOString().slice(0,10)===correction.date && correction.date<=day(new Date()));
    const amount = new Prisma.Decimal(correction.amount); assert.ok(amount.gt(0) && amount.decimalPlaces()<=2);
    const row=before.movements.find(row=>row.id===correction.id);assert.ok(row && row.kind==="COUPON" && row.sourceTransactionId && row.assetId && row.accountId && row.currency==="USD");
    if(day(row.occurredOn)===correction.date && row.amount.eq(amount)) continue;
    assert.equal(day(row.occurredOn),correction.expectedDate);assert.ok(row.amount.eq(correction.expectedAmount));
    const source=before.sources.find(source=>source.id===row.sourceTransactionId)!;assert.ok(source && source.kind==="INCOME" && source.quantity.isZero());
    assert.equal(correction.date.slice(0,7),day(source.occurredOn).slice(0,7),"Cross-month corrections need a separate migration.");
    const fx=await cashRate(tx,"USD",correction.date),references=await cashReferenceRates(tx,correction.date);
    assert.ok(references.usdRateBrl?.gt(0) && references.eurRateBrl?.gt(0));
    await tx.positionTransaction.update({where:{id:source.id},data:{occurredOn:new Date(correction.date),amountBrl:amount.mul(fx).toDecimalPlaces(2),note:`Bond coupon: USD ${correction.amount}; Confirmed receipt for ${day(row.scheduledOn!)}; FX ${fx.toFixed()} BRL/USD.`}});
    await tx.cashMovement.update({where:{id:row.id},data:{occurredOn:new Date(correction.date),amount,fxBrl:fx,...references}});
    const changes=changedAssets.get(row.assetId)??[];changes.push({oldDate:correction.expectedDate,oldAmount:correction.expectedAmount,date:correction.date,amount:correction.amount});changedAssets.set(row.assetId,changes);
  }
  for(const [assetId,changes] of changedAssets){
    const asset=await tx.asset.findFirstOrThrow({where:{id:assetId}}),bond=readInternationalBond(asset.fixedIncomeContract);assert.ok(bond && bond.valuationMode==="Cost");
    const events=[...(bond.costEvents??[])];
    for(const correction of changes){const matches=events.filter(event=>event.date===correction.oldDate && new Prisma.Decimal(event.coupon).eq(correction.oldAmount) && new Prisma.Decimal(event.redeemedFace).isZero());assert.equal(matches.length,1);matches[0].date=correction.date;matches[0].coupon=correction.amount;}
    const updated={...bond,costEvents:events.sort((a,b)=>a.date.localeCompare(b.date))};
    await tx.asset.update({where:{id:assetId},data:{fixedIncomeContract:updated}});
    const earliest=changes.map(row=>row.oldDate<row.date?row.oldDate:row.date).sort()[0].slice(0,7)+"-01";
    const positions=await tx.position.findMany({where:{assetId,portfolioMonth:{referenceDate:{gte:new Date(earliest)}}},include:{portfolioMonth:{select:{referenceDate:true}}}});
    for(const position of positions){
      const on=day(new Date(Math.min(Date.now(),+lastDayOf(position.portfolioMonth.referenceDate))));
      const fx=(await readMonthQuoteValues(tx,position.portfolioMonth.referenceDate,[bond.currency])).get(bond.currency)?.valueBrl;assert.ok(fx && fx.gt(0));
      const value=bondValue(updated,on,fx.toFixed(),bondCostState(updated,on).face.toFixed());
      await tx.position.update({where:{id:position.id},data:{totalBrl:value.totalBrl,unitPriceBrl:value.unitPriceBrl}});
    }
  }
  const corrected=await readCashLedger(tx),migration=corrected.movements.filter(row=>row.sourceKey?.startsWith("migration:"));
  const migrationIds=new Set(migration.map(row=>`cash:${row.id}`));
  const funding=planCashFunding(corrected.legs.filter(row=>!migrationIds.has(row.id)));
  assert.ok([...funding.balances.values()].every(value=>value.isZero()),"Never invent withdrawals to force cash to zero.");
  const desired=new Map(funding.deposits.map(row=>[`migration:${row.id}`,row]));
  for(const row of migration){const target=desired.get(row.sourceKey!);if(!target)await tx.cashMovement.delete({where:{id:row.id}});else{assert.equal(day(row.occurredOn),target.day);assert.equal(row.currency,target.currency);if(!row.amount.eq(target.amount))await tx.cashMovement.update({where:{id:row.id},data:{amount:target.amount}});}}
  for(const [key,target] of desired)if(!migration.some(row=>row.sourceKey===key)){
    const original=corrected.sources.find(source=>target.id===`funding:${source.id}`);assert.ok(original && original.kind==="CONTRIBUTION");
    const references=await cashReferenceRates(tx,target.day);assert.ok(references.usdRateBrl?.gt(0)&&references.eurRateBrl?.gt(0));
    await tx.cashMovement.create({data:{userId:SCOPED_USER,kind:"DEPOSIT",sourceKey:key,occurredOn:new Date(target.day),currency:target.currency,amount:target.amount,fxBrl:await cashRate(tx,target.currency,target.day),...references,note:cashFundingNote(original.position.asset)}});
  }
  const after=await readCashLedger(tx);
  assert.equal(hash(after.sources.filter(row=>!couponSourceIds.has(row.id))),originalTrades,"Original purchases/sales must remain byte-for-byte unchanged.");
  assert.equal(hash(after.movements.filter(row=>!corrections.some(c=>c.id===row.id)&&!row.sourceKey?.startsWith("migration:"))),untouchedCash);
  assert.equal(before.sources.length,after.sources.length);assert.equal(before.movements.filter(row=>row.kind==="COUPON").length,after.movements.filter(row=>row.kind==="COUPON").length);
  assert.ok([...replayCash(after.legs).balances.values()].every(value=>value.isZero()));
  for(const correction of corrections){const receipt=after.movements.find(row=>row.id===correction.id)!;assert.equal(day(receipt.occurredOn),correction.date);assert.ok(receipt.amount.eq(correction.amount));}
  return {correctedReceipts:corrections.length,originalTradesUnchanged:true,migrationDeposits:desired.size,zeroBalances:["USD","EUR","BRL"],historicalReplayValid:true};
}
