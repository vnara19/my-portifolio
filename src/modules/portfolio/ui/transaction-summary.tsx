"use client";
import {isCashIncome} from "../domain/transaction-groups";
import {usePositionMoney} from "./position-money-context";
import {useReportingCurrency} from "./reporting-currency-context";
import { useT, useIntlLocale } from '@/lib/i18n/provider';
import type { CashRow } from '../application/get-cash-panel';
import type { PositionTransactionView } from '../application/get-position-history';
import { CASH_CURRENCIES } from '../domain/cash-ledger';
import { cashHistoryTotals } from '../domain/cash-history';
import { conversionSummary } from '../domain/conversion-summary';
import { RecordedTotals } from './position-transactions';
import { DividendTotal } from './dividend-history';
import type { TransactionCategory } from './transaction-table';
import { SummaryMovementLabel } from './summary-movement-label';
import { CurrencyIcon } from './asset-icon';
import { useCurrencySettings } from './currency-settings-context';
import { cn } from '@/lib/utils';

export function TransactionSummary({category,trades,rows,currency}:{category:TransactionCategory;trades:PositionTransactionView[];rows:CashRow[];currency:string}){
 const tr=useT(),locale=useIntlLocale(),{currency:tradeCurrency}=usePositionMoney(),reportingCurrency=useReportingCurrency();
 const numberFormat=new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2});
 const number=(amount:string)=>numberFormat.format(Number(amount));
 const all=category==='all',dividends=rows.filter(row=>isCashIncome(row.kind));
 const conversions=conversionSummary(rows);
 const {enabled}=useCurrencySettings();
 const conversionTotals=CASH_CURRENCIES.filter(code=>enabled.includes(code)&&(currency==='all'||currency===code)).map(code=>conversions.totals.find(total=>total.currency===code)??{currency:code,sold:'0',bought:'0',fees:'0'});
 const codes=CASH_CURRENCIES.filter(code=>enabled.includes(code)&&(currency==='all'||currency===code));
 const title='mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground';
 return <div data-testid="transaction-summary" className={cn('transaction-summary grid w-full min-w-0 gap-x-4 gap-y-3 border-b border-border/50 px-4 py-3',all?'grid-cols-1 sm:grid-cols-3':'grid-cols-1')}>
  {all||category==='cash'?<section className={cn("min-w-0",all&&"sm:col-span-3")}><h3 className={title}>{tr('Cash')}</h3><div className={cn('grid gap-2',currencyGrid(codes.length))}>
   {codes.map(code=>{const total=cashHistoryTotals(rows,code);return <dl key={code} className={"min-w-0 rounded-xl border border-border/70 px-3 py-2"}><dt className={"mb-1.5 flex items-center gap-2 font-mono text-[11px] font-medium"}><CurrencyIcon compact flag currency={code}/>{code}</dt><div className="grid min-w-0 flex-1 grid-cols-2 gap-3">{[['Deposits',total.deposits.toFixed()],['Withdrawals',total.withdrawals.toFixed()]].map(([label,amount])=><div key={label} className="min-w-0"><dt className="text-[10px] text-muted-foreground"><SummaryMovementLabel kind={label==="Deposits"?"in":"out"}>{tr(label)}</SummaryMovementLabel></dt><dd className="mt-0.5 break-words font-mono text-xs">{number(amount)}</dd></div>)}</div></dl>;})}
  </div></section>:null}
  {all||category==='trades'?<section className={cn("min-w-0",all&&"sm:col-span-2")}><h3 className={title}>{tr('Trades')} · {tradeCurrency}</h3><RecordedTotals compact transactions={trades}/></section>:null}
  {all||category==='dividends'?<section className="min-w-0"><h3 className={title}>{tr(dividends.some(row=>row.kind==='COUPON')?'Dividends and Coupons':'Dividends')} · {reportingCurrency}</h3><div className={cn('grid gap-2',!all&&'sm:grid-cols-3')}><DividendTotal rows={dividends} includeCoupons stretch labelCurrency={false}/>{!all?<><SummaryCount label={tr('Payments')} value={dividends.length}/><SummaryCount label={tr('Assets')} value={new Set(dividends.map(row=>row.asset?.id).filter(Boolean)).size}/></>:null}</div></section>:null}
  {enabled.length>1&&(all||category==='conversions')?<section className={cn("min-w-0",all&&"sm:col-span-3")}><h3 className={title}>{tr('Conversions')}</h3><div className={cn('grid gap-2',currencyGrid(conversionTotals.length))}>
   {conversionTotals.map(total=><dl key={total.currency} className={"min-w-0 rounded-xl border border-border/70 px-3 py-2"}><dt className={"mb-1.5 flex items-center gap-2 font-mono text-[11px] font-medium"}><CurrencyIcon compact flag currency={total.currency}/>{total.currency}</dt><div className="grid min-w-0 flex-1 grid-cols-3 gap-2">{[['Sold',total.sold],['Bought',total.bought],['Fees',total.fees]].map(([label,amount])=><div key={label} className="min-w-0"><dt className="text-[10px] text-muted-foreground">{tr(label)}</dt><dd className="mt-0.5 break-words font-mono text-xs">{number(amount)}</dd></div>)}</div></dl>)}
  </div></section>:null}
 </div>;
}
function SummaryCount({label,value}:{label:string;value:number}){return <dl className="min-w-0 rounded-xl border border-border/70 px-3 py-2"><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-1 font-mono text-sm">{value}</dd></dl>;}

function currencyGrid(count:number){return count<=1?"sm:grid-cols-1":count===2?"sm:grid-cols-2":"sm:grid-cols-3";}
