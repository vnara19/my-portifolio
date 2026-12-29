"use client";
/* eslint-disable @next/next/no-img-element -- Official 16px favicons use a native image with a text fallback. */
import {CurrencyBtcIcon,BankIcon} from '@phosphor-icons/react/dist/ssr';
import {useState} from 'react';
import {canonicalExchange} from '@/modules/quotes/domain/listing-venue';
const icons:Record<string,string>={"NASDAQ": "nasdaq.png", "NYSE": "nyse.svg", "B3": "b3.png", "XETRA": "xetra.png", "GETTEX": "gettex.ico", "TRADEGATE": "tradegate.png", "EURONEXT": "euronext.ico", "LSE": "lse.png", "SIX": "six.png", "FWB": "fwb.png", "STUTTGART": "stuttgart.png", "MUNICH": "munich.png", "BERLIN": "berlin.png", "MILAN": "milan.ico"};
/** Bundled exchange symbols avoid fragile third-party image requests. */
export function ExchangeBadge({exchange}:{exchange:string}){
 const crypto=/crypto|cripto/i.test(exchange),treasury=/tesouro direto/i.test(exchange),government=/treasury|treasuries|tesouro.*eua/i.test(exchange);
 const key=canonicalExchange(exchange),icon=key?icons[['NYSEARCA','AMEX'].includes(key)?'NYSE':key]:undefined,[failed,setFailed]=useState(false);
 return <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-sans text-xs">{crypto?<CurrencyBtcIcon aria-hidden size={16} className="shrink-0 text-muted-foreground"/>:treasury?<img src="/asset-icons/treasury.svg" alt="" aria-hidden width={16} height={16} className="size-4 shrink-0 rounded-full bg-white object-contain"/>:government?<BankIcon aria-hidden size={16} className="shrink-0 text-muted-foreground"/>:icon&&!failed?<img src={`/exchange-icons/${icon}`} width={16} height={16} loading="lazy" alt="" aria-hidden referrerPolicy="no-referrer" onError={()=>setFailed(true)} className="size-4 shrink-0 rounded-sm object-contain"/>:<span aria-hidden className="grid size-4 shrink-0 place-items-center rounded bg-muted text-[8px] font-semibold">{key?.slice(0,2)??'•'}</span>}{exchange}</span>;
}
