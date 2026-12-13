import test from "node:test";
import assert from "node:assert/strict";
import { isQuoteDue, backoffUntil } from "../../src/modules/quotes/domain/quote-sync";

const lastSuccessAt = new Date("2026-11-01T12:00:00Z");
const at = (minutes:number) => new Date(lastSuccessAt.getTime()+minutes*60_000);
test("market prices become due at five minutes while daily reference FX is rechecked at fifteen minutes", () => {
  for (const instrumentType of ["CRIPTO","EU_ETF","ETF","ACAO","TESOURO"]) {
    const state = {instrumentType,lastSuccessAt,nextAttemptAt:null};
    assert.equal(isQuoteDue(state,at(4.99)),false);
    assert.equal(isQuoteDue(state,at(5)),true);
  }
  const fiat = {instrumentType:"FIAT",lastSuccessAt,nextAttemptAt:null};
  assert.equal(isQuoteDue(fiat,at(14.99)),false);
  assert.equal(isQuoteDue(fiat,at(15)),true);
});
test("faster polling preserves provider failure backoff and immediate initial fetch", () => {
  assert.equal(isQuoteDue({lastSuccessAt:null,nextAttemptAt:null},at(0)),true);
  const nextAttemptAt=backoffUntil(lastSuccessAt,1);
  assert.equal(isQuoteDue({lastSuccessAt,nextAttemptAt},at(4.99)),false);
  assert.equal(isQuoteDue({lastSuccessAt,nextAttemptAt},nextAttemptAt),true);
});

test('transient failures retry at five minutes and repeated failures are capped',()=>{
 for(const code of ['TIMEOUT','NETWORK_ERROR','HTTP_ERROR','INVALID_RESPONSE']){
  assert.equal(+backoffUntil(lastSuccessAt,1,code),+at(5));
  assert.equal(+backoffUntil(lastSuccessAt,2,code),+at(10));
  assert.equal(+backoffUntil(lastSuccessAt,10000,code),+at(30));
 }
 assert.equal(+backoffUntil(lastSuccessAt,1,'RATE_LIMITED'),+at(15));
 assert.equal(+backoffUntil(lastSuccessAt,10000,'RATE_LIMITED'),+at(60));
 assert.equal(+backoffUntil(lastSuccessAt,1,'REGION_BLOCKED'),+at(60));
 assert.equal(+backoffUntil(lastSuccessAt,10000,'NOT_FOUND'),+at(360));
});
test('legacy persisted retry dates no longer delay temporary failures for an hour',()=>{
 const state={lastSuccessAt:null,nextAttemptAt:at(60),lastAttemptAt:lastSuccessAt,failureCount:1,lastErrorCode:'TIMEOUT'};
 assert.equal(isQuoteDue(state,at(4.99)),false);assert.equal(isQuoteDue(state,at(5)),true);
 assert.equal(isQuoteDue({...state,lastErrorCode:'RATE_LIMITED'},at(5)),false);
 assert.equal(isQuoteDue({...state,lastErrorCode:'RATE_LIMITED'},at(15)),true);
 assert.equal(isQuoteDue({...state,lastErrorCode:'REGION_BLOCKED'},at(15)),false);
});
