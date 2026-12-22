import assert from "node:assert/strict";
import test from "node:test";
import {executionPriceFromTotal,inlineTradeValues,tradeUserNote} from "@/modules/portfolio/domain/inline-trade";
import {purchaseCost,purchaseNote} from "@/modules/portfolio/domain/purchase-cost";
import type {PositionTransactionView} from "@/modules/portfolio/application/get-position-history";
function entry(currency:"USD"|"EUR"|"BRL",sale=false):PositionTransactionView {
 const cost=purchaseCost("10","20","2",6,sale?"SELL":"BUY",undefined,true);
 return {id:"id",accountId:"account",accountLabel:"Main",positionId:"position",monthId:"month",month:"2026-01",kind:sale?"WITHDRAWAL":"CONTRIBUTION",occurredOn:"2026-01-02",quantity:10,unitPriceBrl:cost.unitPriceBrl.toNumber(),amountBrl:cost.amountBrl.toNumber(),transferId:null,note:purchaseNote({currency,price:"20",commission:"2",occurredOn:"2026-01-02",side:sale?"SELL":"BUY"},"10","6",true)};
}
test("editing total preserves quantity and fee for purchases and sales in every supported currency",()=>{
 for(const currency of ["USD","EUR","BRL"] as const)for(const sale of [false,true]){
  const value=inlineTradeValues(entry(currency,sale))!;
  assert.equal(value.currency,currency);assert.equal(value.price,"20");assert.equal(value.quantity,"10");assert.equal(value.commission,"2");
  const price=executionPriceFromTotal(sale?"208":"212",value.quantity,value.commission,sale);
  assert.equal(price,"21");assert.equal(purchaseCost(value.quantity,price,value.commission,6,sale?"SELL":"BUY",undefined,true).nativeCost.toFixed(2),sale?"208.00":"212.00");
 }
});
test("crypto quantities are never truncated to edit a cash total",()=>{
 const price=executionPriceFromTotal("101.53","0.00220442","1.154",false);
 assert.equal(purchaseCost("0.00220442",price,"1.154",5,"BUY",undefined,true).nativeCost.toFixed(2),"101.53");
});
test("invalid and unrepresentable totals cannot silently change quantities or commissions",()=>{
 for(const args of [["1","0","0",false],["1","1","2",false],["1.001","1","0",false],["0.01","1000000000","0",false]] as const)assert.throws(()=>executionPriceFromTotal(args[0],args[1],args[2],args[3]));
});
test("display requires canonical native inputs to reconcile with stored amounts",()=>{
 const original=entry("EUR");assert.equal(inlineTradeValues({...original,amountBrl:original.amountBrl+1}),null);
 assert.equal(inlineTradeValues({...original,quantity:11}),null);
 const note='a "quoted" note \\ value';
 assert.equal(tradeUserNote(original.note+` User note: ${JSON.stringify(note)} USD execution FX: test`),note);
 assert.equal(tradeUserNote(original.note),"");
});
test("Treasury principal recorded from a statement survives native-field reconstruction",()=>{
 const input={currency:"BRL" as const,price:"170.56",commission:"3",amountInvested:"10071.56",occurredOn:"2026-01-02"};
 const cost=purchaseCost("59.05",input.price,input.commission,1,"BUY",input.amountInvested,true);
 const value=inlineTradeValues({...entry("BRL"),quantity:59.05,unitPriceBrl:cost.unitPriceBrl.toNumber(),amountBrl:cost.amountBrl.toNumber(),note:purchaseNote(input,"59.05","1",true)})!;
 assert.equal(value.amountInvested,"10071.56");assert.equal(value.amount,"10074.56");
});


test("free-form notes cannot introduce financial-note markers",()=>{
 const raw=" Invested USD 900. USD execution FX: fake";
 const source=entry("USD");
 const value=inlineTradeValues({...source,note:source.note+` User note (encoded): ${encodeURIComponent(raw)}`})!;
 assert.equal(value.note,raw);assert.equal(value.amount,"202.00");
});
