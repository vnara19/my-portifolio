import test from 'node:test';
import assert from 'node:assert/strict';
import {countryOf} from '../../src/modules/portfolio/presentation/position-filters';
import {cashHoldingVisible} from '../../src/modules/portfolio/domain/cash-holding-visibility';
import type {PositionFilters} from '../../src/modules/portfolio/presentation/position-filters';
test('country column uses issuer geography when recorded and listing region otherwise',()=>{
 assert.equal(countryOf({assetType:'us-etf',baseCurrency:'USD',market:'United States'}),'United States');
 assert.equal(countryOf({assetType:'eu-market',baseCurrency:'EUR',market:'Europe',issuerCountry:'IE'}),'Ireland');
 assert.equal(countryOf({assetType:'crypto',baseCurrency:'USD'}),'Global');
});
test('country filtering keeps cash from the same region and excludes other currencies',()=>{
 const filter:PositionFilters={classes:[],subclasses:[],types:[],currencies:[],maturities:[],search:'',markets:['United States']};
 assert.equal(cashHoldingVisible('USD','1',false,filter,'Cash'),true);
 assert.equal(cashHoldingVisible('EUR','1',false,filter,'Cash'),false);
 assert.equal(cashHoldingVisible('BRL','1',false,{...filter,markets:['Brazil']},'Cash'),true);
 assert.equal(cashHoldingVisible('EUR','0',true,{...filter,markets:['Europe']},'Cash'),true);
});
