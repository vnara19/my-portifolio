import assert from 'node:assert/strict';
import test from 'node:test';
import {drawdownHistory} from '../../src/modules/portfolio/domain/drawdown';
const near=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-8);
test('drawdown excludes funding, follows peaks and recovers at a new high',()=>{
 const p=[{day:'2025-01-01',value:100,flow:100},{day:'2025-01-02',value:220,flow:100},{day:'2025-01-03',value:176,flow:0},{day:'2025-01-04',value:242,flow:0}];
 const b=p.map((p,i)=>({day:p.day,value:[100,110,99,121][i]}));b.unshift({day:'2024-12-31',value:100});
 const r=drawdownHistory(p,b,'2025-01-04');near(r[2].portfolio,0);near(r[3].portfolio,-20);near(r[3].benchmark,-10);near(r[4].portfolio,0);
});
test('daily drawdown includes missing-data boundaries and never uses future benchmark data',()=>{
 const p=[{day:'2025-01-01',value:100,flow:0},{day:'2025-01-02',value:null,flow:0},{day:'2025-01-03',value:120,flow:0}];
 const r=drawdownHistory(p,[{day:'2025-01-02',value:100}],'2025-01-03');
 assert.equal(r[0].benchmark,null);assert.equal(r.at(-1)?.benchmark,null);assert.equal(r.at(-1)?.portfolio,null);
});
test('a selected window resets the peak and common dated FX affects both series consistently',()=>{
 const p=[{day:'2024-01-01',value:200,flow:0},{day:'2024-12-31',value:100,flow:0},{day:'2025-01-01',value:90,flow:0}];
 const b=p.map(p=>({day:p.day,value:p.value!}));
 const r=drawdownHistory(p,b,'2025-01-01','YTD');assert.equal(r[0].day,'2024-12-31');near(r[0].portfolio,0);near(r[1].portfolio,-10);near(r[1].benchmark,-10);
 for(const factor of [1,.9,5]){const result=drawdownHistory(p.map(p=>({...p,value:p.value!*factor})),b.map(p=>({...p,value:p.value*factor})),'2025-01-01');for(const point of result)near(point.portfolio,point.benchmark!);}
});

test('table maximum drawdown uses the worst chart point and keeps missing segments unknown',async()=>{
 const {maximumDrawdown}=await import('../../src/modules/portfolio/domain/drawdown');
 assert.deepEqual(maximumDrawdown([{day:'2025-01-01',portfolio:0,benchmark:0},{day:'2025-01-02',portfolio:-20,benchmark:-10},{day:'2025-01-03',portfolio:-5,benchmark:0}]),{portfolio:-20,benchmark:-10});
 assert.equal(maximumDrawdown([{day:'2025-01-01',portfolio:0,benchmark:0},{day:'2025-01-02',portfolio:null,benchmark:-10}]).portfolio,null);
 assert.equal(maximumDrawdown([]).portfolio,null);
});

test('insufficient full periods stay empty instead of repeating All',async()=>{
 const {maximumDrawdown}=await import('../../src/modules/portfolio/domain/drawdown');
 const observations=[{day:'2024-01-01',value:100,flow:100},{day:'2024-12-31',value:100,flow:0},{day:'2025-01-01',value:90,flow:0}];
 const benchmark=[{day:'2023-12-31',value:100},...observations.map(row=>({day:row.day,value:row.value}))];
 for(const period of ['3Y','5Y','10Y'] as const){
  const chart=drawdownHistory(observations,benchmark,'2025-01-01',period);
  assert.deepEqual(chart,[]);assert.deepEqual(maximumDrawdown(chart),{portfolio:null,benchmark:null});
 }
 assert.ok(drawdownHistory(observations,benchmark,'2025-01-01','All').length);
 assert.ok(drawdownHistory(observations,benchmark,'2025-01-01','1Y').length);
 assert.ok(drawdownHistory(observations,benchmark,'2025-01-01','YTD').length);
});
