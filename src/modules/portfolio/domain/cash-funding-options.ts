import {cashDecimal, type CashCurrency} from "./cash-ledger";
export type FundingBalance = {currency:CashCurrency;amount:string};
export type FundingFx = {currency:CashCurrency;day:string;rate:string};
export type CashFundingRequest = {day:string;currency:CashCurrency;amount:string;balances?:FundingBalance[];conversionSources?:CashCurrency[]};
/** Reference FX is indicative. Do not combine different fixings or sum currencies.
 * Execution amounts and fees still require the user's explicit confirmation. */
export function sufficientConversionCurrencies(request:Pick<CashFundingRequest,"day"|"currency"|"amount">, balances:readonly FundingBalance[], enabled:readonly CashCurrency[], observations:readonly FundingFx[]):CashCurrency[] {
  if (!enabled.includes(request.currency)) return [];
  const recent = observations.filter(row => row.day <= request.day && Date.parse(request.day)-Date.parse(row.day) <= 7*86400000).sort((a,b)=>b.day.localeCompare(a.day));
  return balances.filter(balance=>{
    if (balance.currency === request.currency || !enabled.includes(balance.currency)) return false;
    try {
      const available=cashDecimal(balance.amount), required=cashDecimal(request.amount);
      if (available.lte(0) || required.lte(0)) return false;
      const foreign=[balance.currency,request.currency].filter(code=>code!=="BRL");
      const fixing=recent.find(row=>foreign.every(code=>recent.some(point=>point.currency===code&&point.day===row.day)))?.day;
      if (!fixing) return false;
      const rate=(code:CashCurrency)=>code==="BRL" ? cashDecimal("1") : cashDecimal(recent.find(row=>row.currency===code&&row.day===fixing)!.rate);
      const from=rate(balance.currency),to=rate(request.currency);
      return from.gt(0)&&to.gt(0)&&available.mul(from).gte(required.mul(to));
    } catch {return false;}
  }).map(row=>row.currency);
}
