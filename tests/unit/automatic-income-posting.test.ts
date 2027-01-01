import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Prisma} from '../../src/generated/prisma/client';
import {automaticIncome} from '../../src/modules/portfolio/application/get-position-history';
function position(month:string,fixing:string|null,income='12.34'){
 return {id:'position',accountId:'account',portfolioMonthId:'month',portfolioMonth:{referenceDate:new Date(month+'-01')},incomeCalculatedThrough:fixing?new Date(fixing):null,calculatedIncomeBrl:new Prisma.Decimal(income)};
}
test('new-year accrual adjustment stays in its reporting month when the fixing is from December',()=>{
 const [entry]=automaticIncome([position('2027-01','2026-12-30')]);
 assert.equal(entry.month,'2027-01');assert.equal(entry.occurredOn,'2027-01-01');
 assert.equal(entry.quantity,12.34);assert.equal(entry.amountBrl,12.34);
 assert.equal(entry.note,'Automatic accrual through 30/12/2026');
});
test('ordinary fixing dates remain unchanged and a missing fixing uses the month start',()=>{
 assert.equal(automaticIncome([position('2026-12','2026-12-22')])[0].occurredOn,'2026-12-22');
 assert.equal(automaticIncome([position('2027-01',null)])[0].occurredOn,'2027-01-01');
});
test('negative adjustments preserve their amount and zero income creates no entry',()=>{
 const [entry]=automaticIncome([position('2027-01','2026-12-30','-1.23')]);
 assert.equal(entry.occurredOn,'2027-01-01');assert.equal(entry.amountBrl,-1.23);assert.equal(entry.quantity,1.23);
 assert.deepEqual(automaticIncome([position('2027-01','2026-12-30','0')]),[]);
});

test('a January adjustment cannot invalidate the closed December balance',()=>{
 const entries=automaticIncome([position('2026-12','2026-12-30','10'),position('2027-01','2026-12-30','2')]);
 const balance=(through:string)=>1000+entries.filter(row=>row.occurredOn<=through).reduce((sum,row)=>sum+row.amountBrl,0);
 assert.equal(balance('2026-12-31'),1010);
 assert.equal(balance('2027-01-01'),1012);
});
