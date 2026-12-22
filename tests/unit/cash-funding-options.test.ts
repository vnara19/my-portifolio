import assert from "node:assert/strict";
import test from "node:test";
import {sufficientConversionCurrencies, type FundingFx, type FundingBalance} from "@/modules/portfolio/domain/cash-funding-options";
const day="2026-12-22";
const rates:FundingFx[]=[{currency:"USD",day,rate:"5"},{currency:"EUR",day,rate:"6"}];
const enabled=["USD","EUR","BRL"] as const;
const offer=(currency:"USD"|"EUR"|"BRL",amount:string,balances:FundingBalance[],fx=rates)=>sufficientConversionCurrencies({day,currency,amount},balances,enabled,fx);
test("small foreign balances do not offer conversion for a large purchase",()=>{
 assert.deepEqual(offer("USD","6500",[{currency:"EUR",amount:"151"}]),[]);
 assert.deepEqual(offer("USD","6500",[{currency:"EUR",amount:"6000"}]),["EUR"]);
 assert.deepEqual(offer("USD","6500",[{currency:"EUR",amount:"6000"}],[{currency:"USD",day,rate:"5"},{currency:"EUR",day,rate:"5.2"}]),[]);
});
test("exact reference comparisons support all pairs without rounding or summing currencies",()=>{
 for(const source of enabled)for(const target of enabled){
  if(source===target)continue;
  const from=source==="BRL"?1:source==="USD"?5:6;
  const to=target==="BRL"?1:target==="USD"?5:6;
  assert.deepEqual(offer(target,String(100*from),[{currency:source,amount:String(100*to)}]),[source]);
  assert.deepEqual(offer(target,String(100*from),[{currency:source,amount:String(100*to-.01)}]),[]);
 }
 assert.deepEqual(offer("USD","6500",[{currency:"EUR",amount:"4000"},{currency:"BRL",amount:"8500"}]),[]);
 assert.deepEqual(offer("USD","1.00000000000000000001",[{currency:"BRL",amount:"5"}]),[]);
});
test("eligibility requires an enabled positive balance and a reliable common fixing",()=>{
 assert.deepEqual(offer("USD","1",[{currency:"USD",amount:"100"},{currency:"EUR",amount:"0"},{currency:"BRL",amount:"-1"}]),[]);
 assert.deepEqual(sufficientConversionCurrencies({day,currency:"USD",amount:"1"},[{currency:"EUR",amount:"100"}],["USD"],rates),[]);
 for(const fx of [[],[{currency:"USD",day,rate:"0"},{currency:"EUR",day,rate:"6"}],[{currency:"USD",day:"2026-12-01",rate:"5"},{currency:"EUR",day:"2026-12-01",rate:"6"}],[{currency:"USD",day,rate:"5"},{currency:"EUR",day:"2026-12-21",rate:"6"}],[{currency:"USD",day:"2026-12-23",rate:"5"},{currency:"EUR",day:"2026-12-23",rate:"6"}]] as FundingFx[][])assert.deepEqual(offer("USD","1",[{currency:"EUR",amount:"100"}],fx),[]);
});
