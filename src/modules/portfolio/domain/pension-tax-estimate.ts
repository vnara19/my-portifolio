import {Prisma} from '@/generated/prisma/browser';
/** A displayed reference-band estimate, not the user's confirmed tax liability. */
export function estimatePensionTaxRelief(earnings:string,eligibleContribution:string,year:number,band?:string){
 const reference=band??({2026:'44000'} as Record<number,string>)[year];if(reference===undefined)return null;
 const income=new Prisma.Decimal(earnings),deduction=Prisma.Decimal.min(income,new Prisma.Decimal(eligibleContribution)),cutoff=new Prisma.Decimal(reference);
 if(income.lt(0)||deduction.lt(0)||cutoff.lt(0))return null;
 const tax=(amount:typeof income)=>Prisma.Decimal.min(amount,cutoff).mul('.2').plus(Prisma.Decimal.max(amount.minus(cutoff),0).mul('.4'));
 return {amount:tax(income).minus(tax(income.minus(deduction))).toFixed(2),standardBand:cutoff.toFixed(2),year,referenceBand:band===undefined};
}
