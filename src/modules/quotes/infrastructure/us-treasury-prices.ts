import {limitedBytes} from '@/lib/request-body';
import {fetchProvider} from './http';
import {parseUsTreasuryPrices,US_TREASURY_PRICE_SOURCE,type UsTreasuryPrice} from '../domain/us-treasury-prices';
const cache=new Map<string,{until:number;promise:Promise<UsTreasuryPrice[]>}>();
async function read(response:Response){if(!response.ok)throw new Error('Treasury price source unavailable');return new TextDecoder().decode(await limitedBytes(response.body,2_000_000,response.headers.get('content-length')));}
/** Fixed official URLs, anonymous public form only. No account credentials or private holdings are sent. */
async function load(asOf:string){
 const signal=AbortSignal.timeout(20000);
 if(asOf===new Date().toISOString().slice(0,10)){
  const current=await read(await fetchProvider(US_TREASURY_PRICE_SOURCE,{signal,cache:'no-store'}));
  const today=parseUsTreasuryPrices(current,asOf);if(today.length)return today;
 }
 // Before publication, use the historical date offered by the official form (normally the last business day).
 const url='https://www.treasurydirect.gov/GA-FI/FedInvest/selectSecurityPriceDate';
 const response=await fetchProvider(url,{signal,cache:'no-store'});
 const cookies=response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
 const page=await read(response);
 const token=/<input\b[^>]*name="_csrf"[^>]*value="([A-Za-z0-9_-]+)"/i.exec(page)?.[1];
 const offered=/<input\b[^>]*name="priceDate"[^>]*value="(\d{4}-\d{2}-\d{2})"/i.exec(page)?.[1];
 if(!token||!offered)throw new Error('No Treasury reference form available');
 let requested=asOf===new Date().toISOString().slice(0,10)&&offered<=asOf?offered:asOf;
 const weekday=new Date(requested).getUTCDay();
 if(weekday===0||weekday===6)requested=new Date(Date.parse(requested)-(weekday===0?2:1)*86400000).toISOString().slice(0,10);
 for(let attempt=0;attempt<5&&Date.parse(asOf)-Date.parse(requested)<=7*86400000;attempt++){
 let result=await fetch(url,{method:'POST',redirect:'manual',signal,cache:'no-store',headers:{'content-type':'application/x-www-form-urlencoded',...(cookies?{cookie:cookies}:{})},body:new URLSearchParams({priceDate:requested,_csrf:token,submit:'Show Prices'}).toString()});
 if([302,303].includes(result.status)){
  const location=result.headers.get('location');await result.body?.cancel();
  const target=location?new URL(location,url):null;
  if(!target||target.origin!=='https://www.treasurydirect.gov'||target.pathname!=='/GA-FI/FedInvest/securityPriceDetail')throw new Error('Unexpected public Treasury form redirect');
  result=await fetchProvider(target,{signal,cache:'no-store',headers:cookies?{cookie:cookies}:{}});
 }
 const html=await read(result);
 const prices=parseUsTreasuryPrices(html,asOf);if(prices.length)return prices;
 requested=new Date(Date.parse(requested)-86400000).toISOString().slice(0,10);
 const previousWeekday=new Date(requested).getUTCDay();
 if(previousWeekday===0||previousWeekday===6)requested=new Date(Date.parse(requested)-(previousWeekday===0?2:1)*86400000).toISOString().slice(0,10);
 }
 throw new Error('No dated Treasury prices available');
}
export function readUsTreasuryPrices(asOf=new Date().toISOString().slice(0,10)){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(asOf)||!Number.isFinite(Date.parse(asOf))||new Date(asOf).toISOString().slice(0,10)!==asOf||asOf>new Date().toISOString().slice(0,10))return Promise.reject(new Error('Invalid Treasury price date'));
 const entry=cache.get(asOf);if(entry&&entry.until>Date.now())return entry.promise;
 const promise=load(asOf);if(cache.size>150)cache.clear();cache.set(asOf,{until:Date.now()+300000,promise});
 promise.catch(()=>{if(cache.get(asOf)?.promise===promise)cache.delete(asOf);});return promise;
}
