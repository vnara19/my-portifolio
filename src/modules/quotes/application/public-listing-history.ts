import { unstable_cache } from "next/cache";
import { fetchYahooHoldingHistory } from "../infrastructure/yahoo";

export type Listing=Awaited<ReturnType<typeof fetchYahooHoldingHistory>>;
const cachedListing = unstable_cache(fetchYahooHoldingHistory, ["public-holding-history-v1"], { revalidate: 300 });
const cache=new Map<string,{until:number;value:Promise<Listing|null>}>();
export function getPublicListingHistory(symbol:string){
 const saved=cache.get(symbol);
 if(saved&&saved.until>Date.now())return saved.value;
 const value=(process.env.NEXT_RUNTIME ? cachedListing(symbol) : fetchYahooHoldingHistory(symbol)).catch(()=>null);
 if(cache.size>100)cache.delete(cache.keys().next().value!);
 cache.set(symbol,{until:Date.now()+300000,value});
 return value;
}


/** Export may reuse an already-loaded public venue, but never refreshes providers. */
export async function peekPublicListingExchange(symbol:string){
 const entry=cache.get(symbol);if(!entry||entry.until<=Date.now())return null;
 return (await entry.value)?.exchange??null;
}
