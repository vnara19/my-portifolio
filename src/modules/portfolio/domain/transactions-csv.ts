import {Prisma} from '@/generated/prisma/browser';
import {csvCell} from './positions-csv';
import {recordedTradeAmounts,recordedBondAcquisition} from './purchase-cost';
import {isAutomaticAccrualNote} from '@/lib/transaction-notes';
import { recordedCashReceiptBrl } from './cash-receipt-cost';
export const TRANSACTIONS_CSV_HEADERS=['Symbol','Side','Qty','Fill Price','Commission','Closing Time','Currency','Amount'];
export type TransactionExport={kind:string;occurredOn:Date;quantity:string;unitPriceBrl:string|null;amountBrl:string;note:string|null;transferId:string|null;asset:{name:string;ticker:string|null;quoteSymbol:string|null;baseCurrency:string;assetType:string|null};account:string};
export type ExportFx={day:string;currency:string;rate:string};
/** Export recorded events only, using purchase-time rates and exact recorded native fills when verified. */
export function transactionsCsv(rows:TransactionExport[],rates:ExportFx[],cashRows:{date:string;currency:string;side:string;amount:string}[]=[]){
 const sortedRates=[...rates].sort((a,b)=>a.day.localeCompare(b.day));
 const events=rows.filter(row=>!isAutomaticAccrualNote(row.note));
 // Historical portfolios can still contain distinct storage accounts.
 const includeAccount=new Set(events.map(row=>row.account)).size>1;
 const headers=includeAccount?[...TRANSACTIONS_CSV_HEADERS,'Account']:TRANSACTIONS_CSV_HEADERS;
 const records=events.map(row=>{
  const day=row.occurredOn.toISOString().slice(0,10),quantity=new Prisma.Decimal(row.quantity),amountBrl=new Prisma.Decimal(row.amountBrl);
  const currency=/^(?:Dividend|Bond coupon|Cash redemption): (USD|EUR|BRL) /.exec(row.note??'')?.[1]??(row.asset.assetType==='crypto'?'USD':row.asset.baseCurrency);
  if(!['USD','EUR','BRL'].includes(currency))throw new Error('Unsupported transaction currency');
  const noteRate=new RegExp(`FX (\\d+(?:\\.\\d+)?) BRL/${currency}\\.`).exec(row.note??'')?.[1];
  const dated=sortedRates.findLast(p=>p.currency===currency&&p.day<=day&&Date.parse(day)-Date.parse(p.day)<=7*86400000);
  const fx=currency==='BRL'?new Prisma.Decimal(1):noteRate?new Prisma.Decimal(noteRate):dated?new Prisma.Decimal(dated.rate):null;
  if(!fx||!fx.isFinite()||fx.lte(0))throw new Error(`Missing historical exchange rate for ${day}`);
  const unitPriceBrl=row.unitPriceBrl===null?null:new Prisma.Decimal(row.unitPriceBrl);
  const input={kind:row.kind,quantity,unitPriceBrl,amountBrl,note:row.note};
  const trade=recordedTradeAmounts(input),bond=recordedBondAcquisition(input);
  const cash=['brl-cash','usd-balance','eur-balance'].includes(row.asset.assetType??'');
  const type=row.note?.startsWith('Dividend: ')?'Dividend':row.note==='Maturity exit at recorded value; no cash balance or tax settlement'?'Automatic Maturity':row.note==='Savings automatic return'?'Accrued Interest':row.transferId?(row.kind==='WITHDRAWAL'?'Transfer Out':'Transfer In'):row.kind==='OPENING'?'Opening Balance':row.kind==='INCOME'?(quantity.gt(0)?'Capitalized Income':'Income'):cash?(row.kind==='WITHDRAWAL'?'Withdrawal':'Deposit'):row.kind==='WITHDRAWAL'?'Sell':'Buy';
  const price=cash||row.kind==='INCOME'?null:trade?.price??bond?.price??unitPriceBrl?.div(fx)??null;
  const netWithdrawal=row.kind==='WITHDRAWAL'?/^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(row.note??'')?.[1]:undefined;
  const amount=netWithdrawal?new Prisma.Decimal(netWithdrawal):trade?.amountBrl??bond?.amountBrl??recordedCashReceiptBrl(input)??amountBrl;
  // Preserve actual source execution time when the import retained one. Otherwise export only the recorded date.
  const execution=/ Imported execution ([^;]+);/.exec(row.note??'')?.[1];
  const time=execution&&Number.isFinite(Date.parse(execution))&&execution.slice(0,10)===day?execution:day;
  const record=[row.asset.quoteSymbol??row.asset.ticker??row.asset.name,type,row.quantity,price?.toFixed(),trade?trade.feeBrl.div(fx).toFixed():null,time,currency,amount.div(fx).toFixed()];
  return includeAccount?[...record,row.account]:record;
 });
 for(const row of cashRows){
  const native=new Prisma.Decimal(row.amount).abs().toFixed();
  const record=[row.currency,row.side,null,null,null,row.date,row.currency,native];
  records.push(includeAccount?[...record,'Main']:record);
 }
 if(cashRows.length)records.sort((a,b)=>String(a[5]).localeCompare(String(b[5])));
 return '\uFEFF'+[headers,...records].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
