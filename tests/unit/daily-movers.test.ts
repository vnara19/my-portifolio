import assert from "node:assert/strict";
import { test } from "node:test";
import { dailyMovers } from "@/modules/portfolio/presentation/daily-movers";
import type { MonthPosition } from "@/modules/portfolio/application/get-month-positions";
import type { HoldingAnalytics } from "@/modules/portfolio/application/get-holdings-analytics";
const position=(id:string,assetId:string,value:number,usd:number)=>({id,assetId,assetName:assetId,ticker:assetId,assetType:"eu-market",totalBrl:usd*5,totalUsd:usd,nativeValue:value,liquidated:false}) as MonthPosition;
const metric=(daily:number|null,dailyPercent:number|null)=>({daily,dailyPercent}) as HoldingAnalytics;

test("daily movers use Positions' native daily gains converted to USD",()=>{
 const rows=dailyMovers([position("a","ETF",100,110),position("b","BTC",50,50)],{a:metric(2,2),b:metric(-5,-10)},{ETF:"World ETF"});
 assert.equal(rows[0].label,"World ETF");
 assert.equal(rows[0].result,2.2);
 assert.ok(Math.abs(rows[0].percentage!-2)<1e-10);
 assert.equal(rows[0].totalValue,110);
 assert.equal(rows[1].result,-5);
});
test("daily movers aggregate accounts with a weighted denominator, including flat accounts",()=>{
 const [row]=dailyMovers([position("a","ETF",120,120),position("b","ETF",100,100)],{a:metric(20,20),b:metric(0,0)},{});
 assert.equal(row.result,20);assert.equal(row.percentage,10);assert.equal(row.totalValue,220);
});
test("unknown daily data never turns into a zero or a partial asset gain",()=>{
 assert.deepEqual(dailyMovers([position("a","ETF",100,100),position("b","ETF",100,100)],{a:metric(1,1),b:metric(null,null)},{}),[]);
 assert.deepEqual(dailyMovers([{...position("a","ETF",100,100),liquidated:true}],{a:metric(1,1)},{}),[]);
});

test('reporting daily movers retain FX-inclusive daily return instead of reconverting native P&L',()=>{
 const p=position('a','ETF',110,121);
 const m={...metric(10,10),positionMoney:{USD:{currency:'EUR',value:110,daily:1,dailyPercent:1}}} as HoldingAnalytics;
 const [row]=dailyMovers([p],{a:m},{},true);
 assert.equal(row.result,1);assert.equal(row.percentage,1);assert.equal(row.totalValue,110);
});

test('a flat account with withdrawals retains its pre-withdrawal daily denominator',()=>{
 const a={positionMoney:{USD:{currency:'BRL',value:120,daily:20,dailyPercent:20,dailyBase:100}}} as HoldingAnalytics;
 const b={positionMoney:{USD:{currency:'BRL',value:40,daily:0,dailyPercent:0,dailyBase:100}}} as HoldingAnalytics;
 const [row]=dailyMovers([position('a','ETF',120,120),position('b','ETF',40,40)],{a,b},{},true);
 assert.equal(row.result,20);assert.equal(row.percentage,10);assert.equal(row.totalValue,160);
});

test('daily quote movers exclude pension, bank accrual, cash and cost-valued bonds',()=>{
 for(const assetType of ['pension','fixed-income','savings','brl-cash','usd-balance','eur-balance'])assert.deepEqual(dailyMovers([{...position('a','x',100,100),assetType} as MonthPosition],{a:metric(1,1)},{}),[]);
 assert.deepEqual(dailyMovers([{...position('a','x',100,100),assetType:'international-bond',bondAtCost:true} as MonthPosition],{a:metric(1,1)},{}),[]);
 for(const assetType of ['treasury','international-bond','crypto','us-stock'])assert.equal(dailyMovers([{...position('a','x',100,100),assetType,bondAtCost:false} as MonthPosition],{a:metric(1,1)},{}).length,1);
});
