"use client";
import { useFormatters } from "@/lib/i18n/formatters";
import { useT } from "@/lib/i18n/provider";
import { useCallback, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { removeTransactionAction, undoChangeAction, type EditActionResult } from "@/app/actions/edit-month";
import type { PortfolioLedger } from "../application/get-portfolio-ledger";
import { CollapsibleSection } from "./collapsible-section";
import { PositionMoneyProvider, usePositionMoney } from "./position-money-context";
import { PortfolioTransactions } from "./portfolio-transactions";
import type { CashPanelData } from "../application/get-cash-panel";
import type { DividendAsset } from "../domain/dividends";
import { EditToast, type EditToastState } from "./edit-toast";
import { cn } from "@/lib/utils";
import { assetTradeTransactions } from "../domain/transaction-groups";

type LedgerPanelProps={ledger:PortfolioLedger;selectedMonth:string;cash?:CashPanelData;dividendAssets?:DividendAsset[];section?:"all"|"months"|"transactions";assetId?:string;accountId?:string;compact?:boolean};
export function PortfolioLedgerPanel(props:LedgerPanelProps){
 return <PositionMoneyProvider currency="USD"><PortfolioLedgerContent {...props}/></PositionMoneyProvider>;
}
function PortfolioLedgerContent({ledger,selectedMonth,cash:cashData,dividendAssets=[],section="all",assetId,accountId,compact=false}:LedgerPanelProps){
 const {monthLabel,formatPercent}=useFormatters(),tr=useT(),router=useRouter(),params=useSearchParams();
 const {formatBrl,formatSignedBrl}=usePositionMoney();
 const [toast,setToast]=useState<EditToastState|null>(null);
 const [removing,startRemove]=useTransition(),[undoing,startUndo]=useTransition(),seq=useRef(0);
 const dismiss=useCallback(()=>setToast(null),[]);
 const notify=(result:EditActionResult)=>{setToast({id:++seq.current,tone:result.ok?"success":"error",message:result.message,undoToken:result.ok?result.undoToken:undefined});if(result.ok)router.refresh();};
 const cash=(value:number|null,signed=false)=>value===null?"—":signed?formatSignedBrl(value):formatBrl(value);
 const receiptIds=new Set(cashData?.rows.flatMap(row=>row.sourceTransactionId?[row.sourceTransactionId]:[])??[]);
 const transactions=assetId?assetTradeTransactions(ledger.transactions,assetId,accountId,receiptIds):ledger.transactions;
 return <>
 {section!=="transactions"?<>
 <CollapsibleSection id="portfolio-months" title={tr("Month By Month")} summary={`${ledger.rows.length} ${ledger.rows.length === 1 ? "month" : "months"}`} testId="portfolio-months-section">
 <div className="overflow-x-auto"><table className="mobile-record-table w-full min-w-[700px] border-collapse text-left" data-testid="portfolio-months"><thead><tr className="border-b border-border/60 text-[9px] font-semibold tracking-[0.13em] text-muted-foreground uppercase">
 <th className="px-5 py-3">{tr("Reporting Month")}</th><th className="px-4 py-3 text-right">{tr("Value (USD)")}</th><th className="px-4 py-3 text-right">{tr("Change")}</th><th className="px-4 py-3 text-right" title={tr("Change in value excluding contributions, withdrawals and opening balance adjustments. Includes prices, interest and currency movements.")}>{tr("Investment Change")}</th><th className="px-5 py-3 text-right">{tr("Contributions and Redemptions")}</th>
 </tr></thead><tbody>{[...ledger.rows].reverse().map(row=>{const query=new URLSearchParams(params.toString());query.set("mes",row.month);return <tr key={row.month} aria-current={row.month===selectedMonth?"date":undefined} className={cn("border-b border-border/55 align-top text-xs",row.month===selectedMonth?"bg-primary/5":"hover:bg-white/[0.018]")}>
 <td className="px-5 py-3"><Link prefetch={false} scroll={false} className="rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-primary" href={`/posicoes?${query}`}>{monthLabel(row.month)}</Link></td>
 <td data-label={tr("Value (USD)")} className="px-4 py-3 text-right font-mono" title={row.estimated ? tr("Some historical movements use monthly exchange rates or inferred funding.") : undefined}>{cash(row.value)}</td>
 <td data-label={tr("Change")} className="px-4 py-3 text-right font-mono"><p>{cash(row.change,true)}</p>{row.changePercent!==null ? <p className="mt-1 text-[10px] text-muted-foreground">{formatPercent(row.changePercent)}</p> : null}</td>
 <td data-label={tr("Investment Change")} className={cn("px-4 py-3 text-right font-mono",row.investmentChange!==null&&row.investmentChange>0?"text-primary":row.investmentChange!==null&&row.investmentChange<0?"text-destructive":"text-muted-foreground")} title={row.investmentChange===null ? tr("The transaction or exchange-rate history is incomplete.") : undefined}>{cash(row.investmentChange,true)}</td>
 <td data-label={tr("Contributions and Redemptions")} className="px-5 py-3 text-right font-mono"><p>{cash(row.flow,true)}</p></td>
 </tr>;})}</tbody></table></div>
 </CollapsibleSection>
 </>:null}

 {section!=="months"?<PortfolioTransactions transactions={transactions} originals={ledger.originals} nativeEntries={ledger.editEntries} cash={compact?undefined:cashData} assets={dividendAssets} embedded={section==="transactions"} compact={compact} removing={removing} onSaved={notify} onRemove={entry=>startRemove(async()=>notify(await removeTransactionAction({monthId:entry.monthId,transactionId:entry.id})))}/>:null}
 <EditToast toast={toast} onDismiss={dismiss} onUndo={token=>startUndo(async()=>notify(await undoChangeAction(token)))} undoing={undoing}/>
 </>;
}
