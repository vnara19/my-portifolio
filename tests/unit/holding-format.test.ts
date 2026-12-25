import test from 'node:test';
import assert from 'node:assert/strict';
import {compactHoldingNumber} from '../../src/modules/portfolio/ui/holding-table-columns';
test('large holding numbers are compact without changing the numeric inputs',()=>{
 assert.equal(compactHoldingNumber(40385),'40.39K');
 assert.equal(compactHoldingNumber(23462975488),'23.46B');
 assert.equal(compactHoldingNumber(1542568153692),'1.54T');
});

test('numeric missing values use neutral zero placeholders without changing source values',async()=>{
 const {holdingCellText,holdingDisplayValue,POSITION_COLUMNS}=await import('../../src/modules/portfolio/ui/holding-table-columns');
 const position={valueCurrency:'USD'} as Parameters<typeof holdingCellText>[1];
 const missing={id:'daily',label:'Daily Gain',format:'money' as const,get:()=>null};
 assert.equal(holdingDisplayValue(missing,position),null);
 assert.match(holdingCellText(missing,position,undefined),/USD\s0\.00/);
 assert.equal(holdingCellText({...missing,format:'percent'},position,undefined),'0.00%');
 assert.equal(holdingCellText({...missing,format:'text'},position,undefined),'—');
 for(const column of POSITION_COLUMNS.filter(c=>c.format==='money'||c.format==='percent'))assert.equal(holdingDisplayValue({...column,get:()=>-0.00001},position),0);
});
