import assert from 'node:assert/strict';
import {test} from 'node:test';
import {appToasts} from '@/components/product/app-toaster';
import {runOpenCheck,getQuoteRefreshState,QUOTE_OPEN_CHECK_TIMEOUT_MS,QUOTE_OPEN_CHECK_INTERVAL_MS} from '@/components/product/quote-refresh-client';

test('opening keeps one slow request active, retains failures and clears the notice after recovery',async(t)=>{
 const originalFetch=globalThis.fetch;
 assert.equal(QUOTE_OPEN_CHECK_INTERVAL_MS,30*60_000,"Visible-page checks use the user-approved 30-minute interval.");
 let now=Date.now(),requests=0,refreshes=0;
 t.mock.method(Date,'now',()=>now);
 let shown:string|undefined,closed:string|undefined;
 t.mock.method(appToasts,'add',(options:{id?:string})=>{shown=options.id;return options.id??'notice';});
 t.mock.method(appToasts,'close',(id?:string)=>{closed=id;});
 let finish!:(response:Response)=>void;
 let timeout=0;
 t.mock.method(AbortSignal,'timeout',(ms:number)=>{timeout=ms;return new AbortController().signal;});
 globalThis.fetch=(async()=>{requests++;return new Promise<Response>(resolve=>{finish=resolve;});}) as typeof fetch;
 try {
  runOpenCheck(()=>refreshes++);
  assert.equal(getQuoteRefreshState().running,true);
  assert.equal(timeout,QUOTE_OPEN_CHECK_TIMEOUT_MS);
  assert.ok(timeout>300_000,'client must allow the route its full five-minute budget');
  now+=61_000;runOpenCheck(()=>refreshes++);
  assert.equal(requests,1);assert.equal(shown,undefined);
  finish(new Response('unavailable',{status:500}));
  await new Promise(setImmediate);
  assert.equal(shown,'quotes-unreachable');assert.equal(getQuoteRefreshState().running,false);
  now+=5*60_000;runOpenCheck(()=>refreshes++);
  assert.equal(requests,1,"The old five-minute interval must not trigger another database check.");
  now+=QUOTE_OPEN_CHECK_INTERVAL_MS;
  runOpenCheck(()=>refreshes++);
  assert.equal(requests,2);
  finish(Response.json({rollover:{state:'up-to-date',latestMonth:null},targetPlan:'disabled',summary:null,quotesChanged:true}));
  await new Promise(setImmediate);
  assert.equal(closed,'quotes-unreachable');assert.equal(refreshes,1);
  assert.equal(getQuoteRefreshState().running,false);
  const run={id:'failed-provider',status:'COMPLETED_WITH_ISSUES',quoteDate:'2026-12-10',startedAt:'2026-12-10T12:00:00Z',finishedAt:'2026-12-10T12:00:10Z',succeeded:1,failures:[{symbol:'TD:test',assets:[],provider:'tesouro',errorCode:'TIMEOUT',errorMessage:'The provider timed out.'}],errorMessage:null,repricedMonth:null};
  now+=QUOTE_OPEN_CHECK_INTERVAL_MS;runOpenCheck(()=>refreshes++);
  finish(Response.json({rollover:{state:'up-to-date',latestMonth:null},targetPlan:'disabled',summary:{generatedAt:new Date(now).toISOString(),lastUpdatedAt:new Date(now).toISOString(),lastRun:run}}));
  await new Promise(setImmediate);assert.equal(shown,'quotes-update');
  now+=QUOTE_OPEN_CHECK_INTERVAL_MS;runOpenCheck(()=>refreshes++);
  finish(Response.json({rollover:{state:'up-to-date',latestMonth:null},targetPlan:'disabled',summary:{generatedAt:new Date(now).toISOString(),lastUpdatedAt:new Date(now).toISOString(),lastRun:{...run,id:'recovered-provider',status:'COMPLETED',failures:[],succeeded:2}}}));
  await new Promise(setImmediate);assert.equal(closed,'quotes-update','a successful update must remove the obsolete provider-failure notice');
 } finally {globalThis.fetch=originalFetch;}
});
