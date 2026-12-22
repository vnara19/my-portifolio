"use client";
import { useT } from "@/lib/i18n/provider";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { getCashFundingBalancesAction } from "@/app/actions/cash";
import { type CashCurrency } from "../domain/cash-ledger";
import { conversionSourceCurrencies } from "../domain/conversion-currencies";
import { useCurrencySettings } from "./currency-settings-context";
import { CashDialog } from "./add-menu";
import { backdropClass, centeredPopupClass, primaryButtonClass, secondaryButtonClass } from "./edit-dialogs";

type Funding = { day: string; currency: CashCurrency; amount: string; note?:string };
export type FundingChoice = Funding | {retry:true};
type Request = Funding & { id: string; resolve: (value: FundingChoice | undefined) => void };
let pending: Request | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const snapshot = () => pending;
const serverSnapshot = () => null;
const emit = () => listeners.forEach(listener => listener());
function finish(value?: FundingChoice) { const active = pending; pending = null; emit(); active?.resolve(value); }
export function requestCashFunding(funding: Funding): Promise<FundingChoice | undefined> {
  if (pending) return Promise.resolve(undefined);
  return new Promise(resolve => { pending = { ...funding, id: crypto.randomUUID(), resolve }; emit(); });
}
export function CashFundingDialog() {
  const request = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => () => finish(), []);
  return request ? <FundingPrompt key={request.id} request={request} /> : null;
}
function FundingPrompt({ request }: { request: Request }) {
  const tr = useT(), {enabled} = useCurrencySettings();
  const [mode,setMode] = useState<"deposit"|"conversion"|null>(null);
  const [balances,setBalances] = useState<{currency:CashCurrency;amount:string}[]|null>(null);
  const [error,setError] = useState(false);
  useEffect(()=>{
    let active=true;
    getCashFundingBalancesAction(request.day).then(rows=>{if(active)setBalances(rows);}).catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[request.day]);
  const canConvert = conversionSourceCurrencies(enabled,balances ?? []).some(code=>code!==request.currency);
  if (mode) return <CashDialog conversion={mode === "conversion"} balances={balances ?? []} preset={{date:request.day,minimum:request.amount,...(mode === "deposit" ? {currency:request.currency,amount:request.amount} : {toCurrency:request.currency,toAmount:request.amount})}} onClose={()=>finish()} onSaved={()=>{if(mode === "conversion")finish({retry:true});}} onPrepared={mode === "deposit" ? async data=>{finish({day:data.date,currency:data.currency,amount:data.amount,note:data.note});return {ok:true,message:""};} : undefined}/>;
  return <Dialog.Root open onOpenChange={open=>{if(!open)finish();}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}>
    <Dialog.Title className="text-base font-semibold">{tr("Insufficient") + " "}{request.currency}{" " + tr("cash")}</Dialog.Title>
    <Dialog.Description className="mt-2 text-sm text-muted-foreground">{tr("Choose how to fund this purchase.")}</Dialog.Description>
    <p className="mt-4 font-mono text-sm">{tr("Required: {0} {1}",{0:request.currency,1:request.amount})}</p>
    {balances === null && !error ? <p role="status" className="mt-3 text-xs text-muted-foreground">{tr("Loading cash balances…")}</p> : null}
    {error ? <p role="alert" className="mt-3 text-xs text-destructive">{tr("Cash balances could not be loaded.")}</p> : null}
    <div className="mt-5 grid gap-2 sm:grid-cols-2"><button className={primaryButtonClass} onClick={()=>setMode("deposit")}>{tr("Deposit")}</button>{canConvert ? <button className={secondaryButtonClass} onClick={()=>setMode("conversion")}>{tr("Convert currency")}</button> : null}</div>
    <div className="mt-4 flex justify-end"><button className={secondaryButtonClass} onClick={()=>finish()}>{tr("Cancel")}</button></div>
  </Dialog.Popup></Dialog.Portal></Dialog.Root>;
}
