import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimatePensionTaxRelief} from '@/modules/portfolio/domain/pension-tax-estimate';
import {pensionBalanceHistory} from '@/modules/portfolio/domain/pension-balance-history';
import {buildPortfolioDistribution,type DistributionHolding} from '@/modules/portfolio/domain/portfolio-distribution';
import {assetClassColor} from '@/modules/portfolio/domain/asset-class-colors';
import {categoryColor} from '@/modules/portfolio/presentation/category-colors';
import {formatChartDay,formatChartAxis,formatChartMonth} from '@/modules/portfolio/presentation/chart-date';
import {titleCaseLabel} from '@/modules/portfolio/presentation/title-case-label';
import {OTHER_COUNTRY} from '@/modules/portfolio/domain/country-exposure';
import type {IrishPension,PensionEvent} from '@/modules/portfolio/domain/irish-pension';
test('pension tax estimate applies progressive bands rather than assuming all relief is 40%',()=>{
 assert.equal(estimatePensionTaxRelief('60000','6000',2026)?.amount,'2400.00');
 assert.equal(estimatePensionTaxRelief('50000','10000',2026)?.amount,'3200.00');
 assert.equal(estimatePensionTaxRelief('40000','6000',2026)?.amount,'1200.00');
 assert.equal(estimatePensionTaxRelief('44000','0',2026)?.amount,'0.00');
 assert.equal(estimatePensionTaxRelief('1000','2000',2026)?.amount,'200.00');
 assert.equal(estimatePensionTaxRelief('60000','6000',2027),null,'No future tax band is invented.');
 assert.equal(estimatePensionTaxRelief('60000','10000',2026,'53000')?.amount,'3400.00');
});
test('all class views use distinct stable colors regardless of amount/order and language',()=>{
 const classes=['Cash','Cryptocurrency','Fixed Income','Equities','Commodities','Pension'];
 assert.equal(new Set(classes.map(assetClassColor)).size,6);
 assert.equal(assetClassColor('Previdência'),assetClassColor('Pension'));
 assert.equal(assetClassColor('Cripto'),categoryColor('Cryptocurrency'));
 const holdings:DistributionHolding[]=classes.map((assetClass,i)=>({assetId:assetClass,label:assetClass,assetClass,productType:assetClass==='Pension'?'Pension Plan':assetClass,currency:assetClass==='Pension'?'EUR':'USD',valueUsd:100*(i+1),unrealizedGainUsd:0}));
 const distribution=buildPortfolioDistribution(holdings),reordered=buildPortfolioDistribution(holdings.map(h=>({...h,valueUsd:999-h.valueUsd})));
 for(const row of distribution.classes)assert.equal(row.color,reordered.classes.find(r=>r.key===row.key)!.color);
 assert.equal(distribution.classes.find(r=>r.key==='Pension')?.color,categoryColor('Previdência'));assert.equal(distribution.assets.find(r=>r.key==='Pension')?.color,categoryColor('Pension'));
 assert.equal(distribution.products.find(r=>r.key==='Pension Plan')?.color,categoryColor('Pension'));
 for(const rows of [distribution.assets,distribution.classes,distribution.products,distribution.countries,distribution.sectors,distribution.currencies])assert.equal(rows.reduce((n,r)=>n+r.valueUsd,0),2100);
 assert.equal(distribution.currencies.find(r=>r.key==='EUR')?.valueUsd,600);
 assert.equal(distribution.countries.find(r=>r.key===OTHER_COUNTRY)?.valueUsd,2100,'Unknown fund geography stays unclassified.');
 assert.equal(distribution.maturities.length,0,'A pension has no invented bond maturity.');
});
test('chart dates use locale, UTC, capitalized months and four-digit years',()=>{
 assert.equal(formatChartDay('2026-12-29','pt-BR'),'29 Dez 2026');
 assert.equal(formatChartDay('2026-12-29','en-GB'),'29 Dec 2026');
 assert.equal(formatChartMonth('2026-12','pt-BR'),'Dez/2026');
 assert.equal(formatChartAxis(Date.parse('2026-12-29'),'pt-BR',86400000),'29 Dez');
 assert.equal(formatChartAxis(Date.parse('2026-12-29'),'en-GB',365*86400000),'Dec/2026');
 assert.equal(titleCaseLabel('todas as suas previdências irlandesas','pt-BR'),'Todas as Suas Previdências Irlandesas');
 assert.equal(titleCaseLabel('extra contributions · AVC (EUR)'),'Extra Contributions · AVC (EUR)');
});
test('pension balance markers use event-day closing balances and do not invent daily prices',()=>{
 const event=(day:string,kind:PensionEvent['kind'],patch:Partial<PensionEvent>={}):PensionEvent=>({id:day+kind,day,kind,employee:'0',avc:'0',employer:'0',fee:'0',fx:'6',usdFx:'5',note:'',...patch});
 const plan:IrishPension={type:'irish-pension',version:1,planId:'plan',planType:'prsa',provider:'Example',profiles:[],events:[event('2026-01-01','opening',{balance:'0'}),event('2026-01-05','contribution',{employee:'100',avc:'20',employer:'80'}),event('2026-01-05','valuation',{balance:'210'}),event('2026-02-01','withdrawal',{amount:'50'}),event('2026-03-01','contribution',{employee:'100'})]};
 const rows=pensionBalanceHistory(plan,'2026-02-28');assert.equal(rows.length,3);assert.equal(rows[1].balance,210);assert.equal(rows[1].contribution,200);assert.equal(rows[1].valuation,true);assert.equal(rows[2].balance,160);assert.equal(rows[2].withdrawal,50);
});
