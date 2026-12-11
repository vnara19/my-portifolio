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

