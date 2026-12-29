import {Prisma} from '@/generated/prisma/browser';
import {pensionLedger,pensionParts,type IrishPension} from './irish-pension';
/** Provider balance less dated external funding; the native result is never inferred from a fund quote. */
export function pensionResult(plan:IrishPension,asOf:string,currency:'EUR'|'USD'|'BRL',currentRate:string|null){
 if(currentRate===null||new Prisma.Decimal(currentRate).lte(0))return null;
 const rate=new Prisma.Decimal(currentRate),ledger=pensionLedger(plan.events.filter(e=>e.day<=asOf));
 let nativeFunding=new Prisma.Decimal(0),historicalFunding=new Prisma.Decimal(0);
 for(const {event} of ledger){
  const amount=event.kind==='opening'?new Prisma.Decimal(event.balance??0):event.kind==='contribution'?pensionParts(event).reduce((n,p)=>n.plus(p.amount),new Prisma.Decimal(0)):event.kind==='withdrawal'?new Prisma.Decimal(event.amount??0).negated():new Prisma.Decimal(0);
  const historical=currency==='EUR'?new Prisma.Decimal(1):currency==='BRL'?new Prisma.Decimal(event.fx):new Prisma.Decimal(event.fx).div(event.usdFx);
  nativeFunding=nativeFunding.plus(amount);historicalFunding=historicalFunding.plus(amount.mul(historical));
 }
 const balance=new Prisma.Decimal(ledger.at(-1)?.balance??0),native=balance.minus(nativeFunding),investment=native.mul(rate),fx=nativeFunding.mul(rate).minus(historicalFunding),total=investment.plus(fx);
 return {currency,balance:balance.toFixed(2),nativeResult:native.toFixed(2),investment:investment.toFixed(2),fx:fx.toFixed(2),total:total.toFixed(2)};
}
