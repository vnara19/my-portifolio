import {cashDecimal,type CashCurrency} from './cash-ledger';
/** Only spendable positive balances can be offered as a new conversion's source. */
export function conversionSourceCurrencies(enabled:readonly CashCurrency[],balances:readonly {currency:CashCurrency;amount:string}[]) {
 return enabled.filter(currency=>{
  const balance=balances.find(row=>row.currency===currency);
  if(!balance)return false;
  try{return cashDecimal(balance.amount).gt(0);}catch{return false;}
 });
}
