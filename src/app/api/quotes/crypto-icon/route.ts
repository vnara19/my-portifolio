import {unstable_cache} from 'next/cache';
import {rejectWithoutSession} from '@/modules/auth/session';
import {getUserDb} from '@/lib/user-db';
import {fetchJson} from '@/modules/quotes/infrastructure/http';
const iconFor=unstable_cache(async(id:string)=>{
 const payload=await fetchJson(new URL(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false`),{}, {timeoutMs:5000,attempts:1}) as {id?:string;image?:{small?:string;thumb?:string}};
 const source=payload.image?.small??payload.image?.thumb;if(payload.id!==id||!source)return null;
 const url=new URL(source);return url.protocol==='https:'&&(url.hostname==='coin-images.coingecko.com'||url.hostname==='assets.coingecko.com')?url.href:null;
},['public-verified-crypto-icons-v1'],{revalidate:86400});
export async function GET(request:Request){
 const denied=await rejectWithoutSession({bucket:'crypto-icon',max:120});if(denied)return denied;
 const symbol=new URL(request.url).searchParams.get('symbol')?.toUpperCase()??'';
 if(!/^[A-Z0-9]{1,15}$/.test(symbol))return new Response(null,{status:400});
 const db=await getUserDb();if(!db)return new Response(null,{status:401});
 const owned=await db.asset.findMany({where:{assetType:'crypto',ticker:{equals:symbol,mode:'insensitive'}},select:{quoteProviderId:true}});
 const ids=[...new Set(owned.map(a=>a.quoteProviderId).filter((v):v is string=>Boolean(v)&&/^[a-z0-9-]{1,100}$/.test(v!)))];
 if(ids.length!==1)return new Response(null,{status:404});
 try{const source=await iconFor(ids[0]);return source?new Response(null,{status:302,headers:{Location:source,'Cache-Control':'private, no-store'}}):new Response(null,{status:404});}catch{return new Response(null,{status:404});}
}
