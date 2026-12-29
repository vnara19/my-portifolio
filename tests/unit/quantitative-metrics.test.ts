import {test} from 'node:test';
import assert from 'node:assert/strict';
import {riskReturnStatistics} from '@/modules/portfolio/domain/quantitative-metrics';
test('risk/return retains full-window and missing-data checks after quantitative table removal',()=>{const rows=Array.from({length:12},(_,i)=>({month:`2026-${String(i+1).padStart(2,'0')}`,portfolio:i%2?2:1,benchmark:1,complete:true}));assert.ok(riskReturnStatistics(rows,'1Y').portfolio.growth!>0);assert.equal(riskReturnStatistics(rows.slice(1),'1Y').portfolio.growth,null);assert.equal(riskReturnStatistics(rows.map((r,i)=>i===4?{...r,portfolio:null}:r)).portfolio.growth,null);});
