import test from 'node:test';
import assert from 'node:assert/strict';
import {conversionSummary} from '../../src/modules/portfolio/domain/conversion-summary';
const edit={currency:'USD' as const,amount:'100.10',toCurrency:'EUR' as const,toAmount:'90.03',feeCurrency:'USD' as const,fee:'0.25'};
test('exchange summary deduplicates native legs and never nets unlike currencies',()=>{
 const result=conversionSummary(['out','in','fee'].map(suffix=>({id:`cash:one:${suffix}`,kind:'EXCHANGE',edit})));
 assert.equal(result.count,1);assert.deepEqual(result.totals,[{currency:'USD',sold:'100.1',bought:'0',fees:'0.25'},{currency:'EUR',sold:'0',bought:'90.03',fees:'0'}]);
});
test('separate fee currency and repeated conversions preserve exact native sums',()=>{
 const result=conversionSummary([{id:'first:out',kind:'EXCHANGE',edit},{id:'second:out',kind:'EXCHANGE',edit:{...edit,feeCurrency:'BRL',fee:'1.01'}},{id:'deposit',kind:'DEPOSIT',edit:null}]);
 assert.equal(result.count,2);assert.deepEqual(result.totals,[{currency:'USD',sold:'200.2',bought:'0',fees:'0.25'},{currency:'EUR',sold:'0',bought:'180.06',fees:'0'},{currency:'BRL',sold:'0',bought:'0',fees:'1.01'}]);
});
test('empty or unlinked conversion records do not invent amounts',()=>{assert.deepEqual(conversionSummary([{id:'x',kind:'EXCHANGE',edit:null}]),{count:0,totals:[]});});
