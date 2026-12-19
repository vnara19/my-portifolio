import { cache } from "react";
import { compoundCdi } from "@/modules/portfolio/domain/cdi-benchmark";
import { fetchCdiDaily } from "../infrastructure/bcb";
import { getSp500Benchmark, type Sp500Benchmark, type BenchmarkPoint } from "./sp500-benchmark";
import type { BenchmarkId } from "@/modules/portfolio/domain/benchmark";
import { getBenchmarkPreference } from "@/modules/portfolio/application/benchmark-preference";

const cdiCache = new Map<string,{expires:number;promise:Promise<Sp500Benchmark>}>();
function cdiBenchmark(through: string): Promise<Sp500Benchmark> {
  const hit=cdiCache.get(through);if(hit&&hit.expires>Date.now())return hit.promise;
  const source="Banco Central do Brasil · SGS 12 · 100% CDI · Gross";
  const promise=(async()=>{
    const end=new Date(through), middle=new Date(end),start=new Date(end);
    middle.setUTCFullYear(end.getUTCFullYear()-5);start.setUTCFullYear(end.getUTCFullYear()-10);
    // Daily SGS requests are limited to ten years; two non-overlapping windows stay below it.
    const boundary=middle.toISOString().slice(0,10);
    const next=new Date(+middle+86400000).toISOString().slice(0,10);
    const loaded=await Promise.all([fetchCdiDaily(start.toISOString().slice(0,10),boundary),fetchCdiDaily(next,through)]);
    const points=compoundCdi(loaded.flat(),through);
    if(points.length<2 || Date.parse(through)-Date.parse(points.at(-1)!.day)>7*86400000)throw Error("CDI history is unavailable.");
    return {points,source,available:true,currency:"BRL" as const};
  })().catch(()=>({points:[],source,available:false,currency:"BRL" as const}));
  if(cdiCache.size>3)cdiCache.delete(cdiCache.keys().next().value!);
  cdiCache.set(through,{expires:Date.now()+3600_000,promise});return promise;
}
export async function readPublicBenchmark(id:BenchmarkId,through=new Date().toISOString().slice(0,10)):Promise<Sp500Benchmark> {
  if(id==="SP500")return getSp500Benchmark();
  if(id==="CDI")return cdiBenchmark(through);
  const start=new Date(`${through}T00:00:00Z`);start.setUTCFullYear(start.getUTCFullYear()-10);
  const points:BenchmarkPoint[]=[];
  for(let day=+start;day<=Date.parse(through);day+=86400000){const date=new Date(day);if(![0,6].includes(date.getUTCDay()))points.push({day:date.toISOString().slice(0,10),value:1});}
  return {points,source:"US Dollar · Cash · No Interest",available:true,currency:"USD"};
}
export const getPortfolioBenchmark=cache(async()=>readPublicBenchmark(await getBenchmarkPreference()));
