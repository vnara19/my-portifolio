import test from 'node:test';
import assert from 'node:assert/strict';
import {countryExposure,validateCountryWeights,holdingCountryMetadata,countryExposureAt,OTHER_COUNTRY,NO_COUNTRY,normalizeCountry} from '../../src/modules/portfolio/domain/country-exposure';
import {buildPortfolioDistribution} from '../../src/modules/portfolio/domain/portfolio-distribution';
import {parseEuropeanFundCountries,parseUsFundCountries,parseCompanyCountry,parseFtFundIsin,justEtfMoreCountriesPath} from '../../src/modules/quotes/domain/fund-countries';
const source={label:'Fund holdings',asOf:'2026-11-30',note:'Whole-fund weights'};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
test('partial country disclosures preserve unknown exposure rather than scaling known holdings up',()=>{
 const result=validateCountryWeights([{country:'US',weight:60},{country:'JP',weight:20},{country:'Other',weight:20}],source)!;
 assert.deepEqual(result.weights,[{country:'United States',weight:60},{country:'Japan',weight:20},{country:OTHER_COUNTRY,weight:20}]);
 for(const rows of [[{country:'US',weight:101}],[{country:'US',weight:70},{country:'USA',weight:30}],[{country:'US',weight:NaN}],[{country:'Unknown',weight:100}]])assert.equal(validateCountryWeights(rows,source),null);
 assert.equal(normalizeCountry('UK'),'United Kingdom');assert.equal(normalizeCountry('United States of America'),'United States');
});
test('portfolio geography reconciles in USD, EUR and BRL including unknown and non-geographic assets',()=>{
 for(const rate of [1,.9,5]){
  const holdings=[{assetId:'fund',valueUsd:100*rate,countryExposure:validateCountryWeights([{country:'US',weight:60},{country:'JP',weight:20}],source)!},
   {assetId:'bond',valueUsd:50*rate,countryExposure:countryExposure('IE',source)!},
   {assetId:'btc',valueUsd:30*rate,...holdingCountryMetadata({assetType:'crypto',quoteSymbol:'BTC',valueCurrency:'USD'})},
   {assetId:'unknown',valueUsd:20*rate}].map(row=>({...row,label:row.assetId,assetClass:'',productType:'',currency:'USD',unrealizedGainUsd:null}));
  const distribution=buildPortfolioDistribution(holdings),rows=distribution.countries;
  close(rows.reduce((s,row)=>s+row.valueUsd,0),200*rate);close(rows.reduce((s,row)=>s+row.share,0),100);
  close(rows.find(row=>row.key==='United States')!.share,30);
  close(rows.find(row=>row.key===OTHER_COUNTRY)!.share,20);
  close(rows.find(row=>row.key===NO_COUNTRY)!.share,15);
  close(distribution.assets.reduce((s,row)=>s+row.valueUsd,0),200*rate);
 }
});
test('direct holdings use the issuer, never currency, listing suffix or a flexible fund account country',()=>{
 const bond={assetType:'international-bond',productType:'Bonds',quoteSymbol:null,issuerCountry:'Germany',valueCurrency:'USD'};
 assert.equal(holdingCountryMetadata(bond).countryExposure?.weights[0].country,'Germany');
 assert.equal(holdingCountryMetadata({...bond,assetType:'savings',savingsFund:true,issuerCountry:'Ireland'}).countryExposure,undefined);
 for(const symbol of ['AAPL','SAP.DE'])assert.equal(holdingCountryMetadata({assetType:'eu-market',productType:'Stock',quoteSymbol:symbol,valueCurrency:'EUR'}).countrySecurity?.kind,'stock');
 assert.equal(holdingCountryMetadata({assetType:'eu-market',productType:'ETF',quoteSymbol:'FUTURE.DE',valueCurrency:'EUR'}).countrySecurity?.kind,'fund');
 assert.equal(holdingCountryMetadata({assetType:'treasury',quoteSymbol:'TD:1',valueCurrency:'BRL'}).countryExposure?.weights[0].country,'Brazil');
});
test('US ETF parser uses full countries_pct, validates identity and does not infer a domestic mandate',()=>{
 const payload={ticker:'VXUS',holdings_as_of:'2026-07-31',breakdown:{countries_pct:{JP:40,GB:30,US:1}}};
 const result=parseUsFundCountries(payload,'VXUS','2026-12-15T00:00:00Z')!;
 close(result.weights.find(row=>row.country===OTHER_COUNTRY)!.weight,29);
 assert.equal(parseUsFundCountries(payload,'VOO','2026-12-15'),null);
 assert.equal(countryExposureAt(result,'2026-06-30'),null);
 assert.ok(countryExposureAt(result,'2026-12-15'));
});
const row=(name:string,weight:number)=>`<tr data-testid="etf-holdings_countries_row"><td data-testid="tl_etf-holdings_countries_value_name">${name}</td><td><span data-testid="tl_etf-holdings_countries_value_percentage">${weight}%</span></td></tr>`;
test('European fund parser takes the expanded country table and dated exposure, excluding domicile',()=>{
 const isin='IE00BK5BQT80',page=`${isin}<p>Domicile Ireland</p><div data-testid="tl_etf-holdings_reference-date">As of 31/10/2026</div>${row('United States',60)}${row('Other',40)}`;
 const result=parseEuropeanFundCountries(page,isin,'2026-12-15',row('United States',60)+row('Japan',10)+row('United Kingdom',5)+row('Other',25))!;
 assert.equal(result.sources[0].asOf,'2026-10-31');assert.equal(result.weights.length,4);assert.ok(!result.weights.some(row=>row.country==='Ireland'));
 assert.equal(parseEuropeanFundCountries(page,'IE00BM67HT60','2026-12-15'),null);
 assert.equal(parseEuropeanFundCountries(page.replace('31/10/2026','31/02/2026'),isin,'2026-12-15'),null);
 const path=`/en/etf-profile.html?0-1.0-holdingsSection-countries-loadMoreCountries&isin=${isin}&_wicket=1`;
 assert.equal(justEtfMoreCountriesPath(`"u":"${path}"`,isin),path);
 assert.equal(justEtfMoreCountriesPath('"u":"https://invalid/holdingsSection-countries-loadMoreCountries"',isin),null);
 assert.equal(parseFtFundIsin(`<div class="mod-tearsheet-overview__header__symbol"><span>VWCE:GER:EUR</span></div><th>ISIN</th><td>${isin}</td>`,'VWCE:GER:EUR'),isin);
 assert.equal(parseFtFundIsin(`<th>ISIN</th><td>${isin}</td>`,'OTHER:GER:EUR'),null);
});
test('company profile requires the exact equity identity and never treats fund domicile as exposure',()=>{
 const payload={quoteSummary:{result:[{assetProfile:{country:'Germany'},quoteType:{symbol:'SAP.DE',quoteType:'EQUITY'}}]}};
 assert.equal(parseCompanyCountry(payload,'SAP.DE','2026-12-15')?.weights[0].country,'Germany');
 assert.equal(parseCompanyCountry(payload,'AAPL','2026-12-15'),null);
 assert.equal(parseCompanyCountry({quoteSummary:{result:[{...payload.quoteSummary.result[0],quoteType:{symbol:'SAP.DE',quoteType:'ETF'}}]}},'SAP.DE','2026-12-15'),null);
});


test('US bond fund countries are whole-fund weights, with cash and undisclosed debt left in Other',()=>{
 const result=parseUsFundCountries({ticker:'BND',holdings_as_of:'2026-09-30',breakdown:null,fixed_income:{by_country:[{country:'US',pct:92.36},{country:'CA',pct:1.1},{country:null,pct:1.65}]}},'BND','2026-12-15')!;
 close(result.weights.find(row=>row.country==='United States')!.weight,92.36);
 close(result.weights.find(row=>row.country===OTHER_COUNTRY)!.weight,6.54);
});


test('physical metal trusts remain non-geographic and company profiles cannot leak into earlier dates',()=>{
 const result=parseUsFundCountries({ticker:'GLD',holdings_as_of:'2026-06-30',holdings_kind:'commodity',structure:'Physical metal trust',composition:[{kind:'physical_metal',pct:100}],breakdown:null},'GLD','2026-12-15')!;
 assert.equal(result.weights[0].country,NO_COUNTRY);
 const company=countryExposure('US',{label:'Profile',retrievedAt:'2026-12-15T12:00:00Z',note:'Current profile'})!;
 assert.equal(countryExposureAt(company,'2026-11-30'),null);
});
