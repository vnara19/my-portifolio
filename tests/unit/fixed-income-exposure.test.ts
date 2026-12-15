import test from 'node:test';
import assert from 'node:assert/strict';
import {maturityBucket,publishedMaturityBucket,completeExposure,directIncomeExposure,incomeMetadata,UNCLASSIFIED,NO_MATURITY,NOT_APPLICABLE} from '../../src/modules/portfolio/domain/fixed-income-exposure';
import {buildPortfolioDistribution,type DistributionHolding} from '../../src/modules/portfolio/domain/portfolio-distribution';
import {parseUsFixedIncome,parseIsharesFixedIncome} from '../../src/modules/quotes/domain/fund-fixed-income';
const source={label:'Issuer',asOf:'2026-12-01',note:'Whole-fund weights'};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('remaining maturity uses valuation date and honest bucket boundaries, not purchase date',()=>{
 assert.equal(maturityBucket('2026-12-15','2026-12-15'),'Matured');
 assert.equal(maturityBucket('2027-12-14','2026-12-15'),'Under 1 Year');
 assert.equal(maturityBucket('2027-12-15','2026-12-15'),'1–3 Years');
 assert.equal(maturityBucket('2029-12-15','2026-12-15'),'3–5 Years');
 assert.equal(maturityBucket(null,'2026-12-15'),UNCLASSIFIED);
 assert.equal(publishedMaturityBucket('10 - 15 Years'),'10–20 Years');
 assert.equal(publishedMaturityBucket('15 - 20 Years'),'10–20 Years');
 assert.equal(publishedMaturityBucket('1 to 5 years'),UNCLASSIFIED);
});
test('unknown dates, open-ended deposits and synthetic overnight exposure stay distinct',()=>{
 assert.equal(directIncomeExposure({kind:'direct',family:'Corporate'},null,'2026-12-15').maturity?.weights[0].label,UNCLASSIFIED);
 assert.equal(directIncomeExposure({kind:'deposit',family:'Bank',openEnded:true},null,'2026-12-15').maturity?.weights[0].label,NO_MATURITY);
 const synthetic=directIncomeExposure({kind:'synthetic'},null,'2026-12-15');
 assert.equal(synthetic.maturity?.weights[0].label,NOT_APPLICABLE);assert.equal(synthetic.sectors?.weights[0].label,'Money Market');
 assert.equal(incomeMetadata({assetType:'crypto',quoteSymbol:'BTC',allocations:[]}),undefined);
});
test('fixed-income views exclude equities and crypto and reconcile values and FX-scaled shares',()=>{
 const raw=[{assetId:'bank',valueUsd:100,income:{kind:'direct',family:'Bank'},maturityDate:'2027-06-01'},
 {assetId:'government',valueUsd:50,income:{kind:'direct',family:'Sovereign'},maturityDate:'2030-01-01'},
 {assetId:'fund',valueUsd:50,income:{kind:'fund'},incomeExposure:{maturity:completeExposure([{label:'1–3 Years',weight:60}],source),sectors:completeExposure([{label:'Government Bonds',weight:70},{label:'Other',weight:10}],source)}},
 {assetId:'stock',valueUsd:500}] as Partial<DistributionHolding>[];
 for(const rate of [1,.9,5]){
  const data=buildPortfolioDistribution(raw.map(row=>({label:'asset',assetClass:'',productType:'',currency:'USD',unrealizedGainUsd:null,...row,valueUsd:row.valueUsd!*rate}) as DistributionHolding),'2026-12-15');
  assert.equal(data.incomeCount,3);
  for(const rows of [data.maturities,data.fixedIncomeSectors]){close(rows.reduce((s,r)=>s+r.valueUsd,0),200*rate);close(rows.reduce((s,r)=>s+r.share,0),100);}
  close(data.maturities.find(row=>row.label===UNCLASSIFIED)!.share,10);
  close(data.fixedIncomeSectors.find(row=>row.label==='Bank Debt')!.share,50);
 }
 const future=buildPortfolioDistribution([{assetId:'future',label:'fund',assetClass:'',productType:'ETF',currency:'USD',valueUsd:100,unrealizedGainUsd:null,income:{kind:'fund'},incomeExposure:{maturity:completeExposure([{label:'1–3 Years',weight:100}],source),sectors:null}}],'2026-11-30');
 assert.equal(future.maturities[0].label,UNCLASSIFIED);
});
test('US bond fund parsing uses declared maturity and composition with separate residuals',()=>{
 const payload={ticker:'BND',holdings_as_of:'2026-09-30',fixed_income:{by_maturity:[{bucket:'under 1 year',pct:10},{bucket:'1 to 3 years',pct:40}]},composition:[{kind:'treasury_notes_and_bonds',pct:60},{kind:'corporate_bonds',pct:30},{kind:'other',pct:2}]};
 const result=parseUsFixedIncome(payload,'BND','2026-12-15')!;
 close(result.maturity!.weights.find(r=>r.label===UNCLASSIFIED)!.weight,50);
 close(result.sectors!.weights.find(r=>r.label==='Other')!.weight,2);
 close(result.sectors!.weights.find(r=>r.label===UNCLASSIFIED)!.weight,8);
 assert.equal(parseUsFixedIncome(payload,'BNDX','2026-12-15'),null);
 assert.equal(completeExposure([{label:'Government',weight:101}],source),null);
});
const component=(key:string,data:unknown)=>`<walrus-render-on-client componentprops="${JSON.stringify(data).replace(/&/g,'&amp;').replace(/"/g,'&quot;')}" componentkey="${key}">`;
test('official European issuer parser verifies ISIN, fund-vs-benchmark weights and publication date',()=>{
 const isin='IE00BDBRDM35';
 const header={containersByNameMap:{fundName:{dataPointsByNameMap:{productIsin:{value:isin}}}}};
 const container=(labels:string[],values:number[])=>({hasData:true,dataPointsByNameMap:{asOf:{value:20261211},type:{value:labels},fund:{value:values},net:{value:[-90,90]}}});
 const page=component('fundHeader',header)+component('exposureBreakdowns',{containersByNameMap:{maturity:container(['0 - 1 Years','1 - 2 Years','2 - 3 Years','Cash and Derivatives'],[5,20,30,1]),sector:container(['Treasuries','Banking','Cash and/or Derivatives','Other','Agency Fixed Rate'],[60,20,1,1,10])}});
 const result=parseIsharesFixedIncome(page,isin,'https://www.ishares.com/','2026-12-15')!;
 close(result.maturity!.weights.find(r=>r.label==='1–3 Years')!.weight,50);
 close(result.sectors!.weights.find(r=>r.label==='Government Bonds')!.weight,60);
 close(result.sectors!.weights.find(r=>r.label==='Securitized Debt')!.weight,10);
 assert.equal(result.maturity!.sources[0].asOf,'2026-12-11');
 assert.equal(parseIsharesFixedIncome(page,'IE00OTHER0000','https://www.ishares.com/','2026-12-15'),null);
});
