import {portfolioLedgerRows} from '../../src/modules/portfolio/domain/portfolio-ledger';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {internationalBondSchema,newInternationalBondSchema,bondValue} from '../../src/modules/portfolio/domain/international-bond';
import {treasuryAccrued,treasuryCouponDates,treasuryMarketValue,treasuryEntitlements,treasuryDailyWindowCovered,mergeTreasuryObservation,type TreasuryMarket} from '../../src/modules/portfolio/domain/us-treasury-market';
import {bondReportingUnitPrice} from '../../src/modules/portfolio/domain/bond-performance';
import {parseTreasuryMarketTerms,prepareTreasuryMarket} from '../../src/modules/quotes/infrastructure/us-treasury-market';
import {timeWeightedReturns} from '../../src/modules/portfolio/domain/time-weighted-return';
import {dailyOpenGain} from '../../src/modules/portfolio/domain/overview-performance-metrics';
import {portfolioGains} from '../../src/modules/portfolio/domain/portfolio-gains';
const market:TreasuryMarket={securityType:'Note',couponRate:'4',datedDate:'2025-11-15',firstCouponDate:'2026-05-15',observations:[{date:'2026-11-16',cleanPricePer100:'99'},{date:'2026-12-04',cleanPricePer100:'99'}]};
function note(){return internationalBondSchema.parse({type:'international-bond',identifier:'91282CJE2',issuer:'U.S. Treasury',issuerCountry:'United States',family:'Sovereign',currency:'USD',structure:'Fixed',faceAmount:'10000',faceValuePerBond:'1000',settlementDate:'2026-11-16',maturityDate:'2027-11-15',totalPaid:'9901.10',accruedInterestPaid:'1.10',fixedCoupon:{annualRate:'4',frequency:2,anchorDate:'2027-05-15',dayCount:'Manual'},valuationMode:'Market',treasuryMarket:market,quotes:[]});}
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
test('Treasury Actual/Actual uses the real semiannual denominator, with no future interest',()=>{
 close(treasuryAccrued(market,'2027-11-15','2026-12-04','10000').toNumber(),20.9945);
 assert.equal(treasuryAccrued(market,'2027-11-15','2027-05-15','10000').toString(),'0');
 assert.equal(treasuryAccrued(market,'2027-11-15','2027-11-15','10000').toString(),'0');
 assert.throws(()=>treasuryAccrued(market,'2027-11-15','2025-11-14','10000'));
});
test('month-end coupon dates preserve April/October and leap-year February/August',()=>{
 const april={...market,datedDate:'2025-10-31',firstCouponDate:'2026-04-30'};
 assert.deepEqual(treasuryCouponDates(april,'2027-10-31'),['2026-04-30','2026-10-31','2027-04-30','2027-10-31']);
 const leap={...market,datedDate:'2023-08-31',firstCouponDate:'2024-02-29'};
 assert.deepEqual(treasuryCouponDates(leap,'2025-08-31'),['2024-02-29','2024-08-31','2025-02-28','2025-08-31']);
 assert.throws(()=>treasuryCouponDates({...market,datedDate:'2025-11-14'},'2027-11-15'));
});
test('clean market price scales by nominal principal, adds accrued once and converts all three currencies',()=>{
 const bond=note(),native=9900+20.9945;
 close(treasuryMarketValue(bond,'2026-12-04','10000').total.toNumber(),native);
 assert.equal(bondValue(bond,'2026-12-04','5').totalBrl.toNumber(),Math.round(native*5*100)/100);
 for(const [currency,divisor] of [['USD',5],['EUR',6],['BRL',1]] as const){
  assert.ok(Math.abs(bondReportingUnitPrice(bond,'2026-12-04',5,divisor)!*10000-native*5/divisor)<0.0001);
  assert.ok(currency);
 }
 close(bondValue(bond,'2026-12-04','5','5000').totalBrl.toNumber(),Math.round(native*2.5*100)/100);
 assert.throws(()=>treasuryMarketValue(bond,'2026-11-15','10000'));
 assert.equal(bondReportingUnitPrice(bond,'2026-11-30',5,5),null);
});
test('a Bill has no coupon accrual and returns nominal principal at maturity, not its purchase price',()=>{
 const bond=internationalBondSchema.parse({...note(),structure:'Zero',fixedCoupon:undefined,accruedInterestPaid:'0',totalPaid:'9700',treasuryMarket:{...market,securityType:'Bill',couponRate:'0',firstCouponDate:null,observations:[{date:'2026-11-16',cleanPricePer100:'97.5'}]}});
 assert.equal(treasuryMarketValue(bond,'2026-11-16','10000').total.toString(),'9750');
 assert.equal(treasuryMarketValue(bond,'2027-11-15','10000').total.toString(),'10000');
 assert.deepEqual(treasuryEntitlements(bond,[],'2027-11-15'),[]);
});
test('coupon payout is an external distribution with unchanged units and no fake daily loss or reinvestment',()=>{
 const before=9900+200*180/181,after=9900,coupon=200;
 const twr=timeWeightedReturns([{day:'2027-05-14',value:before,flow:0},{day:'2027-05-15',value:after,flow:-coupon,inflow:0,outflow:coupon}]);
 close(twr[1].percent!,((after+coupon)/before-1)*100);
 const daily=dailyOpenGain([{units:10000,oldUnits:10000,newUnits:0,newPrincipal:null,previousPrice:before/10000,currentPrice:after/10000,distribution:coupon}]);
 close(daily.amount!,200/181);close(daily.percent!,twr[1].percent!);
 const bond=note();
 assert.deepEqual(treasuryEntitlements(bond,[{day:bond.settlementDate,kind:'CONTRIBUTION',quantity:'10000'},{day:'2027-01-02',kind:'WITHDRAWAL',quantity:'5000'}],'2027-05-15'),[{date:'2027-05-15',amountUsd:'100'}]);
 assert.deepEqual(treasuryEntitlements({...bond,settlementDate:'2027-05-15'},[{day:'2027-05-15',kind:'CONTRIBUTION',quantity:'10000'}],'2027-05-15'),[]);
 const gains=portfolioGains([{holding:'a',kind:'CONTRIBUTION',quantity:10000,amountBrl:9901.1,usdRate:1,transferId:null},{holding:'a',kind:'INCOME',quantity:0,amountBrl:200,usdRate:1,transferId:null}],[{holding:'a',quantity:10000,valueUsd:9900}]);
 close(gains.totalUsd!,198.9);
});
test('generic bonds stay at cost; inbound market payloads, wrong countries and unsupported structures are rejected',async()=>{
 const cost={...note(),treasuryMarket:undefined,valuationMode:'Cost' as const};
 assert.ok(newInternationalBondSchema.safeParse(cost).success);
 assert.equal(bondValue(cost,'2026-12-04',5).totalBrl.toString(),'49505.5');
 assert.equal(newInternationalBondSchema.safeParse(note()).success,false);
 for(const change of [{family:'Corporate'},{currency:'EUR'},{structure:'Inflation'},{issuerCountry:'Ireland'},{valuationMode:'Cost'}])assert.equal(internationalBondSchema.safeParse({...note(),...change}).success,false);
 await assert.rejects(()=>prepareTreasuryMarket({...cost,family:'Corporate'},'2026-12-04'),/conventional/);
 const merged=mergeTreasuryObservation(market,{date:'2026-12-04',cleanPricePer100:'100'});
 assert.equal(merged.observations.length,2);assert.equal(merged.observations.at(-1)?.cleanPricePer100,'100');
});
test('official terms require a verified regular coupon calendar and exclude TIPS, FRNs and irregular first coupons',()=>{
 const row={cusip:'91282CJE2',security_type:'Note',dated_date:'2025-11-15',issue_date:'2025-11-17',maturity_date:'2027-11-15',first_int_payment_date:'2026-05-15',first_int_period:'Normal',int_payment_frequency:'Semi-Annual',int_rate:'4.000000',inflation_index_security:'No',floating_rate:'No',callable:'No'};
 assert.equal(parseTreasuryMarketTerms({data:[row]},row.cusip)?.datedDate,'2025-11-15');
 for(const change of [{floating_rate:'Yes'},{inflation_index_security:'Yes'},{callable:'Yes'},{first_int_period:'Short'},{first_int_payment_date:'2026-05-14'},{cusip:'wrong'}])assert.equal(parseTreasuryMarketTerms({data:[{...row,...change}]},row.cusip),null);
 assert.equal(parseTreasuryMarketTerms({data:[{...row,security_type:'Bill',callable:'null',dated_date:'null',int_rate:'null',first_int_payment_date:'null',first_int_period:'null'}]},row.cusip)?.securityType,'Bill');
});

test('Treasury regulatory rounding reproduces the official USD 150,000 reopening example',()=>{
 const terms:TreasuryMarket={securityType:'Note',couponRate:'6.75',datedDate:'2000-05-15',firstCouponDate:'2000-11-15',observations:[]};
 assert.equal(treasuryAccrued(terms,'2005-05-15','2000-08-15','150000').toFixed(2),'2531.25');
 assert.deepEqual(internationalBondSchema.parse(JSON.parse(JSON.stringify(note()))),note());
});

test('current long-dated Treasuries retain original pre-2000 issue dates',()=>{
 const result=parseTreasuryMarketTerms({data:[{cusip:'912810EZ7',security_type:'Bond',dated_date:'1997-02-15',issue_date:'1997-02-18',maturity_date:'2027-02-15',first_int_payment_date:'1997-08-15',first_int_period:'Normal',int_payment_frequency:'Semi-Annual',int_rate:'6.625000',inflation_index_security:'No',floating_rate:'No',callable:'No'}]},'912810EZ7');
 assert.equal(result?.datedDate,'1997-02-15');
 assert.ok(internationalBondSchema.safeParse({...note(),identifier:'912810EZ7',maturityDate:'2027-02-15',fixedCoupon:{annualRate:'6.625',frequency:2,anchorDate:'2027-02-15',dayCount:'Manual'},treasuryMarket:{...result,observations:market.observations}}).success);
});

test('new complete daily windows become available despite gaps in older imported history',()=>{
 const days=Array.from({length:35},(_,i)=>({day:new Date(Date.parse('2026-11-01')+i*86400000).toISOString().slice(0,10)}));
 assert.equal(treasuryDailyWindowCovered([{day:'2025-01-01'},...days],30),true);
 const short=[{day:'2025-01-01'},...days.slice(-12)];
 assert.equal(treasuryDailyWindowCovered(short,7),true);
 assert.equal(treasuryDailyWindowCovered(short,30),false);
 assert.equal(treasuryDailyWindowCovered([{day:'2026-11-01'},{day:'2026-11-01'}],1),false);
});

test('monthly investment change includes coupons without labeling them as contributions or principal redemptions',()=>{
 const base={month:'2026-04',value:100,flow:0,opening:0,estimated:false};
 const row=portfolioLedgerRows([base,{...base,month:'2026-05',value:99,distributions:2}])[1];
 assert.equal(row.change,-1);assert.equal(row.flow,0);assert.equal(row.investmentChange,1);
 assert.equal(portfolioLedgerRows([base,{...base,month:'2026-05',value:99,distributions:null}])[1].investmentChange,null);
});
