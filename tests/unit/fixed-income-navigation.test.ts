import {test} from 'node:test';
import assert from 'node:assert/strict';
import {governmentBondFields,isUsTreasuryIdentifier} from '../../src/modules/portfolio/domain/fixed-income-navigation';
test('country selection only seeds identity, never purchase or market values',()=>{
 const us=governmentBondFields('United States');
 assert.equal(us.family,'Sovereign');assert.equal(us.issuerCountry,'United States');assert.equal(us.currency,'USD');
 for(const field of ['totalPaid','quantity','annualRate','maturityDate','identifier'] as const)assert.equal(us[field],'');
 assert.equal(governmentBondFields('Germany').currency,'EUR');
 assert.equal(governmentBondFields('Other').issuerCountry,'');
 assert.equal(governmentBondFields().family,'');
});
test('U.S. Treasury entry rejects corporate and invalid identifiers',()=>{
 assert.equal(isUsTreasuryIdentifier('91282CJE2'),true);
 assert.equal(isUsTreasuryIdentifier('91282CJE3'),false);
 assert.equal(isUsTreasuryIdentifier('US172967KU42'),false);
});
