import {unstable_cache} from "next/cache";
import {limitedBytes} from "@/lib/request-body";
import {EUROPEAN_LISTINGS} from "@/modules/portfolio/domain/market-assets";
import type {CountrySecurity} from "@/modules/portfolio/domain/country-exposure";
import {justEtfMoreCountriesPath,parseCompanyCountry,parseEuropeanFundCountries,parseFtFundIsin,parseUsFundCountries} from "../domain/fund-countries";
import {fetchProvider} from "./http";
import {readYahooSummary} from "./yahoo-fund-sectors";
const headers={"user-agent":"Mozilla/5.0 (compatible; my-portfolio/1.0)"};
export async function readPublicExposurePage(url:string,cookie?:string,ajax=false){
 const response=await fetchProvider(url,{headers:{...headers,...(ajax?{"Wicket-Ajax":"true","X-Requested-With":"XMLHttpRequest","Wicket-Ajax-BaseURL":"etf-profile.html"}:{}),...(cookie?{cookie}:{} )},cache:"no-store",signal:AbortSignal.timeout(4500)});
 if(!response.ok){await response.body?.cancel();throw new Error("Country source unavailable");}
 const body=new TextDecoder().decode(await limitedBytes(response.body,3_000_000));
 return {body,cookie:response.headers.getSetCookie().map(row=>row.split(";")[0]).join("; ")};
}
const exchanges:Record<string,string>={DE:"GER",L:"LSE",PA:"PAR",MI:"MIL",AS:"AEX",F:"FRA",MU:"MUN",SG:"STU",SW:"SWX",VI:"VIE",BR:"BRU",LS:"LIS",MC:"MCE",ST:"STO",HE:"HEX",CO:"CPH",OL:"OSL",IR:"ISE",BE:"BER",WA:"WSE"};
/** Only public instrument metadata is cached; portfolios and balances never enter this cache. */
export async function readSecurityCountries(security:CountrySecurity){
 const retrievedAt=new Date().toISOString();
 if(security.kind==="stock")return parseCompanyCountry(await readYahooSummary(security.symbol.replace(/\.SAO$/,".SA"),"assetProfile,quoteType"),security.symbol.replace(/\.SAO$/,".SA"),retrievedAt);
 if(/^[A-Z0-9][A-Z0-9-]{0,14}$/.test(security.symbol)){
  const {body}=await readPublicExposurePage(`https://tickerinside.com/api/v1/fund/${security.symbol.toLowerCase()}.json`);
  return parseUsFundCountries(JSON.parse(body),security.symbol,retrievedAt);
 }
 const isin=await resolveEuropeanFundIsin(security);
 if(!isin)return null;
 return readEuropeanCountries(isin,retrievedAt);
}
export async function resolveEuropeanFundIsin(security:CountrySecurity){
 let isin=security.isin??EUROPEAN_LISTINGS.find(row=>row.symbol===security.symbol)?.isin;
 if(!isin){
  const [ticker,suffix]=security.symbol.split(".");const exchange=exchanges[suffix];
  if(!exchange)return null;
  const query=`${ticker}:${exchange}:${security.currency??"EUR"}`;
  const {body}=await readPublicExposurePage(`https://markets.ft.com/data/etfs/tearsheet/summary?s=${encodeURIComponent(query)}`);
  isin=parseFtFundIsin(body,query)??undefined;
 }
 if(!isin||!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin))return null;
 return isin;
}
export async function readEuropeanCountries(isin:string,retrievedAt:string){
 const {body,cookie}=await readPublicExposurePage(`https://www.justetf.com/en/etf-profile.html?isin=${isin}`);
 const more=justEtfMoreCountriesPath(body,isin);
 let expanded:string|undefined;
 if(more)try{expanded=(await readPublicExposurePage(`https://www.justetf.com${more}`,cookie,true)).body;}catch{/* Keep the original country table when Show more is unavailable. */}
 return parseEuropeanFundCountries(body,isin,retrievedAt,expanded);
}
export const getSecurityCountries=unstable_cache(readSecurityCountries,["public-country-composition-v1"],{revalidate:86400});
