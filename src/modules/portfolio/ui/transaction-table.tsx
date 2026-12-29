"use client";
import {editPensionCellAction,readPensionsAction} from '@/app/actions/irish-pension';
import {PensionDeleteDialog} from './pension-delete-dialog';
import {ExchangeBadge} from './exchange-badge';
import {listingVenue} from '@/modules/quotes/domain/listing-venue';
import {splitTerms} from '../domain/stock-split';
import {TRANSACTION_COLUMN_HELP} from "../presentation/column-help";
import { useState } from "react";
import { TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { editCashMovementAction, saveDividendAction } from "@/app/actions/cash";
import type { EditActionResult } from "@/app/actions/edit-month";
import type { PositionTransactionView } from "../application/get-position-history";
import type { CashPanelData, CashRow } from "../application/get-cash-panel";
import type { CashRowActions } from "./cash-panel";
import type { DividendRowActions } from "./dividend-history";
import { inlineTradeValues, tradeUserNote, type TradeCell } from "../domain/inline-trade";
import { cashDecimal } from "../domain/cash-ledger";
import { transactionCashRows } from "../domain/transaction-groups";
import { saveInlineTrade } from "./inline-trade-edit";
import { InlineTransactionCell } from "./inline-transaction-cell";
import { AssetIcon, CurrencyIcon } from "./asset-icon";
import { MovementBadge } from "./movement-badge";
import { useT } from "@/lib/i18n/provider";
import { useFormatters, useIntlLocale } from "@/lib/i18n/formatters";
import {displayMaturityDate} from "../presentation/position-display";
import { cn } from "@/lib/utils";
export type TransactionCategory = "all" | "splits" | "trades" | "cash" | "dividends" | "conversions";
const columns = {
  all: ["Date","Asset / Currency","Exchange","Movement","Quantity","Fill Price","Commission","Amount","Cash Balance","Notes"],
  splits: ["Date","Asset","Exchange","Movement","Ratio","Notes"],
  trades: ["Date","Asset","Exchange","Movement","Quantity","Fill Price","Commission","Amount","Notes"],
  cash: ["Date","Asset / Currency","Exchange","Movement","Amount","Cash Balance","Notes"],
  dividends: ["Date","Asset","Exchange","Net Dividend","Cash Balance","Notes"],
  conversions: ["Date","Sold","Bought","Exchange Rate","Fee","Notes"],
} satisfies Record<TransactionCategory,string[]>;
export function TransactionTable({category,trades,cashRows,originals,nativeEntries,tradeBalances,cashActions,dividendActions,removing,onRemoveTrade,onSaved,compact=false,showNotes:initialShowNotes=false}: {
  category: TransactionCategory; trades:PositionTransactionView[]; cashRows:CashRow[]; originals:PositionTransactionView[]; nativeEntries:PositionTransactionView[];
  tradeBalances?:CashPanelData["tradeBalances"]; cashActions:CashRowActions; dividendActions:DividendRowActions; removing:boolean;
  onRemoveTrade:(entry:PositionTransactionView)=>void; onSaved:(result:EditActionResult)=>void; compact?:boolean;showNotes?:boolean;
}) {
  const tr=useT(),[showNotes,setShowNotes]=useState(initialShowNotes);
  const shownColumns=columns[category].filter(label=>showNotes||label!=="Notes");
  const rows=[...trades.map(trade=>({id:`trade:${trade.id}`,day:trade.occurredOn,trade,cash:null as CashRow|null})),...transactionCashRows(cashRows).map(cash=>({id:cash.id,day:cash.day,cash,trade:null as PositionTransactionView|null}))].sort((a,b)=>b.day.localeCompare(a.day)||b.id.localeCompare(a.id));
  const originalMap=new Map(originals.map(entry=>[entry.id,entry])),nativeMap=new Map(nativeEntries.map(entry=>[entry.id,entry]));
  return <><label className="mb-2 flex items-center justify-end gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={showNotes} onChange={event=>setShowNotes(event.target.checked)}/>{tr("Show Notes")}</label><div className={cn("overflow-x-auto overscroll-auto",compact&&"max-h-[420px] overflow-y-auto")} tabIndex={compact?0:undefined} aria-label={compact?tr("Transactions"):undefined}>
    <table className={cn("mobile-record-table transaction-record-table w-full min-w-[600px] border-collapse text-left text-xs",category==="all"&&"sm:text-[11px]")} data-testid="workspace-transactions"><thead className="sticky top-0 z-10 bg-card text-muted-foreground"><tr>{shownColumns.map(label=><th key={label} title={tr(TRANSACTION_COLUMN_HELP[label])} className={cn("px-3 py-3 font-medium",label==="Date"&&"w-32 min-w-32 text-left",category==="all"&&label!=="Date"?"sm:px-2 sm:whitespace-nowrap":"whitespace-nowrap",!["Date","Asset","Asset / Currency","Movement","Notes"].includes(label)&&"text-right")}>{tr(label)}</th>)}<th className="w-9 px-2"><span className="sr-only">{tr("Actions")}</span></th></tr></thead><tbody>
      {rows.map(row=><TransactionTableRow key={row.id} category={category} showNotes={showNotes} trade={row.trade} cash={row.cash} original={row.trade?originalMap.get(row.trade.id):undefined} native={row.trade?nativeMap.get(row.trade.id):undefined} balance={row.trade?tradeBalances?.[row.trade.id]:undefined} cashRows={cashRows} cashActions={cashActions} dividendActions={dividendActions} removing={removing} onRemoveTrade={onRemoveTrade} onSaved={onSaved}/>)}
      {!rows.length?<tr><td colSpan={shownColumns.length+1} className="px-5 py-8 text-center text-muted-foreground">{tr("No transactions recorded.")}</td></tr>:null}
    </tbody></table>
  </div></>;
}
function TransactionTableRow({category,showNotes,trade:t,cash:c,original,native,balance,cashRows,cashActions,dividendActions,removing,onRemoveTrade,onSaved}: {
  category:TransactionCategory; showNotes:boolean; trade:PositionTransactionView|null; cash:CashRow|null; original?:PositionTransactionView; native?:PositionTransactionView;
  balance?:{currency:"USD"|"EUR"|"BRL";balance:string};cashRows:CashRow[];cashActions:CashRowActions;dividendActions:DividendRowActions;removing:boolean;onRemoveTrade:(entry:PositionTransactionView)=>void;onSaved:(result:EditActionResult)=>void;
}) {
  const tr=useT(), {formatCurrency,formatUnitPrice}=useFormatters(),intl=useIntlLocale(),[busy,setBusy]=useState(false),[pensionDelete,setPensionDelete]=useState(false);
  const pension=t?.pensionRecord;
  const exact=original?inlineTradeValues(original):null;
  const currency=exact?.currency??(t?.assetType==="crypto"?"USD":t?.baseCurrency==="EUR"?"EUR":t?.baseCurrency==="USD"?"USD":t?"BRL":c!.currency);
  const split=splitTerms(t?.note);
  const editable=Boolean(!split&&t&&original&&native&&!native.moneyUnavailable&&!t.transferId&&(!t.locked||t.bondPurchase)&&t.positionId&&!["pension","savings"].includes(t.assetType??""));
  const rowDay=t?.occurredOn??c!.day;
  const quantity=exact?.quantity??(t?.bondPurchase?String(Number(t.bondPurchase.faceAmount)/Number(t.bondPurchase.faceValuePerBond??1000)):t?.fixedIncomePurchase?.quantity??(t?.quoteSymbol?String(t.quantity):null));
  const nativeTotal=exact?.amount??t?.bondPurchase?.totalPaid??(native&&!native.moneyUnavailable?String(Math.abs(native.amountBrl)):null);
  const price=exact?.price??((t?.bondPurchase||t?.fixedIncomePurchase)&&quantity&&nativeTotal?cashDecimal(nativeTotal).div(quantity).toFixed():native&&!native.moneyUnavailable&&native.unitPriceBrl!==null?String(native.unitPriceBrl):null);
  const note=pension?.note??exact?.note??(t?tradeUserNote(t.note):c?.note??"");
  const perform=async(action:()=>Promise<EditActionResult>)=>{setBusy(true);try{return await action();}finally{setBusy(false);}};
  const saveTrade=(field:TradeCell)=>(value:string)=>perform(async()=>{
   if(pension&&t?.assetId){const state=await readPensionsAction();return editPensionCellAction({portfolioId:state.portfolioId,assetId:t.assetId,eventId:pension.eventId,expectedRevision:pension.revision,role:pension.role,field,value});}
   return saveInlineTrade(original!,native!,field,value);
  });
  const saveCash=(field:"date"|"amount"|"toAmount"|"fee"|"note")=>(value:string)=>perform(()=>c!.dividend?saveDividendAction({...c!.dividend,[field]:value}):editCashMovementAction({...c!.edit,[field]:value}));
  const saveMoney=c?.edit||c?.dividend?saveCash:undefined;
  const number=(value:string)=>new Intl.NumberFormat(intl,{maximumFractionDigits:12}).format(Number(value));
  const boundedDate=t&&!t.bondPurchase&&!t.fixedIncomePurchase&&!pension;
  const monthEnd=t?new Date(Date.UTC(Number(t.month.slice(0,4)),Number(t.month.slice(5,7)),0)).toISOString().slice(0,10):undefined;
  const cell=(label:string,value:string|null,display:React.ReactNode,save?: (value:string)=>Promise<EditActionResult>,type:"date"|"text"|"number"="number")=><InlineTransactionCell align={type==="date"||type==="text"?"left":"right"} label={label} value={value??""} type={type} minDate={type==="date"&&boundedDate?`${t!.month}-01`:undefined} maxDate={type==="date"&&boundedDate&&monthEnd&&monthEnd<new Date().toISOString().slice(0,10)?monthEnd:undefined} disabled={busy||removing} onSave={save} onSaved={onSaved}>{display}</InlineTransactionCell>;
  const money=(value:string|null,code=currency)=>value===null?"—":formatCurrency(Number(value),code);
  const render=(label:string):React.ReactNode=>{
    switch(label){
      case "Date": return cell(label,rowDay,rowDay.split("-").reverse().join("/"),(editable||pension)?saveTrade("date"):saveMoney?.("date"),"date");
      case "Asset":case "Asset / Currency": return <span className="flex items-center gap-2">{t?<AssetIcon compact symbol={t.ticker??t.assetName??""} name={t.assetName} assetType={t.assetType} quoteSymbol={t.quoteSymbol}/>:c?.asset?<AssetIcon compact symbol={c.asset.symbol} name={c.asset.name} assetType={c.asset.assetType} quoteSymbol={c.asset.quoteSymbol}/>:<CurrencyIcon compact flag currency={currency}/>}<span title={t?.assetName??c?.asset?.name??currency} className="whitespace-nowrap">{t?.ticker&&!t.ticker.startsWith("TD:")&&t.assetType!=="international-bond"?<span className="mr-2 rounded bg-muted px-1 font-mono">{t.ticker.replace(/\.(SAO|SA)$/i,"")}</span>:null}{t?.assetName??c?.asset?.name??tr(({USD:"US Dollar",EUR:"Euro",BRL:"Brazilian Real"})[currency])}{t?.maturityDate?<span className="ml-2 font-mono text-[10px] text-muted-foreground">{displayMaturityDate(t.maturityDate)}</span>:null}</span></span>;
      case "Exchange": {const code=t?.assetType==='crypto'?null:t?.listingExchange??(t?.assetName?.startsWith('U.S. Treasury ')?'US Treasury':null)??(t?.quoteSymbol?listingVenue(t.quoteSymbol)?.exchange:null)??(c?.asset?.quoteSymbol?listingVenue(c.asset.quoteSymbol)?.exchange:null);return code?<ExchangeBadge exchange={code}/>:"—";}
      case "Ratio": return split?`${split.numerator}:${split.denominator}`:"—";
      case "Movement": if(pension)return <MovementBadge direction={pension.pensionKind==='withdrawal'||pension.pensionKind==='fee'?'out':pension.pensionKind==='valuation'?'neutral':'in'}>{tr(pension.pensionKind==='opening'?'Pension Opening Balance':pension.pensionKind==='valuation'?'Pension Valuation':pension.pensionKind==='withdrawal'?'Pension Withdrawal':pension.pensionKind==='fee'?'Pension Fee':pension.role==='employee'?'Pension Employee':pension.role==='avc'?'Pension AVC':'Pension Employer')}</MovementBadge>;if(split)return <MovementBadge direction="neutral">{tr("Split")}</MovementBadge>;return <MovementBadge direction={c?.kind==="EXCHANGE"?"neutral":t?t.kind==="WITHDRAWAL"?"out":"in":Number(c!.amount)<0?"out":"in"}>{t?tr(t.kind==="CONTRIBUTION"?"Buy":t.kind==="WITHDRAWAL"?"Sell":t.kind==="OPENING"?"Opening Balance":"Income"):tr(c!.label)}</MovementBadge>;
      case "Quantity": if(t?.assetType==="pension")return "—";if(split)return `${split.numerator}:${split.denominator}`;return cell(label,quantity,quantity===null?"—":number(quantity),editable&&quantity!==null&&(exact||t?.bondPurchase||t?.fixedIncomePurchase)?saveTrade("quantity"):undefined);
      case "Fill Price": if(pension)return "—";if(split)return "—";return cell(label,price,price===null?"—":formatUnitPrice(Number(price),currency),editable&&(exact||t?.bondPurchase)?saveTrade("price"):undefined);
      case "Commission":case "Fee": {
        if(pension)return cell(pension.pensionKind==="valuation"?"Fee already reflected in balance":label,pension.fee,money(pension.fee,"EUR"),pension.role||["withdrawal","valuation"].includes(pension.pensionKind)?saveTrade("commission"):undefined);
        if(split)return "—";
        const fee=exact?.commission??(c?.kind==="EXCHANGE"?c.edit?.fee??"0":null),code=c?.edit?.feeCurrency??currency;
        return cell(label,fee,money(fee,code),exact&&editable?saveTrade("commission"):c?.kind==="EXCHANGE"?saveMoney?.("fee"):undefined);
      }
      case "Amount":
        if(pension)return cell(label,pension.amount,money(pension.amount,"EUR"),saveTrade("amount")); if(split)return "—";case "Net Dividend": {
        if(t)return cell(label,nativeTotal,money(nativeTotal),editable?saveTrade("amount"):undefined);
        if(c?.kind==="EXCHANGE"&&c.edit)return <span className="inline-grid gap-0">{cell("Sold",c.edit.amount,money(c.edit.amount),saveMoney?.("amount"))}{cell("Bought",c.edit.toAmount??null,money(c.edit.toAmount??null,c.edit.toCurrency),saveMoney?.("toAmount"))}</span>;
        return cell(label,c?.edit?.amount??c?.dividend?.amount??c?.amount??null,formatCurrency(Number(c!.amount),currency,true),saveMoney?.("amount"));
      }
      case "Cash Balance": {
        if(t)return balance?formatCurrency(Number(balance.balance),balance.currency):"—";
        if(c?.kind==="EXCHANGE"&&c.edit)return <span className="inline-grid gap-0">{cashRows.filter(leg=>leg.id.startsWith(`cash:${c.edit!.id}:`)&&!leg.id.endsWith(":fee")).map(leg=><span key={leg.id}>{formatCurrency(Number(cashRows.find(fee=>fee.id===`cash:${c.edit!.id}:fee`&&fee.currency===leg.currency)?.balance??leg.balance),leg.currency)}</span>)}</span>;
        return money(c!.balance);
      }
      case "Notes": return cell(label,note,<span title={note||undefined} className={"block max-w-64 truncate"}>{note||"—"}</span>,(pension||exact&&editable)?saveTrade("note"):saveMoney?.("note"),"text");
      case "Sold": return <span className="inline-flex items-center gap-2"><CurrencyIcon compact flag currency={currency}/>{cell(label,c!.edit!.amount,money(c!.edit!.amount),saveMoney?.("amount"))}</span>;
      case "Bought": return <span className="inline-flex items-center gap-2"><CurrencyIcon compact flag currency={c!.edit!.toCurrency!}/>{cell(label,c!.edit!.toAmount!,money(c!.edit!.toAmount!,c!.edit!.toCurrency),saveMoney?.("toAmount"))}</span>;
      case "Exchange Rate": return c?.edit?.toAmount&&cashDecimal(c.edit.amount).gt(0)?`1 ${currency} = ${cashDecimal(c.edit.toAmount).div(c.edit.amount).toDecimalPlaces(6).toFixed()} ${c.edit.toCurrency}`:"—";
      default:return "—";
    }
  };
  const remove=()=>{if(pension){setPensionDelete(true);return;}if(t)onRemoveTrade(t);else if(c?.dividend)dividendActions.onRemove(c.dividend);else if(c?.edit)cashActions.onRemove(c.edit);};
  return <><tr className="border-t border-border/60 hover:bg-white/[0.018]" aria-busy={busy||undefined}>{columns[category].filter(label=>showNotes||label!=="Notes").map(label=><td key={label} data-record-heading={label==="Asset"||label==="Asset / Currency"||label==="Sold"?"":undefined} data-label={label==="Date"?undefined:tr(label)} className={cn("px-3 py-1.5 align-middle",category==="all"&&label!=="Date"&&"sm:px-2",!["Date","Asset","Asset / Currency","Movement","Notes"].includes(label)&&"text-right font-mono",label==="Date"&&"w-32 min-w-32 whitespace-nowrap text-left font-mono",label==="Notes"&&cn("text-muted-foreground",category==="all"?"w-32 max-w-32":"max-w-[200px]"))}>{render(label)}</td>)}<td data-record-actions className="px-2 py-2">{(t?(Boolean(pension)||!t.locked||t.bondPurchase)&&t.positionId&&t.assetType!=="savings":c?.edit||c?.dividend)?<button type="button" className="grid size-8 place-items-center rounded-md text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40" aria-label={tr("Delete transaction")} disabled={busy||removing} onClick={remove}><TrashIcon aria-hidden size={14}/></button>:null}</td></tr>{pensionDelete&&pension&&t?.assetId?<PensionDeleteDialog assetId={t.assetId} eventId={pension.eventId} role={pension.role} revision={pension.revision} onClose={()=>setPensionDelete(false)}/>:null}</>;
}
