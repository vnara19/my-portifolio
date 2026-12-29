import {csvCell} from './positions-csv';
import {pensionParts,type IrishPension} from './irish-pension';
/** Readable audit rows; tax profiles and plan contracts remain in the full backup. */
export function pensionCsvRows(name:string,plan:IrishPension){
 return plan.events.filter(e=>!e.deleted).flatMap(event=>{
  const row=(side:string,amount:string,fee='0')=>[`PENSION:${name}`,side,amount,'1',fee,event.day,event.note].map(csvCell).join(',');
  if(event.kind==='opening')return [row('Pension Opening Balance',event.balance!)];
  if(event.kind==='valuation')return [row('Pension Valuation',event.balance!,event.fee)];
  if(event.kind==='withdrawal')return [row('Pension Withdrawal',event.amount!,event.fee)];
  if(event.kind==='fee')return [row('Pension Fee',event.amount!)];
  return pensionParts(event).map(part=>row(`Pension ${part.role==='avc'?'AVC':part.role==='employee'?'Employee':'Employer'}${event.kind==='prior-contribution'?' Already Included':''}`,part.amount,part.fee));
 }).join('\r\n');
}
