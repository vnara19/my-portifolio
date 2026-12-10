import { withTreasuryIndexes } from './us-treasury-indexes';
import { z } from 'zod';
import { fetchJson } from './http';
import { treasuryCusip } from './bond-reference';
import { bondDay, bondTermDay, internationalBondSchema, type InternationalBond } from '@/modules/portfolio/domain/international-bond';
import { treasuryCouponDates, treasuryAccrued, treasuryCouponAmount, treasuryMarketValue, mergeTreasuryObservation, type TreasuryMarket } from '@/modules/portfolio/domain/us-treasury-market';
import { readUsTreasuryPrices } from './us-treasury-prices';

type OfficialTerms = Omit<TreasuryMarket,'observations'> & {maturityDate:string};
const cached = new Map<string, {until:number; promise:Promise<OfficialTerms | null>}>();
/** The original dated date is required: a reopening's issue date is not its interest start. */
export function parseTreasuryMarketTerms(value: unknown, cusip: string): Omit<TreasuryMarket,'observations'> | null {
  const parsed = z.object({data:z.array(z.record(z.string(),z.string().nullable()))}).safeParse(value);
  const row = parsed.success ? parsed.data.data[0] : null;
  if (!row || row.cusip !== cusip || !['Yes','No'].includes(row.inflation_index_security ?? '') || !['Yes','No'].includes(row.floating_rate ?? '') || (row.callable !== 'No' && !(row.security_type==='Bill'&&(row.callable==='null'||row.callable===null))) || !bondTermDay.safeParse(row.dated_date && row.dated_date !== 'null' ? row.dated_date : row.issue_date).success || !bondDay.safeParse(row.maturity_date).success) return null;
  if (row.security_type === 'Bill') return {securityType:'Bill',couponRate:'0',datedDate:(row.dated_date && row.dated_date !== 'null' ? row.dated_date : row.issue_date)!,firstCouponDate:null};
  if (row.floating_rate === 'Yes') {
    if (row.inflation_index_security !== 'No' || row.security_type !== 'Note' || row.int_payment_frequency !== 'Quarterly' || row.first_int_period !== 'Normal' || !bondTermDay.safeParse(row.first_int_payment_date).success) return null;
    const terms = {securityType:'FRN' as const,couponRate:'0',datedDate:row.dated_date!,firstCouponDate:row.first_int_payment_date!};
    try {treasuryCouponDates({...terms, observations:[]}, row.maturity_date!);} catch {return null;}
    return terms;
  }
  if (!['Note','Bond'].includes(row.security_type ?? '') || row.int_payment_frequency !== 'Semi-Annual' || row.first_int_period !== 'Normal' || !bondTermDay.safeParse(row.first_int_payment_date).success || !/^\d+(?:\.\d+)?$/.test(row.int_rate ?? '') || Number(row.int_rate) <= 0 || Number(row.int_rate) > 100) return null;
  if(row.inflation_index_security==='Yes'&&(!/^\d+(?:\.\d+)?$/.test(row.ref_cpi_on_dated_date??'')||Number(row.ref_cpi_on_dated_date)<=0))return null;
  const terms = {...(row.inflation_index_security==='Yes'?{inflationBaseCpi:row.ref_cpi_on_dated_date!}:{}),securityType:row.inflation_index_security === 'Yes' ? 'TIPS' as const : row.security_type as 'Note'|'Bond',couponRate:row.int_rate!,datedDate:row.dated_date!,firstCouponDate:row.first_int_payment_date!};
  try {treasuryCouponDates({...terms, observations:[]},row.maturity_date!);} catch {return null;}
  return terms;
}
export function readTreasuryMarketTerms(identifier: string) {
  const cusip = treasuryCusip(identifier);
  if (!cusip) return Promise.resolve(null);
  const entry = cached.get(cusip); if(entry && entry.until > Date.now()) return entry.promise;
  const promise = (async()=>{
    const url = new URL('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query');
    url.searchParams.set('filter',`cusip:eq:${cusip}`); url.searchParams.set('sort','auction_date'); url.searchParams.set('page[size]','1');
    const value=await fetchJson(url,undefined,{timeoutMs:8000});
    const row=(value as {data?:{maturity_date?:string}[]}).data?.[0];
    const terms=parseTreasuryMarketTerms(value,cusip);
    return terms && row?.maturity_date ? {...terms,maturityDate:row.maturity_date} : null;
  })();
  if(cached.size>200)cached.clear();cached.set(cusip,{until:Date.now()+3600000,promise});
  promise.catch(()=>cached.delete(cusip));return promise;
}
/** Server-owned prices and terms. A client cannot supply a market price or opt a corporate bond into this path. */
export async function prepareTreasuryMarket(bond: InternationalBond, today: string, boundaryDates: string[] = []): Promise<InternationalBond> {
  if(bond.currency!=='USD'||bond.issuerCountry!=='United States'||bond.family!=='Sovereign'||!['Fixed','Zero','Inflation','Floating'].includes(bond.structure)) throw new Error('Market pricing requires verified U.S. Treasury terms.');
  const cusip=treasuryCusip(bond.identifier),terms=await readTreasuryMarketTerms(bond.identifier);
  if(!cusip||!terms||!('maturityDate' in terms)||terms.maturityDate!==bond.maturityDate||terms.datedDate>bond.settlementDate)throw new Error('Official Treasury terms could not be verified. Keep this security at purchase cost.');
  if(bond.structure !== (terms.securityType==='Bill'?'Zero':terms.securityType==='TIPS'?'Inflation':terms.securityType==='FRN'?'Floating':'Fixed'))throw new Error('The Treasury structure differs from its official terms.');
  if(['Note','Bond'].includes(terms.securityType)&&(!bond.fixedCoupon||Number(bond.fixedCoupon.annualRate)!==Number(terms.couponRate)||bond.fixedCoupon.frequency!==2))throw new Error('Use the official semi-annual Treasury coupon rate.');
  const cutoffs=new Set([bond.settlementDate,today,...boundaryDates.filter(day=>day>=bond.settlementDate&&day<=today),...treasuryCouponDates({...terms,observations:[]},bond.maturityDate!).filter(day=>day>bond.settlementDate&&day<=today)]);
  const latest=(await readUsTreasuryPrices(today)).find(point=>point.cusip===cusip);
  if(!latest)throw new Error('No current Treasury price is available. Keep purchase-cost tracking.');
  const previous=new Date(Date.parse(latest.quoteDate)-86400000).toISOString().slice(0,10);if(previous>=bond.settlementDate)cutoffs.add(previous);
  // Month-end coverage keeps carried holdings dated. Do not interpolate daily prices between observations.
  for(let day=new Date(`${bond.settlementDate.slice(0,7)}-01T00:00:00Z`);;){
    const end=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,0)).toISOString().slice(0,10);
    if(end>=today)break;if(end>=bond.settlementDate)cutoffs.add(end);
    day=new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,1));
  }
  if(cutoffs.size>125)throw new Error('This purchase needs more historical prices than can be loaded at once. Keep purchase-cost tracking.');
  let market:TreasuryMarket={...await withTreasuryIndexes(terms,cusip,bond.settlementDate,today),observations:[]};
  const dates=[...cutoffs].sort();
  for(let i=0;i<dates.length;i+=3){
    const results=await Promise.all(dates.slice(i,i+3).map(async date=>{
      const point=(await readUsTreasuryPrices(date)).find(row=>row.cusip===cusip);
      if(!point||point.maturityDate!==bond.maturityDate||point.type!==terms.securityType||(terms.securityType!=='FRN'&&Number(point.couponRate)!==Number(terms.couponRate)))throw new Error(`No verified Treasury price is available for ${date}. Keep this security at purchase cost.`);
      return {...point,through:date};
    }));
    for(const point of results)if(point.quoteDate>=bond.settlementDate)market=mergeTreasuryObservation(market,{date:point.quoteDate,cleanPricePer100:point.referenceBidPer100,through:point.through});
  }
  if(!market.observations.length||market.observations[0].date>bond.settlementDate)throw new Error('No purchase-date Treasury price is available. Use a valid settlement date or keep purchase-cost tracking.');
  const ready={...bond,treasuryMarket:market};
  for(const date of dates) treasuryMarketValue(ready,date,bond.faceAmount);
  for(const date of treasuryCouponDates(market,bond.maturityDate!).filter(day=>day>bond.settlementDate&&day<=today)) treasuryCouponAmount(ready,bond.faceAmount,date);
  treasuryAccrued(market,bond.maturityDate!,today,bond.faceAmount);
  return internationalBondSchema.parse({...bond,...(['Note','Bond'].includes(terms.securityType)?{fixedCoupon:{annualRate:terms.couponRate,frequency:2,anchorDate:treasuryCouponDates(market,bond.maturityDate!).find(date=>date>bond.settlementDate)??bond.maturityDate!,dayCount:'Manual',accrualStartDate:terms.datedDate}}:{}),valuationMode:'Market',treasuryMarket:market});
}
