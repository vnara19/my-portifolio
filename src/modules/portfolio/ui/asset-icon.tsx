"use client";
import { useState } from "react";
import {BankIcon,CurrencyBtcIcon,BuildingsIcon,CertificateIcon,PiggyBankIcon,ChartLineIcon} from "@phosphor-icons/react/dist/ssr";
import {assetFallback} from "../domain/asset-fallback";
import { assetIcon } from "../domain/asset-icon";
export function CurrencyIcon({ currency, compact = false, flag = false }: { currency: string; compact?: boolean; flag?: boolean }) {
 if(flag&&["USD","EUR","BRL"].includes(currency))return <span aria-hidden="true" className={`${compact?"size-5":"size-6"} block shrink-0 overflow-hidden rounded-full`}>
  {/* eslint-disable-next-line @next/next/no-img-element -- Bundled, fixed-size currency flags need no remote request or optimization. */}
  <img src={`/currency-flags/${currency.toLowerCase()}.svg`} alt="" width={compact?20:24} height={compact?20:24} className="size-full object-cover"/>
 </span>;
 return <span aria-hidden="true" className={`grid ${compact ? "size-5 text-[9px]" : "size-6 text-[10px]"} shrink-0 place-items-center rounded-full border border-primary/15 bg-primary/10 font-semibold text-primary`}>{currency === "EUR" ? "€" : currency === "BRL" ? "R$" : "$"}</span>;
}

export function AssetIcon({symbol,name="",assetType=null,quoteSymbol=null,productType=null,compact=false}:{symbol:string;name?:string;assetType?:string|null;quoteSymbol?:string|null;productType?:string|null;compact?:boolean}){
 const source=assetIcon(symbol,name,assetType,quoteSymbol);
 const category=assetFallback(symbol,name,assetType,productType);
 const Fallback=({crypto:CurrencyBtcIcon,government:BankIcon,bank:BankIcon,property:BuildingsIcon,bond:CertificateIcon,pension:PiggyBankIcon,tesouro:BankIcon,security:ChartLineIcon})[category];
 const [failed,setFailed]=useState<string|null>(null);
 return <span className={`flex ${compact ? "size-5 text-[8px]" : "size-6 text-[9px]"} shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${source&&failed!==source?"bg-white":"bg-muted"}`} aria-hidden="true">
  {source&&failed!==source?/* eslint-disable-next-line @next/next/no-img-element -- Small local issuer icons and explicitly selected public image endpoints. */
   <img src={source} alt="" width={compact?20:24} height={compact?20:24} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(source)} className={compact ? "size-5 rounded-full object-contain" : "size-6 rounded-full object-contain"}/>:<Fallback size={compact?16:18} className="text-muted-foreground"/>}
 </span>;
}
