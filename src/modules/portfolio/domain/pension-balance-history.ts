import {Prisma} from '@/generated/prisma/browser';
import {pensionLedger,pensionParts,type IrishPension} from './irish-pension';
/** Event-day closing balances only; no fund quotes or interpolated daily returns. */
export function pensionBalanceHistory(plan:IrishPension,asOf:string){
 const days=new Map<string,{day:string;t:number;balance:number;contribution:number;withdrawal:number;valuation:boolean}>();
 for(const row of pensionLedger(plan.events.filter(e=>e.day<=asOf))){
  const event=row.event,previous=days.get(event.day),contribution=event.kind==='contribution'?pensionParts(event).reduce((n,p)=>n.plus(p.amount),new Prisma.Decimal(0)).toNumber():0;
  days.set(event.day,{day:event.day,t:Date.parse(event.day),balance:Number(row.balance),contribution:(previous?.contribution??0)+contribution,withdrawal:(previous?.withdrawal??0)+(event.kind==='withdrawal'?Number(event.amount):0),valuation:(previous?.valuation??false)||event.kind==='valuation'});
 }
 return [...days.values()].sort((a,b)=>a.t-b.t);
}
