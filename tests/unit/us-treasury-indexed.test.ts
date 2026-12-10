import {test} from 'node:test';
import assert from 'node:assert/strict';
import {internationalBondSchema,bondValue} from '../../src/modules/portfolio/domain/international-bond';
import {treasuryAccrued,treasuryCouponAmount,treasuryCouponDates,treasuryEntitlements,treasuryMarketValue,treasuryPrincipal,type TreasuryMarket} from '../../src/modules/portfolio/domain/us-treasury-market';
import {bondReportingUnitPrice} from '../../src/modules/portfolio/domain/bond-performance';
import {timeWeightedReturns} from '../../src/modules/portfolio/domain/time-weighted-return';
import {parseTreasuryIndexes,treasuryIndexRatio,readTreasuryIndexes} from '../../src/modules/quotes/infrastructure/us-treasury-indexes';
import {parseTreasuryMarketTerms} from '../../src/modules/quotes/infrastructure/us-treasury-market';
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const tips: TreasuryMarket={securityType:'TIPS',couponRate:'2',datedDate:'2025-01-15',firstCouponDate:'2025-07-15',inflationBaseCpi:'300',indexes:[{date:'2026-01-16',indexRatio:'1.09'},{date:'2026-04-15',indexRatio:'1.1'},{date:'2026-07-14',indexRatio:'1.1'},{date:'2026-07-15',indexRatio:'1.1'},{date:'2027-01-15',indexRatio:'1.12'},{date:'2028-07-15',indexRatio:'0.98'}],observations:[{date:'2026-01-16',cleanPricePer100:'99'},{date:'2026-04-15',cleanPricePer100:'99'},{date:'2026-07-14',cleanPricePer100:'99'},{date:'2026-07-15',cleanPricePer100:'99'}]};
function bond(terms=tips){return internationalBondSchema.parse({type:'international-bond',identifier:'91282CJE2',issuer:'U.S. Treasury',issuerCountry:'United States',family:'Sovereign',currency:'USD',structure:terms.securityType==='TIPS'?'Inflation':'Floating',faceAmount:'1000',faceValuePerBond:'1000',settlementDate:'2026-01-16',maturityDate:'2028-07-15',totalPaid:'1000',accruedInterestPaid:'1',valuationMode:'Market',treasuryMarket:terms,quotes:[]});}
const frn: TreasuryMarket={securityType:'FRN',couponRate:'0',datedDate:'2025-01-15',firstCouponDate:'2025-04-15',indexes:[{date:'2026-04-14',accruedPer100:'1.02'},{date:'2026-04-15',accruedPer100:'1.03'},{date:'2026-04-16',accruedPer100:'0.01'}],observations:[{date:'2026-04-14',cleanPricePer100:'100'},{date:'2026-04-15',cleanPricePer100:'100'},{date:'2026-04-16',cleanPricePer100:'100'}]};
test('TIPS applies inflation to principal and earned interest, with no floor before maturity',()=>{
 const value=treasuryMarketValue(bond(),'2026-04-15','1000');
 close(value.clean.toNumber(),1089);close(value.accrued.toNumber(),5.46962);close(value.total.toNumber(),1094.46962);
 close(treasuryCouponAmount(bond(),'1000','2026-07-15').toNumber(),11);
 const deflated={...tips,indexes:[{date:'2026-04-15',indexRatio:'0.98'}]};
 close(treasuryMarketValue(bond(deflated),'2026-04-15','1000').clean.toNumber(),970.2);
});
test('TIPS maturity floor applies only to original principal, never its final coupon',()=>{
 close(treasuryPrincipal(tips,'2028-07-15','1000').toNumber(),1000);
 close(treasuryCouponAmount(bond(),'1000','2028-07-15').toNumber(),9.8);
 close(treasuryMarketValue(bond(),'2028-07-16','1000').total.toNumber(),1000);
 close(treasuryPrincipal({...tips,indexes:[{date:'2028-07-15',indexRatio:'1.2'}]},'2028-07-15','1000').toNumber(),1200);
});
test('FRN uses published cumulative interest per 100, resets on coupon dates and pays quarterly',()=>{
 const b=bond(frn);close(treasuryMarketValue(b,'2026-04-14','1000').total.toNumber(),1010.2);
 close(treasuryAccrued(frn,b.maturityDate!,'2026-04-15','1000').toNumber(),0);
 close(treasuryMarketValue(b,'2026-04-16','1000').total.toNumber(),1000.1);
 close(treasuryCouponAmount(b,'1000','2026-04-15').toNumber(),10.3);
 assert.deepEqual(treasuryCouponDates(frn,'2026-01-15'),['2025-04-15','2025-07-15','2025-10-15','2026-01-15']);
});
test('indexed coupons use date-specific amounts, held principal and dated reporting FX in USD EUR BRL',()=>{
 for(const terms of [tips,frn]){
  const b=bond(terms),day=terms.securityType==='TIPS'?'2026-04-15':'2026-04-14',native=terms.securityType==='TIPS'?1094.46962:1010.2;
  for(const [currency,reportFx] of [['USD',5],['EUR',6],['BRL',1]] as const){
   assert.ok(currency);close(bondReportingUnitPrice(b,day,5,reportFx)!*1000,native*5/reportFx);
  }
  assert.equal(bondValue(b,day,5,'500').totalBrl.toNumber(),Math.round(native*2.5*100)/100);
 }
 assert.deepEqual(treasuryEntitlements(bond(),[{day:'2026-01-16',kind:'CONTRIBUTION',quantity:'1000'},{day:'2026-02-01',kind:'WITHDRAWAL',quantity:'500'}],'2026-07-15'),[{date:'2026-07-15',amountUsd:'5.5'}]);
});
test('TIPS and FRN coupon drops do not become false losses or reinvestment in TWR',()=>{
 for(const [b,beforeDay,afterDay] of [[bond(),'2026-07-14','2026-07-15'],[bond(frn),'2026-04-14','2026-04-15']] as const){
  const before=treasuryMarketValue(b,beforeDay,'1000').total.toNumber(),after=treasuryMarketValue(b,afterDay,'1000').total.toNumber(),coupon=treasuryCouponAmount(b,'1000',afterDay).toNumber();
  const result=timeWeightedReturns([{day:beforeDay,value:before,flow:0},{day:afterDay,value:after,flow:-coupon,inflow:0,outflow:coupon}]);
  close(result[1].percent!,((after+coupon)/before-1)*100);assert.ok(result[1].percent!>0);
 }
});
test('missing effective indexes make valuations unavailable and never use a stale or future factor',()=>{
 assert.throws(()=>treasuryMarketValue(bond(),'2026-04-16','1000'),/index unavailable/);
 assert.equal(bondReportingUnitPrice(bond(),'2026-04-16',5,5),null);
 assert.throws(()=>treasuryCouponAmount(bond(),'1000','2026-01-15'),/index unavailable/);
 assert.throws(()=>treasuryMarketValue(bond(frn),'2026-04-17','1000'),/index unavailable/);
 assert.equal(internationalBondSchema.safeParse({...bond(),treasuryMarket:{...tips,indexes:[]}}).success,false);
});
test('official index parsers distinguish effective dates, legacy columns, denominations and conflicting data',()=>{
 const row={cusip:'91282CJE2',record_date:'2026-12-09',end_of_accrual_period:'2026-04-15',int_pymt_period_accrued_int:'1.03',accr_int_per_amt:'100'};
 assert.deepEqual(parseTreasuryIndexes({data:[row]},row.cusip,'FRN'),[{date:'2026-04-15',accruedPer100:'1.03'}]);
 assert.deepEqual(parseTreasuryIndexes({data:[{cusip:row.cusip,end_of_accrual_period:'2026-04-15',accr_int_per100_pmt_period:'1.03'}]},row.cusip,'FRN'),[{date:'2026-04-15',accruedPer100:'1.03'}]);
 assert.throws(()=>parseTreasuryIndexes({data:[{...row,accr_int_per_amt:'1000'}]},row.cusip,'FRN'));
 assert.throws(()=>parseTreasuryIndexes({data:[row,{...row,int_pymt_period_accrued_int:'2'}]},row.cusip,'FRN'));
 assert.throws(()=>parseTreasuryIndexes({data:[row]},'912828V49','FRN'));
 assert.equal(treasuryIndexRatio('337.10577','300'),'1.12369');
});
test('official terms accept TIPS and FRNs without treating variable rates as fixed coupons',()=>{
 const row={cusip:'91282CJE2',security_type:'Note',dated_date:'2025-01-15',issue_date:'2025-01-15',maturity_date:'2028-07-15',first_int_payment_date:'2025-07-15',first_int_period:'Normal',int_payment_frequency:'Semi-Annual',int_rate:'2',inflation_index_security:'Yes',floating_rate:'No',callable:'No',ref_cpi_on_dated_date:'300'};
 assert.equal(parseTreasuryMarketTerms({data:[row]},row.cusip)?.securityType,'TIPS');
 const floating={...row,inflation_index_security:'No',floating_rate:'Yes',int_payment_frequency:'Quarterly',first_int_payment_date:'2025-04-15',int_rate:'null'};
 assert.equal(parseTreasuryMarketTerms({data:[floating]},row.cusip)?.securityType,'FRN');
 assert.equal(parseTreasuryMarketTerms({data:[{...row,ref_cpi_on_dated_date:'null'}]},row.cusip),null);
});
test('index fetch falls back to the official historical table without inventing missing days',async()=>{
 const original=globalThis.fetch,urls:string[]=[];
 globalThis.fetch=async input=>{const url=String(input);urls.push(url);return Response.json({data:url.includes('_v2')?[]:[{cusip:'912828V49',index_date:'2026-01-01',index_ratio:'1.2'}],meta:{'total-pages':1}});};
 try{assert.deepEqual(await readTreasuryIndexes('912828V49','TIPS','2026-01-01','2026-01-01'),[{date:'2026-01-01',indexRatio:'1.2'}]);assert.equal(urls.length,2);}finally{globalThis.fetch=original;}
});


test("TIPS adjusted accrued interest reproduces Treasury's published reopening example",()=>{
 const example:TreasuryMarket={securityType:'TIPS',couponRate:'3.625',datedDate:'1998-07-15',firstCouponDate:'1999-01-15',indexes:[{date:'1998-10-15',indexRatio:'1.01074'}],observations:[]};
 close(treasuryAccrued(example,'2008-07-15','1998-10-15','100').toNumber(),0.915983);
});
