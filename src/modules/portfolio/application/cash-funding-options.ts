import {getUserDb} from "@/lib/user-db";
import {getCashState} from "./cash";
import {getEnabledCurrencySettings} from "./currency-settings";
import {replayCash, type CashCurrency} from "../domain/cash-ledger";
import {sufficientConversionCurrencies, type CashFundingRequest} from "../domain/cash-funding-options";
/** Resolve eligibility with the failed trade response, never a delayed client fetch. */
export async function cashFundingOptions(request:Pick<CashFundingRequest,"day"|"currency"|"amount">):Promise<Pick<CashFundingRequest,"balances"|"conversionSources">> {
  try {
    const db=await getUserDb();
    if (!db) return {conversionSources:[]};
    const [state,settings,observations]=await Promise.all([
      getCashState(),getEnabledCurrencySettings(),
      db.dailyQuote.findMany({where:{symbol:{in:["USD","EUR"]},quoteDate:{lte:new Date(request.day),gte:new Date(Date.parse(request.day)-7*86400000)}},select:{symbol:true,quoteDate:true,valueBrl:true},orderBy:{quoteDate:"desc"}}),
    ]);
    if(!state)return {conversionSources:[]};
    const balances=[...replayCash(state.legs,request.day).balances].map(([currency,amount])=>({currency,amount:amount.toFixed()}));
    const rates=observations.map(row=>({currency:row.symbol as CashCurrency,day:row.quoteDate.toISOString().slice(0,10),rate:row.valueBrl.toFixed()}));
    return {balances,conversionSources:sufficientConversionCurrencies(request,balances,settings.enabled,rates)};
  } catch {return {conversionSources:[]};}
}
