import {createHash} from 'node:crypto';
import {Prisma} from '@/generated/prisma/browser';
import {pensionLedger,pensionParts,type IrishPension,type PensionRole} from '../domain/irish-pension';
export function pensionTransactionId(assetId:string,eventId:string,role=''){
 const hash=createHash('sha256').update(`${assetId}:${eventId}${role?':'+role:''}`).digest('hex');
 return `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-8${hash.slice(17,20)}-${hash.slice(20,32)}`;
}
export type PensionSourceRecord={id:string;eventId:string;day:string;revision:string;pensionKind:IrishPension['events'][number]['kind'];note:string;fx:string;role:PensionRole|null;amount:string;fee:string;kind:'OPENING'|'CONTRIBUTION'|'WITHDRAWAL'|'INCOME';quantity:string;amountBrl:string};
export function pensionSourceRecords(assetId:string,plan:IrishPension):PensionSourceRecord[]{
 return pensionLedger(plan.events).flatMap<PensionSourceRecord>(entry=>{
  const event=entry.event;
  const common={eventId:event.id,day:event.day,revision:event.revision??'',pensionKind:event.kind,note:event.note,fx:event.fx};
  if(['contribution','prior-contribution'].includes(event.kind))return pensionParts(event).map(part=>({...common,id:pensionTransactionId(assetId,event.id,part.role),role:part.role as PensionRole|null,amount:part.amount,fee:part.fee,kind:event.kind==='contribution'?'CONTRIBUTION' as const:'INCOME' as const,quantity:event.kind==='contribution'?part.net:'0',amountBrl:event.kind==='contribution'?new Prisma.Decimal(part.amount).mul(event.fx).toFixed(2):'0'}));
  return [{...common,id:pensionTransactionId(assetId,event.id),role:null as PensionRole|null,amount:event.balance??event.amount??'0',fee:event.kind==='fee'?event.amount??'0':event.fee??'0',kind:event.kind==='opening'?'OPENING' as const:event.kind==='withdrawal'?'WITHDRAWAL' as const:'INCOME' as const,quantity:event.kind==='withdrawal'?new Prisma.Decimal(entry.quantity).abs().toFixed(2):entry.quantity,amountBrl:entry.amountBrl}];
 });
}

