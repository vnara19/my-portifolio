import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createMonthReturnCache} from '@/components/product/month-return-cache';

test('loading navigation can retain returns without leaking another account or currency',()=>{
 const cache=createMonthReturnCache();
 cache.write('owner:USD',{'2026-10':2,'2026-11':-1});
 assert.deepEqual(cache.read('owner:USD'),{'2026-10':2,'2026-11':-1});
 assert.equal(cache.read('other:USD'),null);
 assert.equal(cache.read('owner:BRL'),null);
 cache.write('owner:BRL',{'2026-11':3});
 assert.equal(cache.read('owner:USD')!['2026-11'],-1);
 assert.equal(cache.read('owner:BRL')!['2026-11'],3);
});
test('new unavailable and zero returns replace the old colors; identical data does not loop notifications',()=>{
 const cache=createMonthReturnCache();let updates=0;
 const unsubscribe=cache.subscribe(()=>updates++);
 cache.write('owner:EUR',{'2026-11':5});
 cache.write('owner:EUR',{'2026-11':null,'2026-12':0});
 const loaded=cache.read('owner:EUR');
 cache.write('owner:EUR',{'2026-11':null,'2026-12':0});
 assert.equal(cache.read('owner:EUR'),loaded);
 assert.equal(loaded!['2026-11'],null);assert.equal(loaded!['2026-12'],0);
 assert.equal(updates,2);unsubscribe();
});
test('snapshots are copied and bounded rather than retaining unbounded account history',()=>{
 const cache=createMonthReturnCache(2),data={'2026-11':1};
 cache.write('one:USD',data);data['2026-11']=9;
 assert.equal(cache.read('one:USD')!['2026-11'],1);
 cache.write('two:EUR',{});cache.write('three:BRL',{});
 assert.equal(cache.read('one:USD'),null);
 assert.deepEqual(cache.read('three:BRL'),{});
});
