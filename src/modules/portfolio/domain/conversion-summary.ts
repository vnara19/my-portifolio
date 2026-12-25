import { CASH_CURRENCIES, cashDecimal, type CashCurrency } from './cash-ledger';
type Conversion = { id:string; kind:string; edit:{currency:CashCurrency;amount:string;toCurrency?:CashCurrency;toAmount?:string;feeCurrency?:CashCurrency;fee?:string}|null };
/** Count each exchange once and keep principal and fees in their native currencies. */
export function conversionSummary(rows:readonly Conversion[]){
 const totals=new Map(CASH_CURRENCIES.map(currency=>[currency,{currency,sold:cashDecimal('0'),bought:cashDecimal('0'),fees:cashDecimal('0')}]));
 const seen=new Set<string>();let count=0;
 for(const row of rows){
  if(row.kind!=='EXCHANGE'||!row.edit?.toCurrency||row.edit.toAmount===undefined)continue;
  const id=row.id.replace(/:(out|in|fee)$/,'');if(seen.has(id))continue;seen.add(id);count++;
  const edit=row.edit;
  totals.get(edit.currency)!.sold=totals.get(edit.currency)!.sold.plus(edit.amount);
  totals.get(edit.toCurrency!)!.bought=totals.get(edit.toCurrency!)!.bought.plus(edit.toAmount!);
  const fee=totals.get(edit.feeCurrency??edit.currency)!;fee.fees=fee.fees.plus(edit.fee??'0');
 }
 return {count,totals:[...totals.values()].filter(row=>!row.sold.isZero()||!row.bought.isZero()||!row.fees.isZero()).map(row=>({currency:row.currency,sold:row.sold.toFixed(),bought:row.bought.toFixed(),fees:row.fees.toFixed()}))};
}
