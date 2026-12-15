"use client";
import {useEffect,useMemo,useSyncExternalStore} from 'react';
import type {CountrySecurity} from '../domain/country-exposure';
import type {SecurityExposures} from '@/modules/quotes/infrastructure/security-exposures';
import {z} from 'zod';
const KEY='portfolio-public-exposures-v1';
const DAY=86400_000;
const source=z.object({label:z.string(),url:z.string().optional(),asOf:z.string().optional(),retrievedAt:z.string().optional(),note:z.string()});
const countries=z.object({weights:z.array(z.object({country:z.string(),weight:z.number().finite().min(0).max(100)})).max(300),sources:z.array(source)});
const weights=z.object({weights:z.array(z.object({label:z.string(),weight:z.number().finite().min(0).max(100)})).max(300),sources:z.array(source)});
const schema=z.record(z.string(),z.object({at:z.number(),value:z.object({countries:countries.nullable(),fixedIncome:z.object({maturity:weights.nullable(),sectors:weights.nullable()}).nullable()})}));
type Cache=z.infer<typeof schema>;
let memory:Cache={};
let pending:Promise<void>|null=null;
const listeners=new Set<()=>void>();
const completed=new Set<string>();
let revision=0;
let observedAt=0;
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
const emit=()=>{observedAt=Date.now();revision++;for(const listener of listeners)listener();};
const snapshot=()=>revision;
const serverSnapshot=()=>0;
const key=(row:CountrySecurity&{income:boolean})=>JSON.stringify([row.symbol,row.kind,row.isin??'',row.currency??'',row.income]);
/** Only small public classifications are retained. No user IDs, quantities, balances or gains. */
export function usePublicExposures(securities:(CountrySecurity&{income:boolean})[],asOf?:string){
 const query=JSON.stringify(securities),queryKey=`${asOf}:${query}`;
 const version=useSyncExternalStore(subscribe,snapshot,serverSnapshot);
 const current=asOf===new Date().toISOString().slice(0,10);
 const state=useMemo(()=>{
  const rows=JSON.parse(query) as typeof securities,values:Record<string,SecurityExposures>={};
  for(const row of rows){const cached=memory[key(row)];if(cached&&observedAt-cached.at<7*DAY)values[row.symbol]=cached.value;}
  return {values,ready:!current||!rows.length||completed.has(queryKey)||rows.every(row=>!!values[row.symbol]),version};
 },[query,queryKey,current,version]);
 useEffect(()=>{
  const rows=JSON.parse(query) as typeof securities;if(!current||!rows.length)return;
  let active=true;
  const load=async()=>{
   if(pending)await pending;if(!active)return;
   const stale=rows.filter(row=>!memory[key(row)]||Date.now()-memory[key(row)].at>DAY);
   if(!stale.length){completed.add(queryKey);emit();return;}
   pending=(async()=>{
    for(let i=0;i<stale.length;i+=8){
     try{
      const response=await fetch('/api/quotes/exposures',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({securities:stale.slice(i,i+8)})});
      if(!response.ok)continue;
      const payload=await response.json() as {exposures:Record<string,SecurityExposures|null>};
      for(const row of stale.slice(i,i+8)){
       const value=payload.exposures[row.symbol];
       if(value&&(value.countries||value.fixedIncome))memory[key(row)]={at:Date.now(),value};
      }
      emit();
     }catch{/* Retry missing public classifications on the next visible-page check. */}
    }
    memory=Object.fromEntries(Object.entries(memory).filter(([,entry])=>Date.now()-entry.at<7*DAY).sort((a,b)=>b[1].at-a[1].at).slice(0,200));
    try{localStorage.setItem(KEY,JSON.stringify(memory));}catch{/* Memory cache still works without browser storage. */}
   })();
   try{await pending;}finally{pending=null;completed.add(queryKey);emit();}
  };
  queueMicrotask(()=>{
   if(!active)return;
   try{const parsed=schema.safeParse(JSON.parse(localStorage.getItem(KEY)??'{}'));if(parsed.success)memory={...parsed.data,...memory};}catch{/* Storage is optional in private browsing. */}
   emit();void load();
  });
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void load();},5*60_000);
  return()=>{active=false;clearInterval(timer);};
 },[query,queryKey,current]);
 return state;
}
