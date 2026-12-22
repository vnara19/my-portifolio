import { Prisma, type CashMovement } from "@/generated/prisma/client";
import { SCOPED_USER } from "@/lib/user-db";
import { cashRate, cashReferenceRates } from "./cash";
import { readInternationalBond, internationalBondSchema, bondCostState, bondValue } from "../domain/international-bond";
import { readMonthQuoteValues } from "@/modules/quotes/application/month-quote-values";
import { lastDayOf } from "@/modules/quotes/domain/calendar";
const day = (date: Date) => date.toISOString().slice(0, 10);

/** Called under the cash lock. Income, cost recovery and cash change together. */
export async function changeCouponReceipt(tx: Prisma.TransactionClient, row: CashMovement, edit: {date:string;amount:string;note?:string} | null) {
  if (row.kind !== "COUPON" || !row.sourceTransactionId || !row.assetId || !row.accountId || !row.scheduledOn) throw new Error("This coupon is no longer available.");
  const source = await tx.positionTransaction.findFirst({where:{id:row.sourceTransactionId},include:{position:{select:{assetId:true,accountId:true}}}});
  if (!source || source.kind !== "INCOME" || !source.quantity.isZero() || source.position.assetId !== row.assetId || source.position.accountId !== row.accountId || +source.occurredOn !== +row.occurredOn || !source.amountBrl.eq(row.amount.mul(row.fxBrl).toDecimalPlaces(2))) throw new Error("This confirmed receipt must be corrected together with its cash record.");
  const asset = await tx.asset.findFirstOrThrow({where:{id:row.assetId}});
  const bond = readInternationalBond(asset.fixedIncomeContract);
  if (edit) {
    const first = await tx.positionTransaction.findFirst({where:{kind:{in:["CONTRIBUTION","OPENING"]},position:{assetId:row.assetId,accountId:row.accountId}},orderBy:{occurredOn:"asc"}});
    if (!first || edit.date < day(first.occurredOn)) throw new Error("The receipt cannot precede the investment.");
    const changedDate = edit.date !== day(row.occurredOn);
    const fx = changedDate ? await cashRate(tx,row.currency as "USD"|"EUR"|"BRL",edit.date) : row.fxBrl;
    const references = changedDate ? await cashReferenceRates(tx,edit.date) : {usdRateBrl:row.usdRateBrl,eurRateBrl:row.eurRateBrl};
    const month = await tx.portfolioMonth.findFirst({where:{referenceDate:new Date(edit.date.slice(0,7)+"-01")}});
    if (!month) throw new Error("The reporting month is unavailable.");
    let position = await tx.position.findFirst({where:{portfolioMonthId:month.id,assetId:row.assetId,accountId:row.accountId}});
    if (!position) position = await tx.position.create({data:{userId:SCOPED_USER,portfolioMonthId:month.id,assetId:row.assetId,accountId:row.accountId,quantity:0,totalBrl:0}});
    await tx.positionTransaction.update({where:{id:source.id},data:{positionId:position.id,occurredOn:new Date(edit.date),amountBrl:new Prisma.Decimal(edit.amount).mul(fx).toDecimalPlaces(2),note:`Bond coupon: ${row.currency} ${edit.amount}; Confirmed receipt for ${day(row.scheduledOn)}; FX ${fx.toFixed()} BRL/${row.currency}.`}});
    await tx.cashMovement.update({where:{id:row.id},data:{occurredOn:new Date(edit.date),amount:edit.amount,fxBrl:fx,...references,...(edit.note !== undefined ? {note:edit.note || null} : {})}});
  } else {
    await tx.cashMovement.delete({where:{id:row.id}});
    await tx.positionTransaction.delete({where:{id:source.id}});
  }
  if (bond?.valuationMode === "Cost") {
    const events = (bond.costEvents ?? []).map(event => ({...event}));
    const index = events.findIndex(event => event.date === day(row.occurredOn) && new Prisma.Decimal(event.coupon).eq(row.amount) && new Prisma.Decimal(event.redeemedFace).isZero());
    if (index < 0) throw new Error("This coupon's cost recovery could not be reconciled.");
    events.splice(index,1,...(edit ? [{date:edit.date,coupon:edit.amount,redeemedFace:"0"}] : []));
    const updated = internationalBondSchema.parse({...bond,costEvents:events.sort((a,b)=>a.date.localeCompare(b.date))});
    await tx.asset.update({where:{id:asset.id},data:{fixedIncomeContract:updated as Prisma.InputJsonValue}});
    const start = (edit && edit.date < day(row.occurredOn) ? edit.date : day(row.occurredOn)).slice(0,7)+"-01";
    const positions = await tx.position.findMany({where:{assetId:asset.id,portfolioMonth:{referenceDate:{gte:new Date(start)}}},include:{portfolioMonth:{select:{referenceDate:true}}}});
    for (const held of positions) {
      if (held.quantity.isZero()) continue;
      const on = day(new Date(Math.min(Date.now(),+lastDayOf(held.portfolioMonth.referenceDate))));
      const fx = (await readMonthQuoteValues(tx,held.portfolioMonth.referenceDate,[bond.currency])).get(bond.currency)?.valueBrl;
      if (!fx?.gt(0)) throw new Error("The bond currency exchange rate is unavailable.");
      const value = bondValue(updated,on,fx.toFixed(),bondCostState(updated,on).face.toFixed());
      await tx.position.update({where:{id:held.id},data:{totalBrl:value.totalBrl,unitPriceBrl:value.unitPriceBrl}});
    }
  }
}
