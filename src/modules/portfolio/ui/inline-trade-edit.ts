import { Prisma } from "@/generated/prisma/browser";
import { updateTransactionAction, type EditActionResult } from "@/app/actions/edit-month";
import { correctBondPurchaseAction } from "@/app/actions/international-bonds";
import type { PositionTransactionView } from "../application/get-position-history";
import { executionPriceFromTotal, inlineTradeValues, type TradeCell } from "../domain/inline-trade";

/** Existing correction actions remain responsible for authorization, replay, FX and undo. */
export async function saveInlineTrade(original: PositionTransactionView, native: PositionTransactionView, field: TradeCell, value: string): Promise<EditActionResult> {
  const transaction={positionId:original.positionId,kind:original.kind,occurredOn:field==="date"?value:original.occurredOn,quantity:String(original.quantity),unitPriceBrl:original.unitPriceBrl===null?null:String(original.unitPriceBrl),amountBrl:String(original.amountBrl),note:original.note};
  const recorded=inlineTradeValues(original);
  if(recorded){
    const next={...recorded,[field]:value};
    if(field==="amount")next.price=executionPriceFromTotal(value,recorded.quantity,recorded.commission,original.kind==="WITHDRAWAL");
    return updateTransactionAction({monthId:original.monthId,transactionId:original.id,transaction:{...transaction,quantity:next.quantity,note:null},nativeTrade:{currency:recorded.currency,price:next.price,commission:next.commission,fxBrl:recorded.fxBrl,userNote:next.note,amountInvested:["date","note","commission"].includes(field)?recorded.amountInvested:undefined}});
  }
  if(original.bondPurchase){
    const bond=original.bondPurchase,units=new Prisma.Decimal(bond.faceAmount).div(bond.faceValuePerBond??"1000");
    return correctBondPurchaseAction({monthId:original.monthId,transactionId:original.id,date:transaction.occurredOn,units:field==="quantity"?value:units.toFixed(),totalPaid:field==="amount"?value:field==="price"?new Prisma.Decimal(value).mul(units).toDecimalPlaces(2).toFixed():field==="quantity"?new Prisma.Decimal(bond.totalPaid).mul(value).div(units).toDecimalPlaces(2).toFixed():bond.totalPaid,accruedPerBond:new Prisma.Decimal(bond.accruedInterestPaid).div(units).toFixed()});
  }
  if(field==="note")transaction.note=value;
  if(field==="amount"){
    const nativeAmount=new Prisma.Decimal(native.amountBrl);
    if(!nativeAmount.gt(0))return {ok:false,message:"The historical exchange rate for this transaction is unavailable."};
    transaction.amountBrl=new Prisma.Decimal(value).mul(original.amountBrl).div(nativeAmount).toDecimalPlaces(2).toFixed();
  }
  if(field==="quantity")transaction.quantity=value;
  if(original.fixedIncomePurchase){
    const purchase=original.fixedIncomePurchase;
    return updateTransactionAction({monthId:original.monthId,transactionId:original.id,transaction,fixedIncome:{contract:{...purchase.contract,purchaseQuantity:field==="quantity"?value:purchase.quantity??"1"},maturityDate:purchase.maturityDate}});
  }
  return updateTransactionAction({monthId:original.monthId,transactionId:original.id,transaction});
}
