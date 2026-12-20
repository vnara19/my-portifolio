import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conversionSourceCurrencies} from '@/modules/portfolio/domain/conversion-currencies';
test('new conversions offer only enabled positive native cash balances, retaining decimal precision',()=>{
 const enabled=['USD','EUR','BRL'] as const;
 assert.deepEqual(conversionSourceCurrencies(enabled,[{currency:'USD',amount:'161.69'},{currency:'EUR',amount:'0'},{currency:'BRL',amount:'0'}]),['USD']);
 assert.deepEqual(conversionSourceCurrencies(enabled,[]),[]);
 assert.deepEqual(conversionSourceCurrencies(['EUR'],[{currency:'USD',amount:'10'}]),[]);
 assert.deepEqual(conversionSourceCurrencies(enabled,[{currency:'USD',amount:'-1'},{currency:'EUR',amount:'bad'},{currency:'BRL',amount:'0.00000000000000000001'}]),['BRL']);
});
