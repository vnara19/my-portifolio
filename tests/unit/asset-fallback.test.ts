import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assetFallback} from '../../src/modules/portfolio/domain/asset-fallback';
test('missing issuer images use consistent financial category symbols',()=>{
 assert.equal(assetFallback('HGLG11','Demo','br-market'),'property');
 assert.equal(assetFallback('O','Realty Income REIT','us-market'),'property');
 for(const product of ['CDB','LCI','LCA'])assert.equal(assetFallback(product,'Demo','fixed-income'),'bank');
 assert.equal(assetFallback('91282CJW2','US Treasury Note','international-bond'),'government');
 assert.equal(assetFallback('US172967KU42','Corporate bond','international-bond'),'bond');
 assert.equal(assetFallback('ETH','Ethereum','crypto'),'crypto');
});
