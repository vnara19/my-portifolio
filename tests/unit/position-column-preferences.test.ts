import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePositionColumns,DEFAULT_POSITION_COLUMNS} from '../../src/modules/portfolio/domain/position-column-preferences';
test('column preferences distinguish an empty choice from no saved selection and reject foreign payloads',()=>{
 assert.deepEqual(DEFAULT_POSITION_COLUMNS,['share','quantity','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent']);
 assert.deepEqual(parsePositionColumns(['priceGain','fxGain','share']),['priceGain','fxGain','share']);
 assert.deepEqual(parsePositionColumns(['firstPurchaseDate','share']),['share']);
 assert.deepEqual(parsePositionColumns([]),[]);assert.equal(parsePositionColumns(null),null);
 assert.deepEqual(parsePositionColumns(['totalGain','share','totalGain']),['totalGain','share']);
 for(const input of [{userId:'someone-else',columns:['share']},['unknown'],['exchange'],[1],Array(20).fill('share')])assert.equal(parsePositionColumns(input),null);
});
