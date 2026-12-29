import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePositionColumns,readPositionColumns,DEFAULT_POSITION_COLUMNS,POSITION_COLUMN_IDS} from '../../src/modules/portfolio/domain/position-column-preferences';
test('column preferences distinguish an empty choice from no saved selection and reject foreign payloads',()=>{
 assert.deepEqual(DEFAULT_POSITION_COLUMNS,['exchange','share','quantity','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent']);
 assert.deepEqual(parsePositionColumns(['priceGain','fxGain','share']),['priceGain','fxGain','share']);
 assert.deepEqual(parsePositionColumns(['firstPurchaseDate','share']),['share']);
 assert.deepEqual(parsePositionColumns(['exchange','commission','totalDividends']),['exchange','commission','totalDividends']);
 assert.deepEqual(parsePositionColumns([]),[]);assert.equal(parsePositionColumns(null),null);
 assert.deepEqual(parsePositionColumns(['totalGain','share','totalGain']),['totalGain','share']);
 for(const input of [{userId:'someone-else',columns:['share']},['unknown'],[1],Array(POSITION_COLUMN_IDS.length+1).fill('share')])assert.equal(parsePositionColumns(input),null);
});

test('legacy preferences reveal Exchange once while new explicit choices persist',()=>{
 assert.deepEqual(readPositionColumns(['quantity','totalBrl']),['exchange','quantity','totalBrl']);
 assert.deepEqual(readPositionColumns({version:2,columns:['quantity']}),['quantity']);
 assert.deepEqual(readPositionColumns({version:2,columns:[]}),[]);
 assert.equal(readPositionColumns({version:3,columns:['share']}),null);
});

test('legacy Market and Country selections merge without duplicate columns',()=>{
 assert.deepEqual(readPositionColumns({version:2,columns:['market','country','currency']}),['country','currency']);
 assert.equal(POSITION_COLUMN_IDS.includes('market' as never),false);
 assert.deepEqual(readPositionColumns({version:2,columns:[...POSITION_COLUMN_IDS,'market']}),[...POSITION_COLUMN_IDS]);
});
