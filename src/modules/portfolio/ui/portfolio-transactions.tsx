"use client";
import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr";
import { useT } from "@/lib/i18n/provider";
import { useFormatters } from "@/lib/i18n/formatters";
import { Picker, type PickerProps } from "@/components/ui/picker";
import type { EditActionResult } from "@/app/actions/edit-month";
import type { PositionTransactionView } from "../application/get-position-history";
import type { CashPanelData } from "../application/get-cash-panel";
import type { DividendAsset } from "../domain/dividends";
import { isAutomaticAccrualNote } from "@/lib/transaction-notes";
import { transactionCashRows } from "../domain/transaction-groups";
import { cashHistoryTotals } from "../domain/cash-history";
import { RecordedTotals } from "./position-transactions";
import { CashPanel } from "./cash-panel";
import { DividendHistory, DividendTotal } from "./dividend-history";
import { TransactionTable, type TransactionCategory } from "./transaction-table";
import { CollapsibleSection } from "./collapsible-section";
import { backdropClass, centeredPopupClass, secondaryButtonClass } from "./edit-dialogs";
import { cn } from "@/lib/utils";

export function PortfolioTransactions({ transactions, cash, assets, originals=transactions, nativeEntries=transactions, removing, onRemove, onSaved, embedded=false, compact=false }: {
  transactions:PositionTransactionView[];cash?:CashPanelData;assets:DividendAsset[];originals?:PositionTransactionView[];nativeEntries?:PositionTransactionView[];
  removing:boolean;onRemove:(entry:PositionTransactionView)=>void;onSaved:(result:EditActionResult)=>void;embedded?:boolean;compact?:boolean;
}) {
  const tr=useT(), {formatCurrency}=useFormatters();
  const [view,setView]=useState<TransactionCategory>("all"),[search,setSearch]=useState(""),[currency,setCurrency]=useState("all"),[movement,setMovement]=useState("all"),[removeTrade,setRemoveTrade]=useState<PositionTransactionView|null>(null);
  const category=compact?"trades":view;
  const data=cash??{available:true,balances:[],rows:[]};
  const linked=new Set(data.rows.flatMap(row=>row.sourceTransactionId?[row.sourceTransactionId]:[]));
  const trades=transactions.filter(entry=>!entry.automatic&&!isAutomaticAccrualNote(entry.note)&&!linked.has(entry.id));
  const cashOnly=data.rows.filter(row=>row.kind!=="DIVIDEND"&&row.kind!=="EXCHANGE");
  const counts={all:trades.length+transactionCashRows(data.rows).length,trades:trades.length,cash:cashOnly.length,dividends:data.rows.filter(row=>row.kind==="DIVIDEND").length,conversions:transactionCashRows(data.rows).filter(row=>row.kind==="EXCHANGE").length};
  const term=search.trim().toLocaleLowerCase();
  const matches=(text:string)=>!term||text.toLocaleLowerCase().includes(term);
  const shownTrades=category==="all"||category==="trades"?trades.filter(entry=>(currency==="all"||(entry.assetType==="crypto"?"USD":entry.baseCurrency??"BRL")===currency)&&(movement==="all"||`trade:${entry.kind}`===movement)&&matches(`${entry.assetName??""} ${entry.ticker??""} ${entry.accountLabel}`)):[];
  const shownCash=data.rows.filter(row=>(movement==="all"||`cash:${row.kind}`===movement)&&(currency==="all"||row.currency===currency||row.edit?.toCurrency===currency)&&matches(`${row.asset?.name??""} ${row.asset?.symbol??""} ${row.currency} ${row.note??""}`)&&(category==="all"||category==="cash"&&row.kind!=="DIVIDEND"&&row.kind!=="EXCHANGE"||category==="dividends"&&row.kind==="DIVIDEND"||category==="conversions"&&row.kind==="EXCHANGE"));
  const dividends=shownCash.filter(row=>row.kind==="DIVIDEND");
  const moneyRows=shownCash.filter(row=>row.kind!=="DIVIDEND"&&row.kind!=="EXCHANGE");
  return <CollapsibleSection id="position-transactions" embedded={embedded||compact} title={tr("Transactions")} summary={tr("{0} transactions",{"0":String(counts.all)})} testId="position-transactions-section">
    {!compact?<div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3">
      <div role="group" aria-label={tr("Transaction category")} className="flex max-w-full items-center gap-1 overflow-x-auto">{([['all','All'],['trades','Trades'],['cash','Cash'],['dividends','Dividends'],['conversions','Conversions']] as const).map(([key,label])=><button key={key} type="button" aria-pressed={category===key} className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",category===key?"bg-primary/15 text-primary":"text-muted-foreground hover:text-foreground")} onClick={()=>{setView(key);setMovement("all");}}>{tr(label)}<span className="font-mono text-[10px] opacity-60">{counts[key]}</span></button>)}</div>
      <label className="relative shrink-0 sm:ml-auto"><span aria-hidden className="invisible block whitespace-pre py-2 pr-4 pl-7 text-xs">{tr("Search transactions")}</span><span className="sr-only">{tr("Search transactions")}</span><MagnifyingGlassIcon aria-hidden size={13} className="pointer-events-none absolute top-2.5 left-2 z-10 text-muted-foreground"/><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder={tr("Search transactions")} className="absolute inset-0 h-8 w-full rounded-lg border border-border bg-background/60 pr-2 pl-7 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"/></label>
      <TextWidthPicker size="sm" aria-label={tr("Movement")} value={movement} onValueChange={setMovement} options={[{value:"all",label:"All movements"},...(category==="all"||category==="trades"?[{value:"trade:CONTRIBUTION",label:"Buy"},{value:"trade:WITHDRAWAL",label:"Sell"}]:[]),...(category==="all"||category==="cash"?[{value:"cash:DEPOSIT",label:"Deposit"},{value:"cash:WITHDRAWAL",label:"Withdrawal"},{value:"cash:COUPON",label:"Coupon"},{value:"cash:TAX_FEE",label:"Taxes and Fees"}]:[]),...(category==="all"||category==="dividends"?[{value:"cash:DIVIDEND",label:"Dividend"}]:[]),...(category==="all"||category==="conversions"?[{value:"cash:EXCHANGE",label:"Conversion"}]:[])].filter((option,index,items)=>items.findIndex(other=>other.value===option.value)===index)}/>
      <TextWidthPicker size="sm" aria-label={tr("Cash transaction currency")} value={currency} onValueChange={setCurrency} options={[{value:"all",label:"All currencies"},...[...new Set([...data.balances.map(row=>row.currency),...trades.map(entry=>entry.assetType==="crypto"?"USD":entry.baseCurrency??"BRL")])].map(code=>({value:code,label:code}))]}/>
    </div>:null}
    <DividendHistory rows={dividends} assets={assets} renderContent={dividendActions=><CashPanel data={{...data,rows:moneyRows}} embedded renderContent={cashActions=><>
      {!compact?<div className={cn("transaction-summary grid min-w-0 gap-3 px-4 py-3",category==="all"&&"lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,.7fr)]")}>
        {category==="all"||category==="trades"?<div><h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{tr("Trades · USD")}</h3><RecordedTotals compact transactions={shownTrades}/></div>:null}
        {category==="all"||category==="cash"?<div className={category==="all"?"border-t border-border/70 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-3":undefined}><h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{tr("Cash")}</h3><div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3 lg:grid-cols-1">{data.balances.filter(row=>currency==="all"||row.currency===currency).map(({currency:code})=>{const total=cashHistoryTotals(moneyRows,code);return <dl key={code} className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1 rounded-lg border border-border/70 px-2.5 py-1.5"><dt className="text-[10px] text-muted-foreground">{code} {tr("· Deposits / Withdrawals")}</dt><dd className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 font-mono text-xs">{formatCurrency(total.deposits.toNumber(),code)}<span className="text-muted-foreground">/</span>{formatCurrency(total.withdrawals.toNumber(),code)}</dd></dl>;})}</div></div>:null}
        {category==="all"||category==="dividends"?<div className={category==="all"?"border-t border-border/70 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-3":undefined}><h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{tr("Dividends")}</h3><DividendTotal rows={dividends}/></div>:null}
      </div>:null}
      <TransactionTable category={category} compact={compact} trades={shownTrades} cashRows={shownCash} originals={originals} nativeEntries={nativeEntries} tradeBalances={data.tradeBalances} cashActions={cashActions} dividendActions={dividendActions} removing={removing} onRemoveTrade={setRemoveTrade} onSaved={onSaved}/>
    </>}/>}/>
    <Dialog.Root open={removeTrade!==null} onOpenChange={open=>{if(!open&&!removing)setRemoveTrade(null);}}><Dialog.Portal><Dialog.Backdrop className={backdropClass}/><Dialog.Popup className={centeredPopupClass}><Dialog.Title className="text-base font-semibold">{tr("Delete transaction?")}</Dialog.Title><Dialog.Description className="mt-2 text-sm text-muted-foreground">{removeTrade?.assetName} · {removeTrade?.occurredOn.split('-').reverse().join('/')}{tr(". This removes the investment transaction and validates the resulting holdings and cash balances.")}</Dialog.Description><div className="mt-5 flex justify-end gap-2"><Dialog.Close disabled={removing} className={secondaryButtonClass}>{tr("Cancel")}</Dialog.Close><button disabled={removing} className={`${secondaryButtonClass} text-destructive`} onClick={()=>{if(removeTrade){onRemove(removeTrade);setRemoveTrade(null);}}}>{tr("Delete")}</button></div></Dialog.Popup></Dialog.Portal></Dialog.Root>
  </CollapsibleSection>;
}

/** Reserve the translated label width without allowing the input to shrink it. */
function TextWidthPicker(props: PickerProps) {
  const tr = useT();
  const label = props.options.find(option => option.value === props.value)?.label ?? props.placeholder ?? "Select";
  return <div className="relative max-w-full shrink-0 text-xs">
    <span aria-hidden className="invisible block whitespace-pre py-2 pr-9 pl-3">{tr(label)}</span>
    <Picker {...props} className="absolute inset-0"/>
  </div>;
}
