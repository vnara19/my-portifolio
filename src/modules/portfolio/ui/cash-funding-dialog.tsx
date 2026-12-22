"use client";
import {useEffect,useState,useSyncExternalStore} from "react";
import {Dialog} from "@base-ui/react/dialog";
import {Button} from "@/components/ui/button";
import {useT} from "@/lib/i18n/provider";
import {useFormatters} from "@/lib/i18n/formatters";
import type {CashCurrency} from "../domain/cash-ledger";
import type {CashFundingRequest} from "../domain/cash-funding-options";
import {CashDialog} from "./add-menu";
import {backdropClass,centeredPopupClass} from "./edit-dialogs";

type Funding = {day:string;currency:CashCurrency;amount:string;note?:string};
type Choice = Funding | {retry:true};
type Request = CashFundingRequest & {id:string;resolve:(value:Choice|undefined)=>void};
let pending:Request|null=null;
const listeners=new Set<()=>void>();
const subscribe=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener);};};
const snapshot=()=>pending;
const serverSnapshot=()=>null;
const emit=()=>listeners.forEach(listener=>listener());
function finish(value?:Choice){const active=pending;pending=null;emit();active?.resolve(value);}
export function requestCashFunding(funding:CashFundingRequest):Promise<Choice|undefined>{
  if(pending)return Promise.resolve(undefined);
  return new Promise(resolve=>{pending={...funding,id:crypto.randomUUID(),resolve};emit();});
}
export function CashFundingDialog(){
  const request=useSyncExternalStore(subscribe,snapshot,serverSnapshot);
  useEffect(()=>()=>finish(),[]);
  return request?<FundingPrompt key={request.id} request={request}/>:null;
}
function FundingPrompt({request}:{request:Request}){
  const tr=useT(),{formatCurrency}=useFormatters();
  const eligible=request.conversionSources??[];
  const [mode,setMode]=useState<"deposit"|"conversion"|null>(eligible.length?null:"deposit");
  if(mode)return <CashDialog conversion={mode==="conversion"} balances={request.balances} showBalances={request.balances!==undefined} sourceCurrencies={eligible} preset={{date:request.day,minimum:request.amount,...(mode==="deposit"?{currency:request.currency,amount:request.amount}:{toCurrency:request.currency,toAmount:request.amount})}} onClose={()=>finish()} onSaved={()=>{if(mode==="conversion")finish({retry:true});}} onPrepared={mode==="deposit"?async data=>{finish({day:data.date,currency:data.currency,amount:data.amount,note:data.note});return {ok:true,message:""};}:undefined}/>;
  return <Dialog.Root open onOpenChange={open=>{if(!open)finish();}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}>
    <Dialog.Title className="text-base font-semibold">{tr("Insufficient Cash")}</Dialog.Title>
    <Dialog.Description className="mt-2 text-sm text-muted-foreground">{tr("Missing: {0}",{0:formatCurrency(Number(request.amount),request.currency)})}</Dialog.Description>
    <div className="mt-5 grid grid-cols-2 gap-2"><Button size="lg" className="text-xs" onClick={()=>setMode("deposit")}>{tr("Deposit")}</Button><Button variant="outline" size="lg" className="border-primary/50 bg-transparent text-xs text-foreground hover:border-primary hover:bg-primary/10 dark:border-primary/50 dark:bg-transparent dark:hover:bg-primary/10" title={tr("Estimated using reference exchange rates. Confirm the actual conversion amounts and fees.")} onClick={()=>setMode("conversion")}>{tr("Convert currency")}</Button></div>
    <div className="mt-4 flex justify-end"><Button variant="ghost" size="lg" className="text-xs text-muted-foreground" onClick={()=>finish()}>{tr("Cancel")}</Button></div>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
