import { unstable_cache } from "next/cache";
import { fetchYahooDailyHistory, fetchYahooHoldingHistory } from "../infrastructure/yahoo";

export type Listing=Awaited<ReturnType<typeof fetchYahooHoldingHistory>>;
const cachedListing = unstable_cache(fetchYahooHoldingHistory, ["public-holding-history-v2"], { revalidate: 300 });
const cache=new Map<string,{until:number;value:Promise<Listing|null>}>();
export function getPublicListingHistory(symbol:string){
 const saved=cache.get(symbol);
 if(saved&&saved.until>Date.now())return saved.value;
 const value=(process.env.NEXT_RUNTIME ? cachedListing(symbol) : fetchYahooHoldingHistory(symbol)).catch(()=>null);
 if(cache.size>100)cache.delete(cache.keys().next().value!);
 cache.set(symbol,{until:Date.now()+300000,value});
 return value;
}

/** Daily movers need closes, not inception lookups or capitalization providers. */
const dailyListing=unstable_cache(async(symbol:string):Promise<Listing>=>{
 const series=await fetchYahooDailyHistory(symbol,10);
 return {currency:series.currency,exchange:null,marketCap:null,allTimeAvailable:false,points:series.points.map(point=>({...point,high:null,low:null,volume:null}))};
},['daily-mover-listings-v1'],{revalidate:300});
export async function getDailyMoverListing(symbol:string):Promise<Listing|null>{try{return await dailyListing(symbol);}catch{return null;}}
