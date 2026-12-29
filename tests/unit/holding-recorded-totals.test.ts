import assert from 'node:assert/strict';
import test from 'node:test';
import {holdingRecordedTotals} from '@/modules/portfolio/domain/holding-recorded-totals';
import type {GainMovement} from '@/modules/portfolio/domain/portfolio-gains';
const base:GainMovement={holding:'a',kind:'CONTRIBUTION',quantity:'1',amountBrl:'505',usdRate:'5',feeBrl:'5',commissionKnown:true,transferId:null};
test('recorded totals include purchase and sale fees at dated FX, and confirmed dividends only',()=>{
 const totals=holdingRecordedTotals([base,{...base,kind:'WITHDRAWAL',usdRate:'10'}, {...base,kind:'INCOME',quantity:'0',amountBrl:'50',dividend:true}, {...base,kind:'INCOME',quantity:'0',amountBrl:'200'}, {...base,holding:'b',kind:'INCOME',quantity:'0',dividend:true,usdRate:null}]);
 assert.deepEqual(totals.get('a'),{commission:1.5,totalDividends:10});
 assert.deepEqual(totals.get('b'),{commission:0,totalDividends:null});
});
test('unknown commissions stay unavailable instead of being inferred from gross payment',()=>{
 assert.equal(holdingRecordedTotals([{...base,commissionKnown:false},base]).get('a')?.commission,null);
 assert.equal(holdingRecordedTotals([{...base,usdRate:null}]).get('a')?.commission,null);
});
test('explicit pension valuation and fund fees count once without turning generic income into a fee',()=>{
 const totals=holdingRecordedTotals([{...base,kind:'INCOME',quantity:'0',amountBrl:'0',feeBrl:'12.34',usdRate:'1',recordedFee:true},{...base,kind:'INCOME',quantity:'0',amountBrl:'100',feeBrl:'999',usdRate:'1'}]);
 assert.equal(totals.get('a')?.commission,12.34);assert.equal(totals.get('a')?.totalDividends,0);
});
