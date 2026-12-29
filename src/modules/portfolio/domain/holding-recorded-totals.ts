import { Prisma } from '@/generated/prisma/browser';
import type { GainMovement } from './portfolio-gains';

/** Recorded fees and confirmed dividends use each movement's captured historical FX. */
export function holdingRecordedTotals(movements: GainMovement[]) {
 type Decimal=InstanceType<typeof Prisma.Decimal>;
 const totals=new Map<string,{commission:Decimal|null;totalDividends:Decimal|null}>();
 for(const row of movements){
  const total=totals.get(row.holding)??{commission:new Prisma.Decimal(0),totalDividends:new Prisma.Decimal(0)};
  const rate=row.usdRate===null?null:new Prisma.Decimal(row.usdRate);
  if(row.kind==='CONTRIBUTION'||row.kind==='WITHDRAWAL'||row.recordedFee){
   if(row.commissionKnown===false||!rate?.gt(0))total.commission=null;
   else if(total.commission!==null)total.commission=total.commission.plus(new Prisma.Decimal(row.feeBrl??0).div(rate));
  }
  if(row.dividend){
   if(!rate?.gt(0))total.totalDividends=null;
   else if(total.totalDividends!==null)total.totalDividends=total.totalDividends.plus(new Prisma.Decimal(row.amountBrl).div(rate));
  }
  totals.set(row.holding,total);
 }
 return new Map([...totals].map(([key,total])=>[key,{commission:total.commission?.toNumber()??null,totalDividends:total.totalDividends?.toNumber()??null}]));
}
