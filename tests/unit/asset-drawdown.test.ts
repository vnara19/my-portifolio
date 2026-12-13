import assert from 'node:assert/strict';
import test from 'node:test';
import { assetDrawdowns } from '../../src/modules/portfolio/domain/asset-drawdown';
import { assetRiskReturns } from '../../src/modules/portfolio/domain/asset-risk-return';
import { wealthDrawdownHistory,maximumSeriesDrawdown,DRAWDOWN_PERIODS } from '../../src/modules/portfolio/domain/drawdown';
const near=(actual:number|null,expected:number)=>assert.ok(actual!==null&&Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const days=['2025-01-01','2025-01-02','2025-01-03','2025-01-04'];
const benchmark=[{day:'2024-12-31',value:100},...days.map(day=>({day,value:100}))];

test('asset drawdown uses dated reporting FX and TWR rather than balance changes in USD EUR BRL',()=>{
 const values=[100,220,176,121],funding=[100,100,0,0],sales=[0,0,0,121];
 for(const rates of [[1,1,1,1],[5,5.5,4.4,6.05],[6,5.5,6.4,6]]){
  const observations=days.map((day,i)=>({day,value:values[i]/rates[i],flow:(funding[i]-sales[i])/rates[i],inflow:funding[i]/rates[i],outflow:sales[i]/rates[i]}));
  const history=[{id:'asset',name:'Asset',observations}];
  const colors=assetRiskReturns(history,benchmark,'2025-01-04');
  const [asset]=assetDrawdowns(history,colors,'2025-01-04');
  const points=wealthDrawdownHistory(asset.levels,'2025-01-04','All');
  let wealth=1,peak=1;
  for(let i=0;i<days.length;i++){
   const before=i?values[i-1]/rates[i-1]:0;
   wealth*=(values[i]/rates[i]+sales[i]/rates[i])/(before+funding[i]/rates[i]);
   peak=Math.max(peak,wealth);near(points[i+1].drawdown,(wealth/peak-1)*100);
  }
  assert.equal(asset.color,colors[0].color);
  assert.equal(asset.levels[0].value,1);
 }
});

test('current holding identities and colors are shared with risk return, independently of chart visibility',()=>{
 const observations=days.map(day=>({day,value:100,flow:0}));
 const histories=['one','two','sold'].map(id=>({id,name:'Same name',observations}));
 const risk=assetRiskReturns(histories.slice(0,2),benchmark,'2025-01-04');
 const assets=assetDrawdowns(histories,risk,'2025-01-04');
 assert.deepEqual(assets.map(({id,name,color})=>({id,name,color})),risk.map(({id,name,color})=>({id,name,color})));
 assert.equal(assets.length,2);assert.notEqual(assets[0].color,assets[1].color);
 const added=assetDrawdowns(histories,assetRiskReturns(histories,benchmark,'2025-01-04'),'2025-01-04');
 assert.equal(added.length,3);
});

test('missing historical data and incomplete asset periods stay unavailable; future observations are excluded',()=>{
 const observations=days.map((day,i)=>({day,value:i===2?null:100,flow:0}));
 const assets=assetDrawdowns([{id:'asset',name:'Asset',observations}],[{id:'asset',name:'Asset',color:'#ff4d79'}],'2025-01-04');
 const curve=wealthDrawdownHistory(assets[0].levels,'2025-01-04');
 assert.equal(curve.at(-1)?.drawdown,null);
 assert.equal(maximumSeriesDrawdown(curve.map(point=>point.drawdown)),null);
 for(const period of DRAWDOWN_PERIODS.filter(period=>period.endsWith('Y'))){
  assert.deepEqual(wealthDrawdownHistory(assets[0].levels,'2025-01-04',period),[]);
 }
 const future=assetDrawdowns([{id:'asset',name:'Asset',observations:[...observations,{day:'2026-01-01',value:1,flow:0}]}],[{id:'asset',name:'Asset',color:'#ff4d79'}],'2025-01-04');
 assert.deepEqual(assets,future);
});

test('asset table maximum measures the deepest loss, while selected-period peaks reset',()=>{
 const levels=[{day:'2024-01-01',value:2},{day:'2024-12-31',value:1},{day:'2025-01-01',value:.8},{day:'2025-01-02',value:.95}];
 const all=wealthDrawdownHistory(levels,'2025-01-02','All');
 const ytd=wealthDrawdownHistory(levels,'2025-01-02','YTD');
 near(maximumSeriesDrawdown(all.map(point=>point.drawdown)),-60);
 near(maximumSeriesDrawdown(ytd.map(point=>point.drawdown)),-20);
 near(ytd.at(-1)!.drawdown,-5);
});
