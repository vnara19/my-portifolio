import { periodStart, type ChartPeriod } from "./chart-period";
import { cashDecimal, type CashCurrency } from "./cash-ledger";
import { dividendReceivedAmount, type DividendPayment } from "./dividends";
export type DividendHistoryPoint = { day: string; value: number | null };
/** Period-relative cumulative actual receipts, one daily pass, captured receipt FX.
 * Coupons/forecasts and earlier periods never enter the selected-period total. */
export function dividendHistorySeries(payments: DividendPayment[], through: string, currency: CashCurrency, period: ChartPeriod, historyStart?: string): DividendHistoryPoint[] {
  const end=Date.parse(through); if(!Number.isFinite(end)) return [];
  const first=historyStart ?? payments.filter(row=>row.kind==="DIVIDEND" && row.day<=through).map(row=>row.day).sort()[0] ?? through;
  const start=Math.max(periodStart(end,period),Date.parse(first)); if(!Number.isFinite(start) || start>end)return [];
  const records=payments.filter(row=>row.kind==="DIVIDEND" && Date.parse(row.day)>=start && row.day<=through).sort((a,b)=>a.day.localeCompare(b.day));
  const points:DividendHistoryPoint[]=[{day:new Date(start-86400000).toISOString().slice(0,10),value:0}];
  let index=0,total=cashDecimal("0"),missing=false;
  for(let time=start;time<=end;time+=86400000){
    const day=new Date(time).toISOString().slice(0,10);
    while(index<records.length && records[index].day<=day){const value=dividendReceivedAmount(records[index++],currency);if(value===null)missing=true;else total=total.plus(value);}
    points.push({day,value:missing?null:total.toNumber()});
  }
  return points;
}
