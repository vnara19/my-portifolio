import {test} from 'node:test';
import assert from 'node:assert/strict';
import {databaseReads} from '../../src/lib/database-reads';

test('transaction reads never overlap and retain result order',async()=>{
 let active=0,peak=0;const order:number[]=[];
 const read=(id:number)=>async()=>{active++;peak=Math.max(peak,active);await new Promise(setImmediate);order.push(id);active--;return id;};
 assert.deepEqual(await databaseReads({},[read(1),read(2),read(3)]),[1,2,3]);
 assert.equal(peak,1);assert.deepEqual(order,[1,2,3]);
});
test('independent pooled reads remain parallel and failures are not suppressed',async()=>{
 let active=0,peak=0;
 const read=(id:number)=>async()=>{active++;peak=Math.max(peak,active);await new Promise(setImmediate);active--;return id;};
 assert.deepEqual(await databaseReads({$transaction:()=>{}},[read(1),read(2)]),[1,2]);assert.equal(peak,2);
 const calls:number[]=[];await assert.rejects(databaseReads({},[async()=>{calls.push(1);throw Error('offline');},async()=>{calls.push(2);return 2;}]),/offline/);assert.deepEqual(calls,[1]);
});
