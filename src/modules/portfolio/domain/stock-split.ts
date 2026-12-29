import {Prisma} from '@/generated/prisma/browser';
type Decimal=InstanceType<typeof Prisma.Decimal>;
/** A zero-cash corporate action stored as a quantity-only ledger adjustment. */
export function splitTerms(note:string|null|undefined){const m=/^Stock split: (\d+(?:\.\d+)?):(\d+(?:\.\d+)?)\./.exec(note??'');return m?{numerator:m[1],denominator:m[2]}:null;}
export function splitFactor(numerator:string,denominator:string){
 if(!/^\d+(?:\.\d+)?$/.test(numerator)||!/^\d+(?:\.\d+)?$/.test(denominator))throw new Error('Enter a positive split ratio, such as 2:1.');
 const n=new Prisma.Decimal(numerator),d=new Prisma.Decimal(denominator);
 if(!n.isFinite()||!d.isFinite()||n.lte(0)||d.lte(0)||n.gt(1000000)||d.gt(1000000)||n.eq(d))throw new Error('Enter a positive split ratio different from 1:1.');
 return n.div(d);
}
export function splitEligible(assetType:string|null){return ['us-market','us-stock','us-etf','eu-market','br-market','br-stock','br-etf'].includes(assetType??'');}
export type SplitLedgerEntry={id:string;kind:string;quantity:Decimal;amountBrl:Decimal;note:string|null;occurredOn:Date};
/** Splits are effective before trades on the same day. No rounding of security fractions. */
export function replaySplitQuantities(opening:Decimal,entries:SplitLedgerEntry[]){
 let units=opening;const changes:{id:string;quantity:Decimal}[]=[];
 const sorted=[...entries].sort((a,b)=>+a.occurredOn-+b.occurredOn||Number(Boolean(splitTerms(b.note)))-Number(Boolean(splitTerms(a.note))));
 for(const row of sorted){const ratio=splitTerms(row.note);
  if(ratio){if(row.kind!=='INCOME'||!row.amountBrl.isZero()||units.lte(0))throw new Error('A split requires an existing positive holding before its date.');const next=units.mul(splitFactor(ratio.numerator,ratio.denominator)).toDecimalPlaces(12);if(next.lte(0)||!next.div(units).eq(splitFactor(ratio.numerator,ratio.denominator)))throw new Error('This ratio needs more than 12 decimal places. Record fractional-share settlement separately.');const quantity=next.minus(units);if(!quantity.eq(row.quantity))changes.push({id:row.id,quantity});units=next;}
  else units=units.plus(row.kind==='WITHDRAWAL'||row.amountBrl.lt(0)?row.quantity.neg():row.quantity);
  if(units.lt(0))throw new Error('The transaction history would leave a negative quantity.');
 }
 return {quantity:units,changes};
}
