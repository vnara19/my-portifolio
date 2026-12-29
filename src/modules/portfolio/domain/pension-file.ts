import {Prisma} from '@/generated/prisma/browser';
import type {PensionEvent} from './irish-pension';
export const PENSION_FILE_SIDES=['Pension Opening Balance','Pension Employee','Pension AVC','Pension Employer','Pension Employee Already Included','Pension AVC Already Included','Pension Employer Already Included','Pension Valuation','Pension Withdrawal','Pension Fee'] as const;
export const pensionFileKind=(side:string):PensionEvent['kind']=>side==='Pension Opening Balance'?'opening':side==='Pension Valuation'?'valuation':side==='Pension Withdrawal'?'withdrawal':side==='Pension Fee'?'fee':side.endsWith('Already Included')?'prior-contribution':'contribution';
export function pensionFileIssue(row:{symbol:string;side:string;currency:string;quantity:string;price:string;commission:string}){
 if(!row.symbol.startsWith('PENSION:')||!row.symbol.slice(8).trim())return 'Use PENSION: followed by the plan name.';
 if(!(PENSION_FILE_SIDES as readonly string[]).includes(row.side))return 'Choose a pension movement from the example.';
 if(row.currency!=='EUR')return 'Irish pension records use EUR.';
 if(row.price!=='1')return 'Pension amounts use Qty in EUR and Fill Price 1.';
 if(!/^\d+(?:\.\d{1,2})?$/.test(row.quantity))return 'Enter a pension amount with at most two decimals.';
 const kind=pensionFileKind(row.side),amount=new Prisma.Decimal(row.quantity),fee=new Prisma.Decimal(row.commission||'0');
 if(!['opening','valuation'].includes(kind)&&amount.lte(0))return 'Enter a positive pension amount.';
 if(['opening','valuation','fee'].includes(kind)&&!fee.isZero())return 'Record this pension fee as a separate Pension Fee row.';
 if(['contribution','prior-contribution'].includes(kind)&&fee.gt(amount))return 'The pension fee cannot exceed the contribution.';
 return null;
}
