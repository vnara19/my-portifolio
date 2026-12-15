import {z} from "zod";
import {countryExposure,nonCountryExposure,validateCountryWeights,type CountryExposure} from "@/modules/portfolio/domain/country-exposure";
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
const text=(value:string)=>value.replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&nbsp;/g," ").replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();
const usSchema=z.object({ticker:z.string(),holdings_as_of:day,holdings_kind:z.string().optional(),structure:z.string().optional(),composition:z.array(z.object({kind:z.string(),pct:z.number().nullable()})).optional(),
 breakdown:z.object({countries_pct:z.record(z.string(),z.number().finite().min(0).max(100))}).nullable().optional(),
 fixed_income:z.object({by_country:z.array(z.object({country:z.string().nullable(),pct:z.number().finite().min(0).max(100)}))}).nullable().optional()});
export function parseUsFundCountries(payload:unknown,symbol:string,retrievedAt:string):CountryExposure|null{
 const parsed=usSchema.safeParse(payload);if(!parsed.success||parsed.data.ticker!==symbol)return null;
 if(parsed.data.holdings_kind==="commodity"&&parsed.data.structure==="Physical metal trust"&&parsed.data.composition?.length===1&&parsed.data.composition[0].kind==="physical_metal"&&parsed.data.composition[0].pct===100){
  return {...nonCountryExposure(),sources:[{label:`${symbol} · TickerInside`,url:`https://tickerinside.com/api/v1/fund/${symbol.toLowerCase()}.json`,asOf:parsed.data.holdings_as_of,retrievedAt,note:"Disclosed physical metal holding; not assigned to the trust's domicile. CC BY 4.0; TickerInside attribution."}]};
 }
 const rows=[...Object.entries(parsed.data.breakdown?.countries_pct??{}).map(([country,weight])=>({country,weight})),
  ...(parsed.data.fixed_income?.by_country??[]).map(row=>({country:row.country??"Other",weight:row.pct}))];
 const merged=new Map<string,number>();
 for(const row of rows)merged.set(row.country,(merged.get(row.country)??0)+row.weight);
 return validateCountryWeights([...merged].map(([country,weight])=>({country,weight})),{
  label:`${symbol} · TickerInside`,url:`https://tickerinside.com/api/v1/fund/${symbol.toLowerCase()}.json`,asOf:parsed.data.holdings_as_of,retrievedAt,
  note:"Whole-fund country weights from issuer files or SEC filings, as classified by TickerInside. Unclassified holdings and undisclosed countries remain Other. CC BY 4.0; TickerInside attribution."});
}
export function parseCompanyCountry(payload:unknown,symbol:string,retrievedAt:string):CountryExposure|null{
 const schema=z.object({quoteSummary:z.object({result:z.array(z.object({assetProfile:z.object({country:z.string()}),quoteType:z.object({symbol:z.string(),quoteType:z.literal("EQUITY")})})).min(1)})});
 const result=schema.safeParse(payload);if(!result.success)return null;
 const row=result.data.quoteSummary.result[0];if(row.quoteType.symbol!==symbol)return null;
 return countryExposure(row.assetProfile.country,{label:`${symbol} · Yahoo Finance company profile`,url:`https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}/profile/`,retrievedAt,note:"Company profile country, not the trading venue, incorporation jurisdiction or geographic revenue breakdown. Current profile; no historical domicile series is supplied."});
}
export function parseFtFundIsin(page:string,query:string):string|null{
 // A redirect to a different share class must not silently select a different instrument.
 const selected=/<div[^>]*class="mod-tearsheet-overview__header__symbol"[^>]*>\s*<span[^>]*>([^<]+)<\/span>/.exec(page)?.[1];
 if(selected!==query)return null;
 return /<th[^>]*>\s*ISIN\s*<\/th>\s*<td[^>]*>\s*([A-Z]{2}[A-Z0-9]{9}\d)\s*<\/td>/i.exec(page)?.[1]??null;
}
export function justEtfMoreCountriesPath(page:string,isin:string):string|null{
 const path=/"u":"([^"\n]*holdingsSection-countries-loadMoreCountries[^"\n]*)"/.exec(page)?.[1]?.replace(/&amp;/g,"&");
 return path?.startsWith("/en/etf-profile.html?")&&path.includes(`isin=${isin}`)?path:null;
}
export function parseEuropeanFundCountries(page:string,isin:string,retrievedAt:string,expanded?:string):CountryExposure|null{
 if(!page.includes(isin))return null;
 const stamp=/data-testid="tl_etf-holdings_reference-date"[^>]*>\s*As of (\d{2})\/(\d{2})\/(\d{4})/.exec(page);
 if(!stamp)return null;
 const asOf=`${stamp[3]}-${stamp[2]}-${stamp[1]}`;if(!day.safeParse(asOf).success)return null;
 const extract=(html:string)=>[...html.matchAll(/<tr\b[^>]*data-testid="etf-holdings_countries_row"[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(match=>{
  const country=/data-testid="tl_etf-holdings_countries_value_name"[^>]*>([\s\S]*?)<\/td>/.exec(match[1]);
  const weight=/data-testid="tl_etf-holdings_countries_value_percentage"[^>]*>\s*(\d+(?:\.\d+)?)%/.exec(match[1]);
  return country&&weight?[{country:text(country[1]),weight:Number(weight[1])}]:[];
 });
 const original=extract(page),extra=expanded?extract(expanded):[];
 const rows=extra.length>original.length?extra:original;
 return validateCountryWeights(rows,{label:`${isin} · justETF`,url:`https://www.justetf.com/en/etf-profile.html?isin=${isin}`,asOf,retrievedAt,
  note:"Published country allocation of underlying investments, not the fund's domicile. The source's Other category and any unclassified remainder stay Other. Partial disclosure is not scaled up."});
}
