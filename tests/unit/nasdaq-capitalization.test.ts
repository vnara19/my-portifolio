import test from 'node:test';
import assert from 'node:assert/strict';
import {nasdaqCapitalization} from '../../src/modules/quotes/infrastructure/nasdaq-capitalization';
test('public exchange capitalization requires an exact ticker and positive full value',()=>{const payload=(value:unknown,symbol='AAPL')=>({data:{symbol,summaryData:{MarketCap:{value}}}});assert.equal(nasdaqCapitalization(payload('5,023,339,351,940'),'AAPL'),5023339351940);for(const value of ['N/A','0','5T','-10','1,2',null])assert.equal(nasdaqCapitalization(payload(value),'AAPL'),null);assert.equal(nasdaqCapitalization(payload('100','OTHER'),'AAPL'),null);});
