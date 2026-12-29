import {splitTerms} from './stock-split';
import {TRANSACTION_FILE_HEADERS} from './transaction-file';
import {tradeUserNote} from './inline-trade';
import {Prisma} from '@/generated/prisma/browser';
import {csvCell} from './positions-csv';
import {recordedTradeAmounts,recordedBondAcquisition} from './purchase-cost';
import {isAutomaticAccrualNote} from '@/lib/transaction-notes';
import { recordedCashReceiptBrl } from './cash-receipt-cost';
export const TRANSACTIONS_CSV_HEADERS=[...TRANSACTION_FILE_HEADERS];
export type TransactionExport={id?:string;securityQuantity?:string|null;scheduledDate?:string|null;userNote?:string|null;kind:string;occurredOn:Date;quantity:string;unitPriceBrl:string|null;amountBrl:string;note:string|null;transferId:string|null;asset:{name:string;ticker:string|null;quoteSymbol:string|null;baseCurrency:string;assetType:string|null};account:string};
export type ExportFx={day:string;currency:string;rate:string};
/** Export recorded events only, using purchase-time rates and exact recorded native fills when verified. */
export function transactionsCsv(rows:TransactionExport[],rates:ExportFx[],cashRows:{id?:string;date:string;currency:string;side:string;amount:string;fee?:string;toCurrency?:string|null;toAmount?:string|null;feeCurrency?:string|null;note?:string|null}[]=[]){
 const sortedRates=new Map(['USD','EUR'].map(code=>[code,rates.filter(row=>row.currency===code).sort((a,b)=>a.day.localeCompare(b.day))]));
 const rateOn=(currency:string,day:string)=>{const points=sortedRates.get(currency)??[];let lo=0,hi=points.length-1,found=-1;while(lo<=hi){const middle=(lo+hi)>>>1;if(points[middle].day<=day){found=middle;lo=middle+1;}else hi=middle-1;}const point=points[found];return point&&Date.parse(day)-Date.parse(point.day)<=7*86400000?point:null;};
 const events=rows.filter(row=>!isAutomaticAccrualNote(row.note));
 // Accounts and movement identifiers make the richer format unambiguous.
 const headers=TRANSACTIONS_CSV_HEADERS;
 const records=events.map(row=>{
  const day=row.occurredOn.toISOString().slice(0,10),quantity=new Prisma.Decimal(row.quantity),amountBrl=new Prisma.Decimal(row.amountBrl);
  const currency=/^(?:Dividend|Bond coupon|Cash redemption): (USD|EUR|BRL) /.exec(row.note??'')?.[1]??(row.asset.assetType==='crypto'?'USD':row.asset.baseCurrency);
  if(!['USD','EUR','BRL'].includes(currency))throw new Error('Unsupported transaction currency');
  const noteRate=new RegExp(`FX (\\d+(?:\\.\\d+)?) BRL/${currency}\\.`).exec(row.note??'')?.[1];
  const dated=currency!=='BRL'&&!noteRate?rateOn(currency,day):null;
  const fx=currency==='BRL'?new Prisma.Decimal(1):noteRate?new Prisma.Decimal(noteRate):dated?new Prisma.Decimal(dated.rate):null;
  if(!fx||!fx.isFinite()||fx.lte(0))throw new Error(`Missing historical exchange rate for ${day}`);
  const unitPriceBrl=row.unitPriceBrl===null?null:new Prisma.Decimal(row.unitPriceBrl);
  const input={kind:row.kind,quantity,unitPriceBrl,amountBrl,note:row.note};
  const trade=recordedTradeAmounts(input),bond=recordedBondAcquisition(input);
  const cash=['brl-cash','usd-balance','eur-balance'].includes(row.asset.assetType??'');
  const split=splitTerms(row.note);
  const type=split?'Split':row.note?.startsWith('Dividend: ')?'Dividend':row.note?.startsWith('Bond coupon: ')?'Coupon':row.note?.startsWith('Cash redemption: ')?'Redemption':row.note==='Maturity exit at recorded value; no cash balance or tax settlement'?'Automatic Maturity':row.note==='Savings automatic return'?'Accrued Interest':row.transferId?(row.kind==='WITHDRAWAL'?'Transfer Out':'Transfer In'):row.kind==='OPENING'?'Opening Balance':row.kind==='INCOME'?(quantity.gt(0)?'Capitalized Income':'Income'):cash?(row.kind==='WITHDRAWAL'?'Withdrawal':'Deposit'):row.kind==='WITHDRAWAL'?'Sell':'Buy';
  const netWithdrawal=row.kind==='WITHDRAWAL'?/^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(row.note??'')?.[1]:undefined;
  const amount=netWithdrawal?new Prisma.Decimal(netWithdrawal):trade?.amountBrl??bond?.amountBrl??recordedCashReceiptBrl(input)??amountBrl;
  const exportedQuantity=split?split.numerator:['Coupon','Dividend','Redemption'].includes(type)?null:row.securityQuantity===undefined?row.quantity:row.securityQuantity;
  const units=exportedQuantity?new Prisma.Decimal(exportedQuantity):null;
  const price=split?new Prisma.Decimal(split.denominator):cash||row.kind==='INCOME'||type==='Redemption'?null:trade?.price??(row.securityQuantity!==undefined||bond?units?.gt(0)?amount.div(fx).div(units):null:unitPriceBrl?.div(fx)??(units?.gt(0)?amount.div(fx).div(units):null));
  // Preserve actual source execution time when the import retained one. Otherwise export only the recorded date.
  const execution=/ Imported execution ([^;]+);/.exec(row.note??'')?.[1];
  const time=execution&&Number.isFinite(Date.parse(execution))&&execution.slice(0,10)===day?execution:day;
  const symbol=['fixed-income','international-bond'].includes(row.asset.assetType??'')?row.asset.name:row.asset.quoteSymbol??row.asset.ticker??row.asset.name;
  const record=[symbol,type,exportedQuantity,price?.toFixed(),trade?trade.feeBrl.div(fx).toFixed():null,time,currency,amount.div(fx).toFixed()];
  return [...record,row.userNote??tradeUserNote(row.note),'','','',row.scheduledDate??/Confirmed receipt for (\d{4}-\d{2}-\d{2})/.exec(row.note??'')?.[1]??'',row.id?`investment:${row.id}`:'',row.account];
 });
 for(const row of cashRows){
  const native=new Prisma.Decimal(row.amount).abs().toFixed();
  const record=[row.currency,row.side,null,null,row.fee??null,row.date,row.currency,native,row.note??'',row.toCurrency??'',row.toAmount??'',row.feeCurrency??'','',row.id?`cash:${row.id}`:'',''];
  records.push(record);
 }
 if(cashRows.length)records.sort((a,b)=>String(a[5]).localeCompare(String(b[5])));
 return '\uFEFF'+[headers,...records].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
