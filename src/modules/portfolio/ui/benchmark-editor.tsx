"use client";
import { useState,useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { Button } from "@/components/ui/button";
import { Picker } from "@/components/ui/picker";
import { useBenchmark } from "./benchmark-context";
import { useCurrencySettings } from "./currency-settings-context";
import { BENCHMARKS,BENCHMARK_LABELS,parseBenchmark } from "../domain/benchmark";
import { saveBenchmarkAction } from "@/app/actions/benchmark";
export function BenchmarkEditor(){
 const tr=useT(),saved=useBenchmark(),{enabled}=useCurrencySettings();
 const [draft,setDraft]=useState(saved),[pending,start]=useTransition(),[message,setMessage]=useState<{ok:boolean;message:string}|null>(null);
 return <section className="premium-panel mt-6 rounded-[24px] p-5 sm:p-6" aria-label={tr("Benchmark")}>
  <h2 className="text-base font-semibold">{tr("Benchmark")}</h2>
  <p className="mt-2 text-xs leading-5 text-muted-foreground">{tr("Reference for portfolio comparisons. Changing it does not change your investments or gains.")}</p>
  <div className="mt-4"><Picker aria-label={tr("Portfolio Benchmark")} disabled={pending} value={draft} options={BENCHMARKS.filter(id=>id!=="CDI"||enabled.includes("BRL")).map(value=>({value,label:tr(BENCHMARK_LABELS[value])}))} onValueChange={value=>{const id=parseBenchmark(value);if(id){setDraft(id);setMessage(null);}}}/></div>
  <p className="mt-2 text-xs leading-5 text-muted-foreground">{draft==="CDI"?tr("100% CDI, gross, with historical currency conversion."):draft==="USD"?tr("US dollars held without interest. Return is zero when viewed in USD."):tr("S&P 500 Total Return")}{!enabled.includes("BRL")?" "+tr("Enable BRL to select CDI."):null}</p>
  <div className="mt-4 flex justify-end"><Button disabled={pending||draft===saved} onClick={()=>start(async()=>setMessage(await saveBenchmarkAction(draft)))}>{pending?tr("Saving…"):tr("Save Benchmark")}</Button></div>
  {message?<p role={message.ok?"status":"alert"} className={`mt-3 text-xs ${message.ok?"text-primary":"text-destructive"}`}>{message.ok?tr(message.message):tr.error(message.message)}</p>:null}
 </section>;
}
