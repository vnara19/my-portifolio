import assert from 'node:assert/strict';
import test from 'node:test';
import {reportingFlowsComplete} from '../../src/modules/portfolio/domain/reporting-flows-complete';
test('synthetic CDB accrual summaries do not invalidate complete recorded currency flows',()=>{
 assert.equal(reportingFlowsComplete([{id:'purchase'},{id:'auto-november'},{id:'auto-december'}],[{amount:1000}]),true);
});
test('missing real transactions and missing FX still invalidate daily results',()=>{
 assert.equal(reportingFlowsComplete([{id:'purchase'},{id:'withdrawal'}],[{amount:1000}]),false);
 assert.equal(reportingFlowsComplete([{id:'purchase'}],[{amount:null}]),false);
 assert.equal(reportingFlowsComplete([{id:'stored-savings-income'}],[{amount:10}]),true);
});
