import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPriceHistory,nativeDailyPriceHistory,portfolioQuoteHistory,type PriceHistory } from '../../src/modules/quotes/domain/price-history';
import { positionTrailingHistory } from '../../src/modules/portfolio/domain/position-trailing-history';
import type { PositionTransactionView } from '../../src/modules/portfolio/application/get-position-history';
const near=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const transaction=(day:string,kind:string,quantity:number,amount:number)=>({id:day,occurredOn:day,kind,quantity,amountBrl:amount,note:null,transferId:null,moneyUnavailable:false} as PositionTransactionView);

test('price history keeps daily observations, prefers daily data on the same day and excludes future quotes',()=>{
 const result=buildPriceHistory({symbol:'BTC',today:'2026-12-11',monthly:[{month:'2026-12',quoteDate:'2026-12-10',valueBrl:999,carriedFrom:null}],daily:[{day:'2026-12-09',valueBrl:500},{day:'2026-12-10',valueBrl:550},{day:'2026-12-11',valueBrl:600},{day:'2026-12-12',valueBrl:1000}],usdDaily:[{day:'2026-12-09',valueBrl:5},{day:'2026-12-10',valueBrl:5.5}],usdMonthly:[]});
 assert.equal(result.points.length,3);near(result.points[1].valueBrl,550);near(result.points[1].valueUsd,100);near(result.points[2].valueUsd,600/5.5);
 assert.ok(result.points.every(point=>point.source==='daily'));
 const absent=buildPriceHistory({symbol:'BTC',today:'2026-12-11',monthly:[],daily:[{day:'2026-12-01',valueBrl:500}],usdDaily:[{day:'2026-12-02',valueBrl:5}],usdMonthly:[]});
 assert.equal(absent.points[0].valueUsd,null);
});

test('exact 30-day position returns handle native USD EUR BRL FX, fees and changing quantities',()=>{
 const first=Date.parse('2026-11-11');
 const days=Array.from({length:31},(_,i)=>new Date(first+i*86400000).toISOString().slice(0,10));
 for(const currency of ['USD','EUR','BRL']){
  const rates=days.map((_,i)=>currency==='USD'?5+i*.01:currency==='EUR'?6-i*.01:1);
  const prices=days.map((day,i)=>({day,month:day.slice(0,7),t:Date.parse(day),source:'daily' as const,open:true,valueBrl:100*1.01**i/rates[i],valueUsd:null}));
  const buy=2*prices[9].valueBrl+1/rates[9],sell=3*prices[14].valueBrl-1/rates[14];
  const tx=[transaction('2026-11-01','CONTRIBUTION',10,1000/rates[0]),transaction(days[9],'CONTRIBUTION',2,buy),transaction(days[14],'WITHDRAWAL',3,sell)];
  const result=positionTrailingHistory({points:prices,carriedMonths:[]},tx,'2026-12-11',9);
  assert.equal(result.points.length,31);assert.equal(result.points[0].day,'2026-11-11');
  let units=10,factor=1;
  for(let i=1;i<31;i++){
   const oldUnits=units,inflow=i===9?buy:0,outflow=i===14?sell:0;
   if(i===9)units+=2;if(i===14)units-=3;
   factor*=(units*prices[i].valueBrl+outflow)/(oldUnits*prices[i-1].valueBrl+inflow);
  }
  near(result.percent,(factor-1)*100);near(result.points.at(-1)!.value,9*prices[30].valueBrl);
 }
});

test('sparse monthly history, missing boundaries, transfers and unreconciled holdings never invent a 1M result',()=>{
 const daily:PriceHistory={points:[{day:'2026-12-11',month:'2026-12',t:Date.parse('2026-12-11'),open:true,source:'daily',valueBrl:100,valueUsd:null}],carriedMonths:[]};
 const tx=[transaction('2026-11-01','CONTRIBUTION',1,100)];
 assert.equal(positionTrailingHistory(daily,tx,'2026-12-11',1).percent,null);
 assert.equal(positionTrailingHistory(daily,tx,'2026-12-11',2).points.length,0);
 assert.equal(positionTrailingHistory(daily,[{...tx[0],transferId:'unknown'}],'2026-12-11',1).points.length,0);
 const monthly={...daily,points:daily.points.map(point=>({...point,source:'monthly' as const}))};
 assert.equal(positionTrailingHistory(monthly,tx,'2026-12-11',1).percent,null);
});

test('Treasury per-bond prices are scaled to ledger nominal units, with no future trade leakage',()=>{
 const points=Array.from({length:31},(_,i)=>{const day=new Date(Date.parse('2026-11-11')+i*86400000).toISOString().slice(0,10);return{day,month:day.slice(0,7),t:Date.parse(day),open:true,source:'daily' as const,valueBrl:990+i/10,valueUsd:null};});
 const tx=[transaction('2026-11-01','CONTRIBUTION',10000,9900),transaction('2026-12-12','WITHDRAWAL',10000,10000)];
 const result=positionTrailingHistory({points,carriedMonths:[]},tx,'2026-12-11',10000,1000);
 near(result.points[0].value,9900);near(result.points.at(-1)!.value,9930);near(result.percent,(993/990-1)*100);
});

test('native quote histories verify USD EUR BRL identity and omit isolated inception observations',()=>{
 const points=[{day:'1990-01-01',value:1},{day:'2026-12-09',value:100},{day:'2026-12-10',value:101},{day:'2026-12-12',value:500}];
 for(const currency of ['USD','EUR','BRL']){
  const result=nativeDailyPriceHistory(points,currency,currency,'2026-12-11')!;
  assert.deepEqual(result.points.map(point=>point.valueBrl),[100,101]);
 }
 assert.equal(nativeDailyPriceHistory(points,'USD','EUR','2026-12-11'),null);
 assert.equal(nativeDailyPriceHistory(points,'GBP','GBP','2026-12-11'),null);
});

test('all quote histories begin 30 days before the first transaction, without mutating public history',()=>{
 const prices=nativeDailyPriceHistory([{day:'2016-01-01',value:1},{day:'2024-04-06',value:40},{day:'2024-04-07',value:41},{day:'2024-05-07',value:50},{day:'2024-05-08',value:51}],'USD','USD','2024-05-08')!;
 const result=portfolioQuoteHistory(prices,'2024-05-07');
 assert.deepEqual(result.points.map(point=>point.day),['2024-04-07','2024-05-07','2024-05-08']);
 assert.ok(prices.points.some(point=>point.day==='2024-04-06'));
 assert.equal(portfolioQuoteHistory(prices,'unknown').points.length,0);
});

test('every position period uses daily TWR, never balance growth caused by additional funding',()=>{
 const start=Date.parse('2025-01-01'),end=Date.parse('2026-12-11');
 const points=[];
 for(let time=start;time<=end;time+=86400000){const day=new Date(time).toISOString().slice(0,10);points.push({day,month:day.slice(0,7),t:time,open:true,source:'daily' as const,valueBrl:100,valueUsd:null});}
 const transactions=[transaction('2025-01-02','CONTRIBUTION',10,1000),transaction('2026-11-20','CONTRIBUTION',100,10000),transaction('2026-12-01','WITHDRAWAL',5,500)];
 for(const period of ['1m','3m','6m','ytd','1y','all'] as const){
  const result=positionTrailingHistory({points,carriedMonths:[]},transactions,'2026-12-11',105,1,period);
  near(result.percent,0);
 }
 const all=positionTrailingHistory({points,carriedMonths:[]},[{...transactions[0],amountBrl:1010},...transactions.slice(1)],'2026-12-11',105,1,'all');
 near(all.percent,(1000/1010-1)*100);
});
