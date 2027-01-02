"use client";
import {useSmallScreen} from "./use-small-screen";
import {RiskHelp} from "./risk-help";
import {formatChartMonth} from "../presentation/chart-date";
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { useId, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CashHistoryPoint } from "../domain/cash-history-series";
import { CHART_PERIODS, periodStart, type ChartPeriod } from "../domain/chart-period";
import { useReportingCurrency } from "./reporting-currency-context";


import { useTouchTooltip } from "./use-touch-tooltip";
export function CashHistoryChart({ points, asOf }: { points: CashHistoryPoint[]; asOf: string }) {
 const { formatChartDay, formatCurrency } = useFormatters();

 const intl = useIntlLocale();
 const mobile=useSmallScreen();

 const tr = useT();

  const [period, setPeriod] = useState<ChartPeriod>("all");
  const currency = useReportingCurrency(), touch = useTouchTooltip(), gradient = useId();
  const start = periodStart(Date.parse(asOf), period), rows = points.filter(row => Date.parse(row.day) >= start && row.day <= asOf);
  const values = rows.flatMap(row => row.value === null ? [] : [row.value]);
  const high = Math.max(0, ...values), low = Math.min(0, ...values), zero = high === low ? 1 : high / (high - low);
  return <section aria-label={tr("Cash")} className="premium-panel mt-6 min-w-0 rounded-[24px] p-3 sm:p-7"><div className="compact-chart-header mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><h2 className="text-base font-semibold">{tr("Cash")}</h2><RiskHelp name={tr("Cash")}>{tr("Shows the cash balance over time, including deposits, withdrawals and payments, converted to the portfolio currency.")}</RiskHelp></div><div className="chart-period-control compact-periods flex flex-wrap" role="group" aria-label={tr("Cash period")}>{CHART_PERIODS.map(item => <button key={item.key} type="button" aria-pressed={period === item.key} onClick={() => setPeriod(item.key)} className={`rounded-full px-3 py-2 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${period === item.key ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}>{tr(item.label)}</button>)}</div></div><div className="h-[320px] min-w-0" {...touch.containerProps}>{rows.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={rows} margin={{ left: 0, right: mobile?0:12, top: 10, bottom: 0 }}><defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset={zero} stopColor="var(--primary)"/><stop offset={zero} stopColor="var(--destructive)"/></linearGradient></defs><CartesianGrid vertical={false} strokeDasharray="3 5" stroke="var(--border)"/><XAxis dataKey="day" minTickGap={45} tick={{ fontSize: mobile?9:11 }} tickFormatter={day => formatChartMonth(String(day),intl)}/><YAxis domain={low === high ? [0, 1] : [low, high]} width={mobile?38:70} tickCount={8} tick={{ fontSize: mobile?9:11 }} tickFormatter={value => new Intl.NumberFormat(intl, { ...(mobile?{}:{style: "currency", currency}), notation: "compact", maximumFractionDigits: 1 }).format(value)}/><ReferenceLine y={0} stroke="var(--muted-foreground)" strokeWidth={1.5}/><Tooltip content={({ active, payload, label }) => !active || !payload?.length ? null : <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs leading-5 shadow-xl"><p className="text-muted-foreground">{formatChartDay(String(label))}</p><p className="flex items-center gap-4"><span>{tr("Cash")}</span><span className="font-mono">{typeof payload[0].value === "number" ? formatCurrency(payload[0].value, currency) : "—"}</span></p></div>}/><Area dataKey="value" name={tr("Cash")} type="stepAfter" connectNulls={false} stroke={`url(#${gradient})`} fill={`url(#${gradient})`} fillOpacity={0.12} strokeWidth={2} isAnimationActive={false}/></AreaChart></ResponsiveContainer> : <p className="text-sm text-muted-foreground">{tr("No cash history for this period.")}</p>}</div></section>;
}
