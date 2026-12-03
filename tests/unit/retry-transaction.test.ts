import assert from 'node:assert/strict';
import test from 'node:test';
import {retryTransaction} from '../../src/lib/retry-transaction';
test('transient transaction failures retry a bounded operation without refetching input',async()=>{
 let attempts=0;const delays:number[]=[];
 const value=await retryTransaction(async()=>{if(++attempts<3)throw {code:'P2028'};return 7;},async ms=>{delays.push(ms);});
 assert.equal(value,7);assert.equal(attempts,3);assert.deepEqual(delays,[150,300]);
});
test('constraint failures never retry and persistent connection failures stop after three attempts',async()=>{
 let n=0;await assert.rejects(retryTransaction(async()=>{n++;throw Object.assign(new Error('constraint'),{code:'P2002'});},async()=>{}));assert.equal(n,1);
 n=0;await assert.rejects(retryTransaction(async()=>{n++;throw Object.assign(new Error('connection'),{code:'ECONNRESET'});},async()=>{}));assert.equal(n,3);
});
