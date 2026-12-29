import {fetchJson} from './http';
/** Issuer market capitalization in USD, only for an exact U.S. equity symbol. */
export function nasdaqCapitalization(payload:unknown,symbol:string):number|null{
 if(!payload||typeof payload!=='object')return null;
 const data=(payload as {data?:{symbol?:unknown;summaryData?:{MarketCap?:{value?:unknown}}}}).data;
 if(data?.symbol!==symbol)return null;
 const raw=data.summaryData?.MarketCap?.value;if(typeof raw!=='string'||!/^\d{1,3}(?:,\d{3})*(?:\.\d+)?$|^\d+(?:\.\d+)?$/.test(raw))return null;
 const value=Number(raw.replaceAll(',',''));return Number.isFinite(value)&&value>0?value:null;
}
export async function fetchNasdaqCapitalization(symbol:string){
 if(!/^[A-Z][A-Z0-9-]{0,14}$/.test(symbol))return null;
 try{return nasdaqCapitalization(await fetchJson(new URL(`https://api.nasdaq.com/api/quote/${encodeURIComponent(symbol)}/summary?assetclass=stocks`),{headers:{'user-agent':'Mozilla/5.0','accept':'application/json'}},{timeoutMs:4000}),symbol);}catch{return null;}
}
