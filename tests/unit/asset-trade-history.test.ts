import assert from "node:assert/strict";
import test from "node:test";
import {assetTradeTransactions} from "@/modules/portfolio/domain/transaction-groups";
test("expanded histories isolate asset and account and exclude income, linked redemptions and automatic exits",()=>{
 const row={id:"buy",assetId:"fund",accountId:"account",kind:"CONTRIBUTION",automatic:false,note:null as string|null};
 const entries=[row,{...row,id:"sell",kind:"WITHDRAWAL"},{...row,id:"other-account",accountId:"other"},{...row,id:"other-asset",assetId:"other"},{...row,id:"coupon",kind:"INCOME"},{...row,id:"opening",kind:"OPENING"},{...row,id:"automatic",automatic:true},{...row,id:"receipt",kind:"WITHDRAWAL"},{...row,id:"redemption",kind:"WITHDRAWAL",note:"Cash redemption: USD 100; Confirmed receipt"}];
 assert.deepEqual(assetTradeTransactions(entries,"fund","account",new Set(["receipt"])).map(entry=>entry.id),["buy","sell"]);
 assert.deepEqual(assetTradeTransactions(entries,"fund","other").map(entry=>entry.id),["other-account"]);
});
