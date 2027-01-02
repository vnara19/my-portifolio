"use client";
import {useSmallScreen} from "./use-small-screen";
import {formatChartMonth} from '../presentation/chart-date';
import { useFormatters } from "@/lib/i18n/formatters";

import { useT,useIntlLocale } from "@/lib/i18n/provider";

import { usePositionMoney } from "./position-money-context";

import { englishLabel } from "@/lib/english-labels";

import { CHART_PERIODS, periodStart, monthlyObservationTime, type ChartPeriod } from "../domain/chart-period";
import { useState } from "react";
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";
import type { HistorySlot } from "@/modules/portfolio/domain/position-history";


import { useTouchTooltip } from "@/modules/portfolio/ui/use-touch-tooltip";

type ChangeRow = {
  month: string;
  label: string;
  slot: HistorySlot;
  change: number | null;

  flow: number | null;

  income: number | null;

  mixed: number | null;
};

type Period = ChartPeriod;
const PERIODS = CHART_PERIODS;

export function BalanceChangeChart({
  slots,
  selectedMonth,
  scope,recordedOnly=false,title,
}: {
  slots: HistorySlot[];
  selectedMonth: string;
  scope: "account" | "all";recordedOnly?:boolean;title?:string;
}) {
 const locale=useIntlLocale(),monthLabel=(key:string)=>formatChartMonth(key,locale);
 const { formatPercent } = useFormatters();

 const tr = useT();
 const mobile=useSmallScreen();

 const { formatBrl, formatSignedBrl,formatAxis } = usePositionMoney();

  const touch = useTouchTooltip();
  const [period, setPeriod] = useState<Period>("all");
  const firstIndex = slots.findIndex((slot) => slot.kind === "present");
  const allRows: ChangeRow[] =
    firstIndex === -1
      ? []
      : slots.slice(firstIndex).map((slot) => {
          const step = slot.kind === "present" ? slot.step : null;
          const change = step ? step.changeBrl : null;
          const known = step && (step.source !== "estimated" || step.priceEffectBrl !== null);
          const flow = step && known ? roundCents((step.flowBrl ?? 0) + (step.internalBrl ?? 0)) : null;

          return {
            month: slot.month,
            label: monthLabel(slot.month),
            slot,
            change,
            flow,
            income: change !== null && flow !== null ? roundCents(change - flow) : null,
            mixed: change !== null && flow === null ? change : null,
          };
        });
  const rows = periodRows(allRows, selectedMonth, period);
  const byLabel = new Map(rows.map((row) => [row.label, row]));

  const hasMixed = rows.some((row) => row.mixed !== null);

  if (!allRows.some((row) => row.change !== null)) {
    return (
      <div>{title?<h2 id="balance-change-title" className="text-base font-semibold">{title}</h2>:null}<div className="grid h-[220px] place-items-center rounded-xl border border-dashed border-border/70 px-6 text-center text-[11px] leading-5 text-muted-foreground">{tr("No consecutive reporting months to compare.")}</div></div>
    );
  }

  return (
    <div data-testid="balance-change-chart">
      <header className="compact-chart-header mb-3 flex flex-wrap items-center justify-between gap-3">{title?<h2 id="balance-change-title" className="text-base font-semibold">{title}</h2>:null}      <div role="group" aria-label={tr("Monthly change period")} className="chart-period-control compact-periods flex items-center gap-0.5 rounded-lg border border-border bg-card/60 p-0.5">
        {PERIODS.map((option) => (
          <button
            key={option.key}
            type="button"
            aria-pressed={period === option.key}
            onClick={() => setPeriod(option.key)}
            className={cn(
              "rounded-md px-2.5 py-1 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
              period === option.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tr(englishLabel(option.label))}
          </button>
        ))}
      </div>
      </header>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
      <ul aria-label={tr("Legend")} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="size-2.5 rounded-[3px] bg-chart-up" />{tr(recordedOnly?"Recorded Result":"Return")}</li>
        <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="size-2.5 rounded-[3px] bg-chart-down" />{tr(recordedOnly?"Negative Recorded Result":"Negative return")}</li>
        <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="size-2.5 rounded-[3px] bg-foreground/30" />{tr("Contributions and withdrawals")}</li>
        {hasMixed ? (
          <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="size-2.5 rounded-[3px] bg-foreground/60" />{tr("Change without recorded transactions")}</li>
        ) : null}
      </ul>

      </div>
      <div className="h-[260px] w-full" {...touch.containerProps}>
      <ResponsiveContainer height="100%" width="100%">
        <BarChart
          data={rows}
          stackOffset="sign"
          margin={{ top: 8, right: mobile?0:4, bottom: 0, left: mobile?0:4 }}
        >
          <XAxis
            axisLine={false}
            dataKey="label"
            tick={{ fill: "var(--muted-foreground)", fontSize: mobile?9:10 }}
            tickLine={false}
            minTickGap={12}
          />
          <YAxis
              tickCount={10}
              minTickGap={18}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: mobile?9:10 }}
            tickFormatter={(value: number) => mobile?formatAxis(value):formatBrl(value, { compact: true })}
            tickLine={false}
            width={mobile?38:62}
          />
          <ReferenceLine y={0} stroke="var(--border)" />
          <Tooltip
            filterNull={false}
            cursor={{ fill: "oklch(1 0 0 / 0.04)" }}
            content={({ active, label }) => {
              const row = byLabel.get(String(label ?? ""));

              if (!active || !row) {
                return null;
              }

              const slot = row.slot;

              return (
                <div className="max-w-[240px] rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
                  <p className="text-[11px] font-medium text-foreground">{tr(englishLabel(row.label))}</p>
                  {slot.kind === "missing" ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">{tr("No reporting month in history")}</p>
                  ) : slot.kind === "absent" ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {scope === "account" ? tr("Outside this account") : tr("Outside the portfolio")}
                    </p>
                  ) : slot.step ? (
                    <>
                      <p className="mt-1 font-mono text-xs text-foreground">{formatSignedBrl(slot.step.changeBrl)}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {slot.step.changePercent !== null ? `${formatPercent(slot.step.changePercent)} ` : ""}
                        {tr("since") + " "}{monthLabel(slot.step.fromMonth)}{tr("· balance") + " "}{formatBrl(slot.valueBrl)}
                      </p>
                      {row.flow !== null ? (
                        <div className="mt-2 space-y-0.5 text-[10px]">
                          <p className="flex justify-between gap-4 text-muted-foreground">{tr("Contributions and withdrawals") + " "}<span className="font-mono text-foreground">{formatSignedBrl(row.flow)}</span>
                          </p>
                          <p className="flex justify-between gap-4 text-muted-foreground">{tr(recordedOnly?"Recorded Result":"Return") + " "}<span className="font-mono text-foreground">{formatSignedBrl(row.income ?? 0)}</span>
                          </p>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {slot.entryBrl !== null ? tr("Back") : tr("Opening")} {" " + tr("with") + " "}{formatBrl(slot.valueBrl)}
                    </p>
                  )}
                </div>
              );
            }}
          />
          <Bar dataKey="flow" name={tr("Contributions and withdrawals")} stackId="change" maxBarSize={28}>
            {rows.map((row) => (
              <Cell key={row.month} fill="var(--foreground)" fillOpacity={row.month === selectedMonth ? 0.42 : 0.2} />
            ))}
          </Bar>
          <Bar dataKey="income" name={tr(recordedOnly?"Recorded Result":"Return")} stackId="change" maxBarSize={28}>
            {rows.map((row) => (
              <Cell
                key={row.month}
                fill={(row.income ?? 0) >= 0 ? "var(--chart-up)" : "var(--chart-down)"}
                fillOpacity={row.month === selectedMonth ? 1 : 0.55}
              />
            ))}
          </Bar>
          <Bar dataKey="mixed" name={tr("Balance change")} stackId="change" maxBarSize={28}>
            {rows.map((row) => (
              <Cell key={row.month} fill="var(--foreground)" fillOpacity={row.month === selectedMonth ? 0.75 : 0.45} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
}


function periodRows(rows: ChangeRow[], selectedMonth: string, period: Period) {
  if (period === "all" || rows.length === 0) {
    return rows;
  }

  const selectedIndex = rows.findIndex((row) => row.month === selectedMonth);
  const end = selectedIndex === -1 ? rows.length - 1 : selectedIndex;

  if (period === "ytd") {
    const year = rows[end].month.slice(0, 4);
    return rows.slice(0, end + 1).filter((row) => row.month.startsWith(`${year}-`));
  }

  if (period === "1m") {
    const cutoff = periodStart(monthlyObservationTime(rows[end].month), period);
    return rows.slice(0,end+1).filter(row => monthlyObservationTime(row.month) >= cutoff);
  }
  const size = CHART_PERIODS.find(p=>p.key===period)?.months as number;
  return rows.slice(Math.max(end - size + 1, 0), end + 1);
}

function roundCents(value: number) {
  return Math.round(value * 100) / 100;
}
