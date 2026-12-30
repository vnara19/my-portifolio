"use client";
import {splitTerms} from '../domain/stock-split';
import { useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr";
import { useT } from "@/lib/i18n/provider";
import { Picker, type PickerProps } from "@/components/ui/picker";
import type { EditActionResult } from "@/app/actions/edit-month";
import type { PositionTransactionView } from "../application/get-position-history";
import type { CashPanelData } from "../application/get-cash-panel";
import type { DividendAsset } from "../domain/dividends";
import { isAutomaticAccrualNote } from "@/lib/transaction-notes";
import { isCashIncome, transactionCashRows } from "../domain/transaction-groups";
import { CASH_CURRENCIES } from "../domain/cash-ledger";
import { useCurrencySettings } from "./currency-settings-context";
import { TransactionSummary } from "./transaction-summary";
import { CashPanel } from "./cash-panel";
import { DividendHistory } from "./dividend-history";
import { TransactionTable, type TransactionCategory } from "./transaction-table";
import { CollapsibleSection } from "./collapsible-section";
import { backdropClass, centeredPopupClass, secondaryButtonClass } from "./edit-dialogs";
import { cn } from "@/lib/utils";

export function PortfolioTransactions({ transactions, cash, assets, originals=transactions, nativeEntries=transactions, removing, onRemove, onSaved, embedded=false, compact=false }: {
  transactions:PositionTransactionView[];cash?:CashPanelData;assets:DividendAsset[];originals?:PositionTransactionView[];nativeEntries?:PositionTransactionView[];
  removing:boolean;onRemove:(entry:PositionTransactionView)=>void;onSaved:(result:EditActionResult)=>void;embedded?:boolean;compact?:boolean;
}) {
  const tr=useT();
  const [view,setView]=useState<TransactionCategory>("all"),[search,setSearch]=useState(""),[currency,setCurrency]=useState("all"),[movement,setMovement]=useState("all"),[removeTrade,setRemoveTrade]=useState<PositionTransactionView|null>(null);
  const {enabled}=useCurrencySettings();
  const category=compact?"trades":view==="conversions"&&enabled.length<2?"all":view;
  const data=cash??{available:true,balances:[],rows:[]};
  const linked=new Set(data.rows.flatMap(row=>row.sourceTransactionId?[row.sourceTransactionId]:[]));
  const trades=transactions.filter(entry=>!entry.automatic&&!isAutomaticAccrualNote(entry.note)&&!linked.has(entry.id));
  const cashOnly=data.rows.filter(row=>!isCashIncome(row.kind)&&row.kind!=="EXCHANGE");
  const counts={all:trades.length+transactionCashRows(data.rows).length,trades:trades.filter(t=>!splitTerms(t.note)).length,splits:trades.filter(t=>splitTerms(t.note)).length,cash:cashOnly.length,dividends:data.rows.filter(row=>isCashIncome(row.kind)).length,conversions:transactionCashRows(data.rows).filter(row=>row.kind==="EXCHANGE").length};
  const term=search.trim().toLocaleLowerCase();
  const matches=(text:string)=>!term||text.toLocaleLowerCase().includes(term);
  const movementKey=(entry:PositionTransactionView)=>entry.pensionRecord?`pension:${entry.pensionRecord.pensionKind}`:splitTerms(entry.note)?"trade:SPLIT":`trade:${entry.kind}`;
  const shownTrades=category==="all"||category==="trades"||category==="splits"?trades.filter(entry=>(category==="all"||Boolean(splitTerms(entry.note))===(category==="splits"))&&(currency==="all"||(entry.assetType==="crypto"?"USD":entry.baseCurrency??"BRL")===currency)&&(movement==="all"||movementKey(entry)===movement)&&matches(`${entry.assetName??""} ${entry.ticker??""} ${entry.accountLabel}`)):[];
  const shownCash=data.rows.filter(row=>(movement==="all"||`cash:${row.kind}`===movement)&&(currency==="all"||row.currency===currency||row.edit?.toCurrency===currency)&&matches(`${row.asset?.name??""} ${row.asset?.symbol??""} ${row.currency} ${row.note??""}`)&&(category==="all"||category==="cash"&&!isCashIncome(row.kind)&&row.kind!=="EXCHANGE"||category==="dividends"&&isCashIncome(row.kind)||category==="conversions"&&row.kind==="EXCHANGE"));
  const dividends=shownCash.filter(row=>isCashIncome(row.kind));
  const moneyRows=shownCash.filter(row=>!isCashIncome(row.kind)&&row.kind!=="EXCHANGE");
  return <CollapsibleSection id="position-transactions" embedded={embedded||compact} title={tr("Transactions")} summary={tr("{0} transactions",{"0":String(counts.all)})} testId="position-transactions-section">
    {!compact?<div className="transaction-filter-bar flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3">
      <div role="group" aria-label={tr("Transaction category")} className="transaction-category-tabs flex max-w-full items-center gap-1 overflow-x-auto">{([['all','All'],['trades','Trades'],['splits','Splits'],['cash','Cash'],['dividends','Dividends'],['conversions','Conversions']] as const).filter(([key])=>key!=="conversions"||enabled.length>1).map(([key,label])=><button key={key} type="button" aria-pressed={category===key} className={cn("inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",category===key?"bg-primary/15 text-primary":"text-muted-foreground hover:text-foreground")} onClick={()=>{setView(key);setMovement("all");}}>{tr(label)}<span className="font-mono text-[10px] opacity-60">{counts[key]}</span></button>)}</div>
      <label className="relative shrink-0 sm:ml-auto"><span aria-hidden className="invisible block whitespace-pre py-2 pr-7 pl-7 text-xs">{tr("Search transactions")}</span><span className="sr-only">{tr("Search transactions")}</span><MagnifyingGlassIcon aria-hidden size={13} className="pointer-events-none absolute top-2.5 left-2 z-10 text-muted-foreground"/><input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder={tr("Search transactions")} className="absolute inset-0 h-8 w-full rounded-lg border border-border bg-background/60 pr-2 pl-7 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"/></label>
      {!["splits","dividends","conversions"].includes(category)?<TextWidthPicker size="sm" aria-label={tr("Movement")} value={movement} onValueChange={setMovement} options={[{value:"all",label:"All movements"},...(category==="all"||category==="trades"?[{value:"trade:CONTRIBUTION",label:"Buy"},{value:"trade:WITHDRAWAL",label:"Sell"},...([...new Set(trades.flatMap(t=>t.pensionRecord?[t.pensionRecord.pensionKind]:[]))].map(kind=>({value:`pension:${kind}`,label:({opening:"Pension Opening Balance",contribution:"Pension contribution",'prior-contribution':"Contribution already in balance",valuation:"Pension Valuation",withdrawal:"Pension Withdrawal",fee:"Pension Fee"})[kind]})))]:[]),...(category==="all"||category==="splits"?[{value:"trade:SPLIT",label:"Split"}]:[]),...(category==="all"||category==="cash"?[{value:"cash:DEPOSIT",label:"Deposit"},{value:"cash:WITHDRAWAL",label:"Withdrawal"},{value:"cash:TAX_FEE",label:"Taxes and Fees"}]:[]),...(category==="all"||category==="dividends"?[{value:"cash:DIVIDEND",label:"Dividend"},{value:"cash:COUPON",label:"Coupon"}]:[]),...(enabled.length>1&&(category==="all"||category==="conversions")?[{value:"cash:EXCHANGE",label:"Conversion"}]:[])].filter((option,index,items)=>items.findIndex(other=>other.value===option.value)===index)}/>:null}
      <TextWidthPicker size="sm" aria-label={tr("Cash transaction currency")} value={currency} onValueChange={setCurrency} options={[{value:"all",label:"All currencies"},...CASH_CURRENCIES.filter(code=>enabled.includes(code)).map(code=>({value:code,label:code}))]}/>
    </div>:null}
    <DividendHistory rows={dividends} assets={assets} renderContent={dividendActions=><CashPanel data={{...data,rows:moneyRows}} embedded renderContent={cashActions=><>
      {!compact?<TransactionSummary category={category} trades={shownTrades.filter(t=>!splitTerms(t.note))} rows={shownCash} currency={currency}/>:null}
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
