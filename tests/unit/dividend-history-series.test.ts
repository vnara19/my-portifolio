import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dividendHistorySeries} from '@/modules/portfolio/domain/dividend-history-series';
import {dividendIncomeTotal,type DividendPayment} from '@/modules/portfolio/domain/dividends';
const payment=(day:string,amount:string,currency:DividendPayment['currency']='USD'):DividendPayment=>({kind:'DIVIDEND',day,amount,currency,fxBrl:currency==='BRL'?'1':currency==='USD'?'5':'6',usdRateBrl:'5',eurRateBrl:'6'});
test('dividend chart accumulates only actual dividends with the same captured FX as overview totals',()=>{
 const payments=[payment('2026-12-01','10'),payment('2026-12-03','60','BRL'),payment('2026-12-03','6','EUR'),{...payment('2026-12-02','999'),kind:'COUPON'},payment('2027-01-01','1000')];
 const prior=JSON.stringify(payments);
 for(const currency of ['USD','EUR','BRL'] as const){
  const rows=dividendHistorySeries(payments,'2026-12-04',currency,'all','2026-12-01');
  assert.equal(rows[0].value,0);
  assert.equal(rows.at(-1)?.value,dividendIncomeTotal(payments,'2026-12-04',currency));
  assert.equal(rows.find(row=>row.day==='2026-12-02')?.value,dividendIncomeTotal(payments,'2026-12-02',currency));
 }
 assert.equal(JSON.stringify(payments),prior);
});
test('each period resets its cumulative baseline and excludes receipts before the selected period',()=>{
 const payments=[payment('2025-12-31','100'),payment('2026-01-01','2'),payment('2026-12-01','3')];
 assert.equal(dividendHistorySeries(payments,'2026-12-17','USD','ytd','2025-01-01').at(-1)?.value,5);
 assert.equal(dividendHistorySeries(payments,'2026-12-17','USD','1m','2025-01-01').at(-1)?.value,3);
 assert.equal(dividendHistorySeries(payments,'2026-12-17','USD','all','2025-01-01').at(-1)?.value,105);
});
test('empty dividends remain a zero line, while missing conversion data remains unavailable',()=>{
 assert.ok(dividendHistorySeries([],'2026-12-17','USD','all','2026-12-01').every(row=>row.value===0));
 const missing={...payment('2026-12-02','10','BRL'),usdRateBrl:null};
 const rows=dividendHistorySeries([missing],'2026-12-03','USD','all','2026-12-01');
 assert.equal(rows.find(row=>row.day==='2026-12-01')?.value,0);
 assert.equal(rows.at(-1)?.value,null);
 assert.equal(dividendHistorySeries([missing],'2026-12-03','BRL','all','2026-12-01').at(-1)?.value,10);
});
