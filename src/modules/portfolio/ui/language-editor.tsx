"use client";
import { useState,useTransition } from "react";
import { useRouter } from "next/navigation";
import { Picker } from "@/components/ui/picker";
import { Button } from "@/components/ui/button";
import { useAppLocale,useT } from "@/lib/i18n/provider";
import type { AppLocale } from "@/lib/i18n/locale";
import { saveLanguageAction } from "@/app/actions/language";
export function LanguageEditor(){
 const current=useAppLocale(),tr = useT(),router=useRouter();
 const [draft,setDraft]=useState<AppLocale>(current),[busy,start]=useTransition(),[message,setMessage]=useState<{ok:boolean;message:string}|null>(null);
 return <section className="premium-panel mt-6 rounded-[24px] p-5 sm:p-6" aria-label={tr("Main Language")}><h2 className="text-base font-semibold">{tr("Main Language")}</h2><p className="mt-2 text-xs text-muted-foreground">{tr("Choose the language used throughout your portfolio.")}</p><div className="mt-4 flex flex-wrap items-end gap-3"><div className="min-w-48 flex-1"><Picker aria-label={tr("Main Language")} value={draft} onValueChange={value=>setDraft(value as AppLocale)} options={[{value:"en",label:"English"},{value:"pt-BR",label:"Português (Brasil)"}]}/></div><Button disabled={busy || draft===current} onClick={()=>start(async()=>{const result=await saveLanguageAction(draft);setMessage(result);if(result.ok)router.refresh();})}>{tr(busy?"Saving…":"Save Language")}</Button></div>{message?<p role={message.ok?"status":"alert"} className={`mt-3 text-xs ${message.ok ? "text-primary" : "text-destructive"}`}>{(message.ok ? tr(message.message) : tr.error(message.message))}</p>:null}</section>;
}
