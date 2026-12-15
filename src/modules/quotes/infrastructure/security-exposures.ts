import {unstable_cache} from 'next/cache';
import type {CountryExposure,CountrySecurity} from '@/modules/portfolio/domain/country-exposure';
import type {FixedIncomeExposure} from '@/modules/portfolio/domain/fixed-income-exposure';
import {marketIdentity} from '@/modules/portfolio/domain/market-assets';
import {parseUsFundCountries} from '../domain/fund-countries';
import {parseIsharesFixedIncome,parseUsFixedIncome} from '../domain/fund-fixed-income';
import {readPublicExposurePage,readSecurityCountries,resolveEuropeanFundIsin} from './fund-countries';
export type SecurityExposures={countries:CountryExposure|null;fixedIncome:FixedIncomeExposure|null};
export async function readSecurityExposures(security:CountrySecurity,income:boolean):Promise<SecurityExposures>{
 const now=new Date().toISOString();
 if(security.kind==='fund'&&/^[A-Z0-9][A-Z0-9-]{0,14}$/.test(security.symbol)){
  const {body}=await readPublicExposurePage(`https://tickerinside.com/api/v1/fund/${security.symbol.toLowerCase()}.json`),payload:unknown=JSON.parse(body);
  return {countries:parseUsFundCountries(payload,security.symbol,now),fixedIncome:income?parseUsFixedIncome(payload,security.symbol,now):null};
 }
 const [countries,fixedIncome]=await Promise.allSettled([readSecurityCountries(security),income?readEuropeanFixedIncome(security):Promise.resolve(null)]);
 if(countries.status==='rejected'&&(!income||fixedIncome.status==='rejected'))throw new Error('Public exposure providers unavailable');
 return {countries:countries.status==='fulfilled'?countries.value:null,fixedIncome:fixedIncome.status==='fulfilled'?fixedIncome.value:null};
}
export async function readEuropeanFixedIncome(security:CountrySecurity){
 // Reviewed issuer references are independent of the listing's currency and country.
 let reference;try{reference=marketIdentity('eu-market',security.symbol,{currency:security.currency??'EUR',name:security.symbol,instrumentType:'ETF',exchange:null});}catch{return null;}
 const isin=reference.isin??await resolveEuropeanFundIsin(security);if(!isin)return null;
 const source=reference.source;
 const issuer=/^https:\/\/www\.ishares\.com\/[^\s]*\/(?:products|prodotti)\/(\d+)\//.exec(source);
 if(!issuer)return null;
 const issuerUrl=`https://www.ishares.com/uk/individual/en/products/${issuer[1]}/${source.split("/").at(-1)}`;
 const {fetchProvider}=await import('./http');const {limitedBytes}=await import('@/lib/request-body');
 const response=await fetchProvider(issuerUrl,{headers:{'user-agent':'Mozilla/5.0 (compatible; my-portfolio/1.0)'},cache:'no-store',signal:AbortSignal.timeout(6000)});
 if(!response.ok){await response.body?.cancel();throw new Error('Issuer exposure unavailable');}
 const page=new TextDecoder().decode(await limitedBytes(response.body,6_000_000));
 return parseIsharesFixedIncome(page,isin,issuerUrl,new Date().toISOString());
}
/** Public breakdowns only. Daily cache; failures are retried instead of stored as valid data. */
export const getSecurityExposures=unstable_cache(readSecurityExposures,['security-exposures-v1'],{revalidate:86400});
