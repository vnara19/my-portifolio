"use client";
/* eslint-disable @next/next/no-img-element -- Official 16px favicons use a native image with a text fallback. */
import {useState} from 'react';
import {canonicalExchange} from '@/modules/quotes/domain/listing-venue';
const icons:Record<string,string>={"NASDAQ": "nasdaq.png", "NYSE": "nyse.svg", "B3": "b3.png", "XETRA": "xetra.png", "GETTEX": "gettex.ico", "TRADEGATE": "tradegate.png", "EURONEXT": "euronext.ico", "LSE": "lse.png", "SIX": "six.png", "FWB": "fwb.png", "STUTTGART": "stuttgart.png", "MUNICH": "munich.png", "BERLIN": "berlin.png", "MILAN": "milan.ico"};
/** Bundled exchange symbols avoid fragile third-party image requests. */
export function ExchangeBadge({exchange}:{exchange:string}){
 const crypto=/crypto|cripto/i.test(exchange),treasury=/tesouro direto/i.test(exchange),government=/treasury|treasuries|tesouro.*eua/i.test(exchange);
 const key=canonicalExchange(exchange),icon=key?icons[['NYSEARCA','AMEX'].includes(key)?'NYSE':key]:undefined,[failed,setFailed]=useState(false);
 if(crypto)return <span>—</span>;
 return <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-xs">{treasury?<img src="/asset-icons/treasury.svg" alt="" aria-hidden width={20} height={20} className="size-5 shrink-0 rounded-full bg-white object-contain"/>:government?<img src="/asset-icons/us-treasury.svg" alt="" aria-hidden width={20} height={20} className="size-5 shrink-0 rounded-full bg-white object-contain"/>:icon&&!failed?<img src={`/exchange-icons/${icon}`} width={20} height={20} loading="lazy" alt="" aria-hidden referrerPolicy="no-referrer" onError={()=>setFailed(true)} className="size-5 shrink-0 rounded-full object-contain"/>:<span aria-hidden className="grid size-5 shrink-0 place-items-center rounded bg-muted text-[8px] font-semibold">{key?.slice(0,2)??'•'}</span>}{exchange}</span>;
}
