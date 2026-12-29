import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthlyFunding,fundingYear} from '../../src/modules/portfolio/domain/monthly-funding';
test('funding totals include zero months and external withdrawals, never compound returns',()=>{
 const months=monthlyFunding([{day:'2026-01-03',inflow:1000,outflow:0},{day:'2026-03-01',inflow:500,outflow:100},{day:'2026-12-29',inflow:999,outflow:0}], '2026-01-01','2026-12-28');
 const year=fundingYear(months,2026);assert.equal(months.length,12);assert.equal(months[1].net,0);assert.equal(year.net,1400);assert.equal(year.inflow,1500);assert.equal(year.outflow,100);assert.equal(year.average,1400/12);assert.equal(year.best?.month,'2026-01');
});
test('missing dated FX stays unavailable instead of becoming a zero',()=>{const months=monthlyFunding([{day:'2026-01-03',inflow:null,outflow:0}],'2026-01','2026-02-01');assert.equal(months[0].net,null);assert.equal(fundingYear(months,2026).net,null);assert.equal(months[1].net,0);});
test('partial history is not averaged over unrecorded months or future months',()=>{const months=monthlyFunding([{day:'2025-12-31',inflow:120,outflow:0}],'2025-12','2026-02-01');assert.equal(fundingYear(months,2025).average,120);assert.equal(fundingYear(months,2026).months,2);assert.equal(fundingYear([],2026).average,null);assert.deepEqual(monthlyFunding([],'2027-01','2026-12'),[]);});
