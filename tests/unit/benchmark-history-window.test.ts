import assert from 'node:assert/strict';
import test from 'node:test';
import {fetchYahooDailyHistory} from '../../src/modules/quotes/infrastructure/yahoo';
test('benchmark history includes a bounded pre-anniversary buffer without changing ordinary range requests',async()=>{
 const original=globalThis.fetch,requests:URL[]=[];
 globalThis.fetch=async input=>{requests.push(new URL(String(input)));return Response.json({chart:{error:null,result:[{meta:{currency:'USD',exchangeTimezoneName:'UTC'},timestamp:[Date.parse('2026-12-02T12:00:00Z')/1000],indicators:{quote:[{close:[100]}]}}]}});};
 try{
  const expected=new Date();expected.setUTCFullYear(expected.getUTCFullYear()-10);expected.setUTCDate(expected.getUTCDate()-10);
  await fetchYahooDailyHistory('^SP500TR',10,10);
  assert.equal(requests[0].searchParams.has('range'),false);assert.equal(requests[0].searchParams.get('interval'),'1d');
  assert.ok(Math.abs(Number(requests[0].searchParams.get('period1'))*1000-expected.getTime())<5000);
  await fetchYahooDailyHistory('^SP500TR',10);
  assert.equal(requests[1].searchParams.get('range'),'10y');assert.equal(requests[1].searchParams.has('period1'),false);
 }finally{globalThis.fetch=original;}
});
