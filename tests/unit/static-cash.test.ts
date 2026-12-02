import assert from 'node:assert/strict';
import test from 'node:test';
import {automaticAllocation} from '../../src/modules/portfolio/domain/automatic-allocation';
import {baseCurrencyOf,isCashKind,normalizeTicker} from '../../src/modules/portfolio/domain/asset-kinds';
import {classificationIssue} from '../../src/modules/portfolio/domain/classification';
import {incomeParts} from '../../src/modules/portfolio/domain/fixed-income-policy';
import {nativePositionValue,hasSecurityQuantity} from '../../src/modules/portfolio/presentation/position-display';

test('new fiat balances have Cash exposure without an interest-bearing indexer',()=>{
 for(const kind of ['brl-cash','usd-balance','eur-balance'] as const){
  const seed=automaticAllocation(kind,null)[0];
  assert.equal(isCashKind(kind),true);assert.equal(classificationIssue(seed),null);
  assert.equal(seed.assetClass,'Caixa');assert.equal(seed.subclass,'Cash');
  assert.equal(incomeParts([{...seed,weight:100,ratePercent:null}]),null);
  assert.equal(hasSecurityQuantity(kind,normalizeTicker(kind,'')),false);
 }
 assert.equal(isCashKind('savings'),false);assert.equal(isCashKind('fixed-income'),false);
});
test('foreign cash keeps its native balance when the reporting exchange rate changes',()=>{
 for(const kind of ['usd-balance','eur-balance'] as const){
  for(const rate of [4,5,6])assert.equal(nativePositionValue({assetType:kind,baseCurrency:baseCurrencyOf(kind,null),quantity:1000,totalBrl:1000*rate,usdRate:rate,eurRate:rate}),1000);
 }
});
