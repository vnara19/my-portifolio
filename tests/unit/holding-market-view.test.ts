import test from 'node:test';
import assert from 'node:assert/strict';
import {VIEW_COLUMNS} from '../../src/modules/portfolio/ui/holding-table-columns';
import {holdingMarketMetrics} from '../../src/modules/portfolio/domain/holding-market-metrics';
import type {MonthPosition} from '../../src/modules/portfolio/application/get-month-positions';
import type {HoldingAnalytics} from '../../src/modules/portfolio/application/get-holdings-analytics';
test('Price view uses provider closing price for coherent price, change and market performance',()=>{
 const position={unitPriceNative:243.27,bondAtCost:false} as MonthPosition;
 const source=holdingMarketMetrics([{day:'2026-12-23',value:342.43},{day:'2026-12-24',value:345.67}],'2026-12-24') as HoldingAnalytics;
 const last=VIEW_COLUMNS.price.find(c=>c.id==='last')!.get(position,source);
 assert.equal(last,345.67);assert.ok(Math.abs(source.change!-3.24)<1e-8);assert.ok(source.changePercent!>0);
 const cap=VIEW_COLUMNS.price.find(c=>c.id==='marketCap')!;assert.equal(cap.get(position,source),null);
});
