import assert from 'node:assert/strict';
import test from 'node:test';
import {translate} from '@/lib/i18n/messages';
import {POSITION_COLUMNS,VIEW_COLUMNS} from '@/modules/portfolio/ui/holding-table-columns';
test('Position includes every column in the supplied TradingView reference',()=>{
 for(const id of ['exchange','share','quantity','average','last','invested','totalBrl','unrealized','unrealizedPercent','daily','dailyPercent','totalDividends','commission','totalGain','totalPercent','annualized'])assert.ok(POSITION_COLUMNS.some(column=>column.id===id),id);
});
test('Price and Risk labels translate into Portuguese, including dynamic periods',()=>{
 for(const column of [...VIEW_COLUMNS.price,...VIEW_COLUMNS.risk])assert.doesNotMatch(translate('pt-BR',column.label),/Price|Change|Average|Days|Market|Capitalization|Year|Volatility|Week|Month/,column.label);
});
