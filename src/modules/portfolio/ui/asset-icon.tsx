"use client";
import { useState } from "react";
import { assetIcon } from "../domain/asset-icon";
export function CurrencyIcon({ currency, compact = false, flag = false }: { currency: string; compact?: boolean; flag?: boolean }) {
 if(flag&&["USD","EUR","BRL"].includes(currency))return <span aria-hidden="true" className={`${compact?"size-6":"size-7"} block shrink-0 overflow-hidden rounded-full`}>
  {/* eslint-disable-next-line @next/next/no-img-element -- Bundled, fixed-size currency flags need no remote request or optimization. */}
  <img src={`/currency-flags/${currency.toLowerCase()}.svg`} alt="" width={compact?24:28} height={compact?24:28} className="size-full object-cover"/>
 </span>;
 return <span aria-hidden="true" className={`grid ${compact ? "size-6 text-[10px]" : "size-7 text-xs"} shrink-0 place-items-center rounded-full border border-primary/15 bg-primary/10 font-semibold text-primary`}>{currency === "EUR" ? "€" : currency === "BRL" ? "R$" : "$"}</span>;
}

export function AssetIcon({symbol,name="",assetType=null,quoteSymbol=null,compact=false}:{symbol:string;name?:string;assetType?:string|null;quoteSymbol?:string|null;compact?:boolean}){
 const source=assetIcon(symbol,name,assetType,quoteSymbol);
 const product=/\b(CDB|LCI|LCA)\b/i.exec(`${symbol} ${name}`)?.[1].toUpperCase();
 const initials=product??symbol.replace(/[^a-z0-9]/gi,"").slice(0,2);
 const [failed,setFailed]=useState<string|null>(null);
 return <span className={`flex ${compact ? "size-6 text-[9px]" : "size-7 text-[10px]"} shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${source&&failed!==source?"bg-white":"bg-muted"}`} aria-hidden="true">
  {source&&failed!==source?/* eslint-disable-next-line @next/next/no-img-element -- Small local issuer icons and explicitly selected public image endpoints. */
   <img src={source} alt="" width={28} height={28} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(source)} className={compact ? "size-6 rounded-full object-contain" : "size-7 rounded-full object-contain"}/>:initials}
 </span>;
}
