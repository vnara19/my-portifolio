"use client";
import {useSmallScreen} from "./use-small-screen";
import { cashHoldingVisible } from "../domain/cash-holding-visibility";
import { Fragment, useState } from "react";
import { HoldingIdentity, HoldingExpandButton } from "./holding-identity";
import { categoryColor } from "../presentation/category-colors";
import { useIntlLocale } from "@/lib/i18n/provider";
import { holdingZeroText } from "./holding-table-columns";
import { useFormatters } from "@/lib/i18n/formatters";
import { useT } from "@/lib/i18n/provider";
import type { CashPanelData } from "../application/get-cash-panel";
import { CASH_CURRENCIES, cashDecimal } from "../domain/cash-ledger";
import type { PositionFilters } from "../presentation/position-filters";
import type { HoldingColumn } from "./holding-table-columns";
import { CurrencyIcon } from "./asset-icon";

type Props = { data: CashPanelData; columns: HoldingColumn[]; native: boolean; showZero: boolean; reportingCurrency: "USD"|"EUR"|"BRL"; usdRate: number|null; eurRate: number|null; totalBrl: number; filters: PositionFilters };
/** Display existing cash balances only; these rows never become investment positions. */
export function CashHoldingRows({data,columns,native,showZero,reportingCurrency,usdRate,eurRate,totalBrl,filters}:Props) {
 const locale=useIntlLocale(),mobile=useSmallScreen();
 const tr=useT(), {formatCurrency,formatDay,formatSharePercent}=useFormatters();
 const [expanded,setExpanded]=useState<string|null>(null);
 const rates={BRL:1,USD:usdRate??data.ratesBrl?.USD??null,EUR:eurRate??data.ratesBrl?.EUR??null};
 return CASH_CURRENCIES.map(currency=>{
  const balance=data.balances.find(row=>row.currency===currency);
  if(!balance||!cashHoldingVisible(currency,balance.amount,showZero,filters,tr("Cash")))return null;
  const amount=Number(balance.amount),rate=rates[currency];
  const brl=rate!==null?cashDecimal(balance.amount).mul(rate).toNumber():null;
  const target=native?currency:reportingCurrency,targetRate=rates[target];
  const value=target===currency?amount:brl!==null&&targetRate!==null&&targetRate>0?cashDecimal(String(brl)).div(targetRate).toNumber():null;
  const history=data.holdingMovements?.filter(row=>row.currency===currency)??[];
  const open=expanded===currency;
  const details=open?<section className="overflow-hidden rounded-xl border border-border bg-card" aria-label={`${tr("Transactions")} · ${currency}`}><h3 className="border-b border-border px-3 py-2 text-xs font-semibold">{tr("Transactions")} · {currency}</h3><div className="max-h-[420px] overflow-auto"><table className="mobile-record-table w-full text-left text-xs"><thead><tr>{['Date','Movement','Amount','Cash Balance','Notes'].map(label=><th key={label} className="px-3 py-2 text-muted-foreground">{tr(label)}</th>)}</tr></thead><tbody>{history.map(row=><tr key={row.id} className="border-t border-border/55"><td className="px-3 py-2 font-mono">{formatDay(new Date(`${row.day}T00:00:00Z`))}</td><td data-label={tr('Movement')} className="px-3 py-2">{tr(row.label)}</td><td data-label={tr('Amount')} className={`px-3 py-2 font-mono whitespace-nowrap ${cashDecimal(row.amount).lt(0)?'text-destructive':'text-primary'}`}>{formatCurrency(Number(row.amount),currency)}</td><td data-label={tr('Cash Balance')} className="px-3 py-2 font-mono whitespace-nowrap">{formatCurrency(Number(row.balance),currency)}</td><td data-label={tr('Notes')} className="max-w-40 px-3 py-2 wrap-anywhere text-muted-foreground">{row.note||'—'}</td></tr>)}</tbody></table></div></section>:null;
  return <Fragment key={currency}><tr data-testid="cash-holding-row" className="hover:bg-white/[0.018]">
   <td data-record-heading className="px-4 py-3 align-top sm:w-[292px] sm:min-w-[292px] sm:max-w-[292px]"><div className="flex min-w-0 items-start gap-2 sm:w-[260px]"><HoldingExpandButton label={`${tr("Show asset transactions")} · ${currency}`} expanded={open} onClick={()=>setExpanded(open?null:currency)}/><button type="button" onClick={()=>setExpanded(open?null:currency)} className="min-w-0 flex-1 rounded-sm text-foreground/90 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"><HoldingIdentity color={categoryColor("Caixa")} classLabel={tr("Cash")} icon={<CurrencyIcon compact flag currency={currency}/>} ticker={currency} name={tr(({USD:"US Dollar",EUR:"Euro",BRL:"Brazilian Real"})[currency])}/></button></div></td>
   {open&&mobile?<td data-mobile-record-details colSpan={columns.length+1}>{details}</td>:null}
   {columns.map(column=>{let text=column.format==="text"?"—":holdingZeroText(column,target,locale);let unavailable=column.format!=="text";switch(column.id){case 'last':{const unit=target===currency?1:rate!==null&&targetRate!==null&&targetRate>0?rate/targetRate:null;text=unit===null?holdingZeroText(column,target,locale):formatCurrency(unit,target);unavailable=unit===null;break;}case 'totalBrl':text=value===null?holdingZeroText(column,target,locale):formatCurrency(value,target);unavailable=value===null;break;case 'share':text=brl===null?holdingZeroText(column,target,locale):formatSharePercent(totalBrl===0?0:brl/totalBrl*100);unavailable=brl===null;break;case 'quantity':text=new Intl.NumberFormat(locale,{maximumFractionDigits:8}).format(amount);unavailable=false;break;case 'assetClass':case 'productType':text=tr('Cash');break;case 'currency':text=currency;break;case 'country':text=tr(({USD:'United States',EUR:'Europe',BRL:'Brazil'})[currency]);break;}return <td key={column.id} data-label={tr(column.label)} aria-label={unavailable?tr("Data unavailable; displayed as zero."):undefined} className={`px-4 py-3 text-right align-top font-mono text-xs whitespace-nowrap ${column.format!=="text"&&(unavailable||(column.id==="quantity"?amount===0:column.id==="share"?brl===0:value===0))?"text-muted-foreground":"text-foreground/85"}`}>{text}</td>;})}
  </tr>{open&&!mobile?<tr data-record-details><td colSpan={columns.length+1} className="p-2 sm:p-3">{details}</td></tr>:null}</Fragment>;
 });
}
