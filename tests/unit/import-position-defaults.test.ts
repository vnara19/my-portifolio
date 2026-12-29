import test from 'node:test';
import assert from 'node:assert/strict';
import {importPositionDefaults,matchImportTreasury} from '../../src/modules/portfolio/domain/import-position-defaults';
import type {TreasuryCatalogBond} from '../../src/modules/quotes/domain/treasury';
test('FIXED opens Brazilian bank deposits and preserves explicit CDB contract terms',()=>{
 const hints=importPositionDefaults('FIXED:CDB Demo Bank 110% CDI 2031-12-18')!;
 assert.equal(hints.kind,'fixed-income');assert.equal(hints.country,'Brazil');assert.equal(hints.group,'deposits');assert.equal(hints.product,'CDB');assert.equal(hints.issuer,'Demo Bank');assert.equal(hints.indexer,'CDI');assert.equal(hints.rate,'110');assert.equal(hints.maturity,'2031-12-18');
});
test('LCA and LCI preserve their own product and yield type without defaulting to CDB',()=>{
 const lca=importPositionDefaults('FIXED:LCA Example Bank IPCA+6% 2031-12-18')!;assert.equal(lca.product,'LCA');assert.equal(lca.indexer,'IPCA');assert.equal(lca.rate,'6');assert.equal(lca.issuer,'Example Bank');
 const lci=importPositionDefaults('FIXED:LCI Example Bank 10% 2026-06-05')!;assert.equal(lci.product,'LCI');assert.equal(lci.indexer,'PRE');assert.equal(lci.rate,'10');assert.equal(lci.maturity,'2026-06-05');
 const decimal=importPositionDefaults('FIXED:CDB Bank 110,5% CDI 2031-12-18')!;assert.equal(decimal.rate,'110.5');
});
test('partial and malformed names leave unknown contract fields blank',()=>{
 const short=importPositionDefaults('FIXED:My CDB')!;assert.equal(short.product,'CDB');assert.equal(short.issuer,undefined);assert.equal(short.rate,undefined);assert.equal(short.maturity,undefined);
 assert.equal(importPositionDefaults('FIXED:CDB Bank 110% CDI 2031-02-31')?.maturity,undefined);
 assert.equal(importPositionDefaults('NASDAQ:AAPL')?.kind,'us-market');assert.equal(importPositionDefaults('GETTEX:UETW')?.kind,'eu-market');assert.equal(importPositionDefaults('B3:HGLG11')?.ticker,'HGLG11');
});
test('Treasury and bond namespaces open their exact family without guessing issuer nationality',()=>{
 const tesouro=importPositionDefaults('TESOURO:SELIC2031-03-01')!;assert.equal(tesouro.kind,'treasury');assert.equal(tesouro.country,'Brazil');assert.equal(tesouro.group,'government');
 const us=importPositionDefaults('BOND:91282CJE2')!;assert.equal(us.kind,'international-bond');assert.equal(us.country,'United States');assert.equal(us.group,'government');
 const brazil=importPositionDefaults('BOND:US105756BK57')!;assert.equal(brazil.country,'Brazil');assert.equal(brazil.group,'bonds');
 const unknown=importPositionDefaults('BOND:XS0000000025')!;assert.equal(unknown.country,null);assert.equal(unknown.group,'bonds');
});
const bond=(type:string,maturityDate:string,symbol=type):TreasuryCatalogBond=>({type,maturityDate,symbol,name:type,providerId:symbol,quoteDate:'2026-01-05',valueBrl:1000});
test('Treasury auto-selection requires a unique exact family and maturity',()=>{
 const chosen=bond('Tesouro Selic','2031-03-01'),other=bond('Tesouro Selic','2029-03-01');
 assert.equal(matchImportTreasury('TESOURO:SELIC2031-03-01',[chosen,other]),chosen);
 assert.equal(matchImportTreasury('TESOURO:SELIC2031-12-18',[chosen,other]),null);
 assert.equal(matchImportTreasury('TESOURO:SELIC2031-03-01',[chosen,{...chosen,symbol:'duplicate'}]),null);
});
test('Treasury coupon variants do not resolve to a non-coupon investment',()=>{
 const basic=bond('Tesouro IPCA+','2035-05-15'),coupon=bond('Tesouro IPCA+ com Juros Semestrais','2035-05-15');
 assert.equal(matchImportTreasury('TESOURO:IPCA2035-05-15',[basic,coupon]),basic);
 assert.equal(matchImportTreasury('TESOURO:IPCA-COM-JUROS-SEMESTRAIS2035-05-15',[basic,coupon]),coupon);
});
