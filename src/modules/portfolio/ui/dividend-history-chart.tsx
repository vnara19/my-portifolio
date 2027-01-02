"use client";
import {useSmallScreen} from "./use-small-screen";
import {RiskHelp} from "./risk-help";
import {formatChartMonth} from '../presentation/chart-date';
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CHART_PERIODS, type ChartPeriod } from "../domain/chart-period";
import { dividendHistorySeries } from "../domain/dividend-history-series";
import type { DividendPayment } from "../domain/dividends";
import { useReportingCurrency } from "./reporting-currency-context";


import { useTouchTooltip } from "./use-touch-tooltip";
export function DividendHistoryChart({ payments, asOf, historyStart }: { payments: DividendPayment[]; asOf: string; historyStart?: string }) {
 const { formatChartDay, formatCurrency } = useFormatters();

 const intl = useIntlLocale();
 const mobile=useSmallScreen();

 const tr = useT();

  const [period,setPeriod]=useState<ChartPeriod>("all"),currency=useReportingCurrency(),touch=useTouchTooltip();
  const rows=useMemo(()=>dividendHistorySeries(payments,asOf,currency,period,historyStart),[payments,asOf,currency,period,historyStart]);
  const high=Math.max(1,...rows.flatMap(row=>row.value===null?[]:[row.value]));
  return <section aria-label={tr("Dividends")} className="premium-panel mt-6 min-w-0 rounded-[24px] p-3 sm:p-7">
    <div className="compact-chart-header mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Dividends")}</h2><RiskHelp name={tr("Dividends")}>{tr("Shows dividends received in the selected period, accumulated and converted at each payment’s exchange rate. Reinvestment is not assumed.")}</RiskHelp></div><div className="chart-period-control compact-periods flex flex-wrap" role="group" aria-label={tr("Dividends period")}>{CHART_PERIODS.map(item=><button key={item.key} type="button" aria-pressed={period===item.key} onClick={()=>setPeriod(item.key)} className={`rounded-full px-3 py-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${period === item.key ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}>{tr(item.label)}</button>)}</div></div>
    <div className="h-[320px] min-w-0" {...touch.containerProps}><ResponsiveContainer width="100%" height="100%"><LineChart data={rows} margin={{left:0,right:mobile?0:12,top:10,bottom:0}}>
      <CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--border)"/>
      <XAxis dataKey="day" minTickGap={45} tick={{fontSize:mobile?9:11}} tickFormatter={day=>formatChartMonth(new Date(day).toISOString(),intl)}/>
      <YAxis domain={[0,high]} tickCount={10} width={mobile?38:70} tick={{fontSize:mobile?9:11}} tickFormatter={value=>new Intl.NumberFormat(intl,{...(mobile?{}:{style:"currency",currency}),notation:"compact",maximumFractionDigits:1}).format(value)}/>
      <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1.5}/>
      <Tooltip content={({active,payload,label})=>!active||!payload?.length?null:<div className="rounded-xl border border-border bg-card px-3 py-2 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p><p className="flex items-center gap-4"><span className="flex items-center gap-1.5"><span aria-hidden="true" className="size-1.5 rounded-full bg-primary"/>{tr("Total Dividends")}</span><span className="font-mono">{typeof payload[0].value==="number" ? formatCurrency(payload[0].value,currency) : "—"}</span></p></div>}/>
      <Line dataKey="value" name={tr("Total Dividends")} type="stepAfter" connectNulls={false} stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false}/>
    </LineChart></ResponsiveContainer></div>
  </section>;
}
