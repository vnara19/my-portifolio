import {limitedBytes} from '@/lib/request-body';
import {fetchProvider} from './http';
import {parseUsTreasuryPrices,US_TREASURY_PRICE_SOURCE,type UsTreasuryPrice} from '../domain/us-treasury-prices';
let cache:{until:number;day:string;promise:Promise<UsTreasuryPrice[]>}|undefined;
async function read(response:Response){if(!response.ok)throw new Error('Treasury price source unavailable');return new TextDecoder().decode(await limitedBytes(response.body,2_000_000,response.headers.get('content-length')));}
/** Fixed official URLs, anonymous public form only. No account credentials or private holdings are sent. */
async function load(asOf:string){
 const signal=AbortSignal.timeout(20000);
 const current=await read(await fetchProvider(US_TREASURY_PRICE_SOURCE,{signal,cache:'no-store'}));
 const today=parseUsTreasuryPrices(current,asOf);if(today.length)return today;
 // Before publication, use the historical date offered by the official form (normally the last business day).
 const url='https://www.treasurydirect.gov/GA-FI/FedInvest/selectSecurityPriceDate';
 const response=await fetchProvider(url,{signal,cache:'no-store'});
 const cookies=response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
 const page=await read(response);
 const token=/<input\b[^>]*name="_csrf"[^>]*value="([A-Za-z0-9_-]+)"/i.exec(page)?.[1];
 const offered=/<input\b[^>]*name="priceDate"[^>]*value="(\d{4}-\d{2}-\d{2})"/i.exec(page)?.[1];
 if(!token||!offered||offered>asOf||Date.parse(asOf)-Date.parse(offered)>7*86400000)throw new Error('No current Treasury reference available');
 let result=await fetch(url,{method:'POST',redirect:'manual',signal,cache:'no-store',headers:{'content-type':'application/x-www-form-urlencoded',...(cookies?{cookie:cookies}:{})},body:new URLSearchParams({priceDate:offered,_csrf:token,submit:'Show Prices'}).toString()});
 if([302,303].includes(result.status)){
  const location=result.headers.get('location');await result.body?.cancel();
  const target=location?new URL(location,url):null;
  if(!target||target.origin!=='https://www.treasurydirect.gov'||target.pathname!=='/GA-FI/FedInvest/securityPriceDetail')throw new Error('Unexpected public Treasury form redirect');
  result=await fetchProvider(target,{signal,cache:'no-store',headers:cookies?{cookie:cookies}:{}});
 }
 const html=await read(result);
 const prices=parseUsTreasuryPrices(html,asOf);if(!prices.length)throw new Error('No dated Treasury prices available');return prices;
}
export function readUsTreasuryPrices(asOf=new Date().toISOString().slice(0,10)){
 if(cache&&cache.day===asOf&&cache.until>Date.now())return cache.promise;
 const promise=load(asOf);cache={day:asOf,until:Date.now()+300000,promise};
 promise.catch(()=>{if(cache?.promise===promise)cache=undefined;});return promise;
}
