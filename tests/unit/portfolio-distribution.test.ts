import test from "node:test";
import assert from "node:assert/strict";
import { buildPortfolioDistribution, type DistributionHolding } from "../../src/modules/portfolio/domain/portfolio-distribution";
import { exposureCurrency } from "../../src/modules/portfolio/presentation/position-display";
const holdings:DistributionHolding[]=[
 {assetId:"world",label:"WORLD",assetClass:"Equities",productType:"ETF",currency:"EUR",valueUsd:600,unrealizedGainUsd:60},
 {assetId:"btc",label:"BTC",assetClass:"Cryptocurrency",productType:"Cryptocurrency",currency:"USD",valueUsd:200,unrealizedGainUsd:-10},
 {assetId:"bond",label:"BOND",assetClass:"Fixed Income",productType:"ETF",currency:"EUR",valueUsd:150,unrealizedGainUsd:5},
 {assetId:"gold",label:"GOLD",assetClass:"Commodities",productType:"ETC",currency:"EUR",valueUsd:50,unrealizedGainUsd:15},
];
test("distribution reconciles all views with portfolio totals and distinct ETF exposures",()=>{
 const data=buildPortfolioDistribution(holdings);
 assert.equal(data.assetCount,4);
 for(const rows of [data.assets,data.classes,data.products,data.currencies]){
  assert.equal(rows.reduce((s,r)=>s+r.valueUsd,0),1000);
  assert.equal(rows.reduce((s,r)=>s+r.share,0),100);
  assert.equal(rows.reduce((s,r)=>s+r.unrealizedGainUsd!,0),70);
  assert.equal(rows.every(r=>/^#[0-9a-f]{6}$/i.test(r.color)),true);
 }
 assert.deepEqual(data.classes.map(r=>r.label),["Equities","Cryptocurrency","Fixed Income","Commodities"]);
 assert.deepEqual(data.products.map(r=>[r.label,r.valueUsd]),[["ETF",750],["Cryptocurrency",200],["ETC",50]]);
 assert.deepEqual(data.currencies.map(r=>[r.label,r.share]),[["EUR",80],["USD",20]]);
});
test("multiple holdings of one security group once and missing cost remains unknown",()=>{
 const data=buildPortfolioDistribution([holdings[0],{...holdings[0],valueUsd:100,unrealizedGainUsd:null},{...holdings[1],valueUsd:0}]);
 assert.equal(data.assetCount,1);
 assert.equal(data.assets.length,1);
 assert.equal(data.assets[0].valueUsd,700);
 assert.equal(data.assets[0].unrealizedGainUsd,null);
 assert.equal(data.classes[0].unrealizedGainUsd,null);
 assert.equal(buildPortfolioDistribution([]).assets.length,0);
});
test("cryptocurrency currency exposure follows its denomination with legacy USD compatibility",()=>{
 assert.equal(exposureCurrency("crypto","USD"),"USD");
 assert.equal(exposureCurrency("crypto","EUR"),"EUR");
 assert.equal(exposureCurrency("crypto","BRL"),"BRL");
 assert.equal(exposureCurrency("crypto","BTC"),"USD");
});


test('allocation restores the original palette and rank assignment exactly',()=>{
 const data=buildPortfolioDistribution(holdings);
 assert.deepEqual(data.assets.map(row=>row.color),['#4285ff','#49cbdc','#ff850d','#ad80f8']);
 const btc=data.assets.find(row=>row.key==='btc')!,equity=data.assets.find(row=>row.key==='world')!;
 assert.notEqual(btc.color,equity.color);
});

test('published bond fund sectors replace unknown exposure without inventing corporate industries',()=>{
 const data=buildPortfolioDistribution([{...holdings[2],income:{kind:'fund'},incomeExposure:{maturity:null,sectors:{weights:[{label:'Government Bonds',weight:60},{label:'Corporate Bonds',weight:35},{label:'Not Classified',weight:5}],sources:[{label:'Published fund breakdown',asOf:'2026-12-01',note:'Whole fund weights'}]}}}], '2026-12-29');
 assert.equal(data.sectors.find(row=>row.label==='Government Bonds')?.share,60);
 assert.equal(data.sectors.find(row=>row.label==='Corporate Bonds')?.share,35);
 assert.equal(data.sectors.find(row=>row.label==='Sector Unavailable')?.share,5);
 const future=buildPortfolioDistribution([{...holdings[2],income:{kind:'fund'},incomeExposure:{maturity:null,sectors:{weights:[{label:'Government Bonds',weight:100}],sources:[{label:'Future report',asOf:'2027-01-01',note:'Not available yet'}]}}}], '2026-12-29');
 assert.equal(future.sectors[0].label,'Sector Unavailable');
});


test('only the pension product uses its existing orange slot instead of the adjacent purple stock color',()=>{
 const inputs=[['ETF','Equities',240],['Bond','Fixed Income',200],['Pension Plan','Pension',180],['Stock','Equities',130]].map(([productType,assetClass,valueUsd],i)=>({assetId:String(i),label:String(productType),productType:String(productType),assetClass:String(assetClass),valueUsd:Number(valueUsd),currency:'USD',unrealizedGainUsd:0}));
 const data=buildPortfolioDistribution(inputs);
 assert.equal(data.products.find(r=>r.label==='Pension Plan')?.color,'#ff850d');
 assert.equal(data.products.find(r=>r.label==='Stock')?.color,'#ad80f8');
 assert.equal(data.products.find(r=>r.label==='ETF')?.color,'#4285ff');
 assert.equal(data.assets.find(r=>r.label==='Pension Plan')?.color,'#a995ff');
});
