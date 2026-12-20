"use client";
import {useMemo} from "react";
import {useIntlLocale,useT} from "@/lib/i18n/provider";
import type {CashCurrency} from "../domain/cash-ledger";
import {useCurrencySettings} from "./currency-settings-context";

export type CashBalanceAmounts = readonly {currency:CashCurrency;amount:string}[];
/** Current native cash, independent of the instrument being entered. No valuation or FX conversion. */
export function CashBalanceSummary({balances}:{balances?:CashBalanceAmounts}) {
 const tr=useT(),locale=useIntlLocale(),{enabled}=useCurrencySettings();
 const number=useMemo(()=>new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2}),[locale]);
 return <section aria-label={tr("Cash balances")} className="rounded-xl border border-border/70 bg-background/40 px-3 py-2.5">
  <h2 className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{tr("Cash")}</h2>
  <dl className="mt-1.5 flex flex-wrap gap-x-5 gap-y-2">
   {enabled.map(currency=>{
    const amount=balances===undefined?null:Number(balances.find(row=>row.currency===currency)?.amount??"0");
    const known=amount!==null&&Number.isFinite(amount);
    return <div key={currency} className="flex min-w-0 items-baseline gap-2"><dt className="text-[10px] font-medium text-muted-foreground">{currency}</dt><dd className={`whitespace-nowrap font-mono text-xs tabular-nums ${known&&amount>0?"text-primary":known&&amount<0?"text-destructive":"text-muted-foreground"}`}>{known?number.format(amount):"—"}</dd></div>;
   })}
  </dl>
 </section>;
}
