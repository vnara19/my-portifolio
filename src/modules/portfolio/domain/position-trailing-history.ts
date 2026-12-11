import { periodStart,type ChartPeriod } from './chart-period';
import { datedObservationLookup } from './dated-observation-lookup';
import { timeWeightedReturns, type TwrObservation } from './time-weighted-return';
import type { PriceHistory } from '@/modules/quotes/domain/price-history';
import type { PositionTransactionView } from '../application/get-position-history';

export type TrailingPositionPoint=TwrObservation & {invested:number|null};
/** One daily TWR convention for every period, using the selected scope's native-currency ledger. */
export function positionTrailingHistory(prices:PriceHistory|null,transactions:PositionTransactionView[],asOf:string,expectedQuantity:number|null,priceUnitScale=1,period:ChartPeriod='1m'){
 const empty={points:[] as TrailingPositionPoint[],percent:null as number|null};
 if(!prices||!Number.isFinite(priceUnitScale)||priceUnitScale<=0||expectedQuantity===null||!Number.isFinite(Date.parse(asOf)))return empty;
 const lookup=datedObservationLookup(prices.points.filter(point=>point.source==='daily'));

 const entries=transactions.filter(entry=>entry.occurredOn<=asOf).sort((a,b)=>a.occurredOn.localeCompare(b.occurredOn));
 if(!entries.length||entries.some(entry=>entry.transferId||entry.moneyUnavailable))return empty;
 const start=period==='all'?Date.parse(entries[0].occurredOn)-86400000:periodStart(Date.parse(asOf),period)-(period==='ytd'?86400000:0);
 let units=0,invested=0,index=0;
 let invalid=false;
 const points:TrailingPositionPoint[]=[];
 for(let time=start;time<=Date.parse(asOf);time+=86400000){
  const day=new Date(time).toISOString().slice(0,10);
  let inflow=0,outflow=0;
  while(index<entries.length&&entries[index].occurredOn<=day){
   const entry=entries[index++];
   const withdrawal=entry.kind==='WITHDRAWAL',paidIncome=entry.kind==='INCOME'&&entry.quantity===0;
   if(!Number.isFinite(entry.quantity)||!Number.isFinite(entry.amountBrl)||entry.quantity<0||entry.amountBrl<0)invalid=true;
   if(withdrawal){
    if(units<=0||entry.quantity>units+1e-8)invalid=true;
    invested=units>0?invested*(1-entry.quantity/units):0;
    units-=entry.quantity;
   }else units+=entry.quantity;
   if(!paidIncome&&entry.kind!=='INCOME'&&!withdrawal)invested+=entry.amountBrl;
   if(entry.occurredOn===day){
    if(withdrawal||paidIncome)outflow+=entry.amountBrl;
    else if(entry.kind!=='INCOME')inflow+=entry.amountBrl;
   }
  }
  const price=lookup(day);
  const value=invalid||units< -1e-8?null:Math.abs(units)<1e-8?0:price?units*price.valueBrl/priceUnitScale:null;
  points.push({day,value,invested:invalid?null:invested,flow:inflow-outflow,inflow,outflow});
 }
 if(Math.abs(units-expectedQuantity)>1e-7*Math.max(1,Math.abs(expectedQuantity)))return empty;
 // The first point is the boundary valuation, not a second application of its flows.
 const linked=timeWeightedReturns(points.map((point,index)=>index===0?{...point,flow:0,inflow:0,outflow:0}:point));
 return {points,percent:linked.at(-1)?.percent??null};
}
