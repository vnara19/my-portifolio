import {unstable_cache} from 'next/cache';
import {fetchYahooListingIdentity} from '../infrastructure/yahoo';
import {listingVenue,type ListingVenue} from '../domain/listing-venue';
export type ListingIdentityReader=(symbol:string)=>Promise<ListingVenue|null>;
const cachedIdentity=unstable_cache(fetchYahooListingIdentity,['public-listing-identity-v1'],{revalidate:86400});
const memory=new Map<string,{until:number;value:Promise<ListingVenue|null>}>();
/** Only public reference identity is cached; prices keep their existing refresh schedule. */
export const getListingIdentity:ListingIdentityReader=async symbol=>{
 const direct=listingVenue(symbol);if(direct)return direct;
 const key=symbol.toUpperCase(),saved=memory.get(key);if(saved&&saved.until>Date.now())return saved.value;
 const value=(async()=>{try{const source=await(process.env.NEXT_RUNTIME?cachedIdentity(key):fetchYahooListingIdentity(key));return listingVenue(key,source.exchange);}catch{return null;}})();
 const entry={until:Date.now()+60000,value};memory.set(key,entry);
 if(memory.size>250)memory.delete(memory.keys().next().value!);
 const result=await value;if(result)entry.until=Date.now()+86400000;
 return result;
};
