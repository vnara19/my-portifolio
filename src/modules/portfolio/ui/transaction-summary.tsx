"use client";
import { useT, useIntlLocale } from '@/lib/i18n/provider';
import type { CashPanelData, CashRow } from '../application/get-cash-panel';
import type { PositionTransactionView } from '../application/get-position-history';
import { CASH_CURRENCIES } from '../domain/cash-ledger';
import { cashHistoryTotals } from '../domain/cash-history';
import { conversionSummary } from '../domain/conversion-summary';
import { RecordedTotals } from './position-transactions';
import { DividendTotal } from './dividend-history';
import type { TransactionCategory } from './transaction-table';
import { cn } from '@/lib/utils';

export function TransactionSummary({category,trades,rows,data,currency}:{category:TransactionCategory;trades:PositionTransactionView[];rows:CashRow[];data:CashPanelData;currency:string}){
 const tr=useT(),locale=useIntlLocale();
 const numberFormat=new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2});
 const number=(amount:string)=>numberFormat.format(Number(amount));
 const all=category==='all',dividends=rows.filter(row=>row.kind==='DIVIDEND');
 const conversions=conversionSummary(rows);
 const codes=CASH_CURRENCIES.filter(code=>data.balances.some(row=>row.currency===code)&&(currency==='all'||currency===code));
 const title='mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground';
 return <div data-testid="transaction-summary" className={cn('transaction-summary grid w-full min-w-0 gap-4 border-b border-border/50 px-4 py-3',all?'grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,1.2fr)]':'grid-cols-1')}>
  {all||category==='cash'?<section className="min-w-0"><h3 className={title}>{tr('Cash')}</h3><div className={cn('grid gap-2',!all&&'sm:grid-cols-3')}>
   {codes.map(code=>{const total=cashHistoryTotals(rows,code);return <dl key={code} className={cn("min-w-0 rounded-xl border border-border/70 px-3 py-2",all&&"flex items-center gap-3")}><dt className={cn("font-mono text-[11px] font-medium",!all&&"mb-1.5")}>{code}</dt><div className="grid min-w-0 flex-1 grid-cols-2 gap-3">{[['Deposits',total.deposits.toFixed()],['Withdrawals',total.withdrawals.toFixed()]].map(([label,amount])=><div key={label} className="min-w-0"><dt className="text-[10px] text-muted-foreground">{tr(label)}</dt><dd className="mt-0.5 break-words font-mono text-xs">{number(amount)}</dd></div>)}</div></dl>;})}
  </div></section>:null}
  {all||category==='trades'?<section className="min-w-0"><h3 className={title}>{tr('Trades · USD')}</h3><RecordedTotals compact transactions={trades}/></section>:null}
  {all||category==='dividends'?<section className="min-w-0"><h3 className={title}>{tr('Dividends')}</h3><div className={cn('grid gap-2',!all&&'sm:grid-cols-3')}><DividendTotal rows={dividends} stretch/>{!all?<><SummaryCount label={tr('Payments')} value={dividends.length}/><SummaryCount label={tr('Assets')} value={new Set(dividends.map(row=>row.asset?.id).filter(Boolean)).size}/></>:null}</div></section>:null}
  {all||category==='conversions'?<section className="min-w-0"><h3 className={title}>{tr('Conversions')} <span className="font-mono font-normal">{conversions.count}</span></h3><div className={cn('grid gap-2',!all&&'sm:grid-cols-3')}>
   {conversions.totals.map(total=><dl key={total.currency} className={cn("min-w-0 rounded-xl border border-border/70 px-3 py-2",all&&"flex items-center gap-2")}><dt className={cn("font-mono text-[11px] font-medium",!all&&"mb-1.5")}>{total.currency}</dt><div className="grid min-w-0 flex-1 grid-cols-3 gap-2">{[['Sold',total.sold],['Bought',total.bought],['Fees',total.fees]].map(([label,amount])=><div key={label} className="min-w-0"><dt className="text-[10px] text-muted-foreground">{tr(label)}</dt><dd className="mt-0.5 break-words font-mono text-xs">{number(amount)}</dd></div>)}</div></dl>)}
   {!conversions.count?<p className="rounded-xl border border-border/70 p-3 text-xs text-muted-foreground">{tr('No conversions.')}</p>:null}
  </div></section>:null}
 </div>;
}
function SummaryCount({label,value}:{label:string;value:number}){return <dl className="min-w-0 rounded-xl border border-border/70 px-3 py-2"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-1 font-mono text-sm">{value}</dd></dl>;}
