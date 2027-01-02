"use client";
import {useSmallScreen} from "./use-small-screen";
import { useFormatters } from "@/lib/i18n/formatters";

import {formatChartMonth} from "../presentation/chart-date";
import { useT,useIntlLocale } from "@/lib/i18n/provider";

import type { PriceHistory } from '@/modules/quotes/domain/price-history';
import type { PositionTransactionView } from '../application/get-position-history';
import { positionTrailingHistory } from '../domain/position-trailing-history';
import { PositionTrailingChart } from './position-trailing-chart';
import { usePositionMoney } from "./position-money-context";

import { englishLabel } from "@/lib/english-labels";

import { CHART_PERIODS, periodStart, monthlyObservationTime, type ChartPeriod } from "../domain/chart-period";
import { useMemo, useState } from "react";
import { Area, AreaChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";
import type { HistorySlot } from "@/modules/portfolio/domain/position-history";


import { useTouchTooltip } from "@/modules/portfolio/ui/use-touch-tooltip";

type EvolutionRow = {
  month: string;
  label: string;
  slot: HistorySlot;
  value: number | null;
  applied: number | null;
} & Record<string, number | null | string | HistorySlot>;

const PRESETS = CHART_PERIODS;

const GAP_FILL = "oklch(1 0 0 / 0.035)";


export function PositionEvolutionChart({
  slots,
  selectedMonth,
  scopeLabel,valuationOnly=false,prices=null,transactions=[],asOf,priceUnitScale=1,
}: {
  valuationOnly?:boolean;prices?:PriceHistory|null;transactions?:PositionTransactionView[];asOf?:string;priceUnitScale?:number;
  slots: HistorySlot[];
  selectedMonth: string;
  quoted: boolean;
  quoteSymbol: string | null;
  ticker: string | null;

  scopeLabel: "account" | "all";
}) {
 const tr = useT(),locale=useIntlLocale();
 const mobile=useSmallScreen();

 const { formatBrl,formatAxis } = usePositionMoney();

  const touch = useTouchTooltip();

  const { rows, bridges, missingRuns, defaultEnd } = useMemo(() => buildRows(slots, selectedMonth,locale), [slots, selectedMonth,locale]);
  const selectedSlot=slots.find(slot=>slot.month===selectedMonth&&slot.kind==='present');
  const returns=useMemo(()=>Object.fromEntries(PRESETS.map(preset=>[preset.key,positionTrailingHistory(prices,transactions,asOf??'',selectedSlot?.kind==='present'?selectedSlot.quantity:null,priceUnitScale,preset.key)])) as Record<ChartPeriod,ReturnType<typeof positionTrailingHistory>>,[prices,transactions,asOf,selectedSlot,priceUnitScale]);
  const [selectedPeriod, setSelectedPeriod] = useState<ChartPeriod>("all");
  const [rangeState, setRange] = useState<{ key: string; range: [number, number] } | null>(null);
  const rangeKey = `${rows.length}:${rows[0]?.month ?? ""}`;
  const range: [number, number] =
    rangeState && rangeState.key === rangeKey ? rangeState.range : [0, Math.max(rows.length - 1, 0)];

  if (rows.length === 0) {
    return null;
  }

  const selectedRow = rows.find((row) => row.month === selectedMonth);
  const gainLabel=(period:ChartPeriod)=>{const value=returns[period].percent;return value===null?'—':`${value>=0?'+':''}${value.toFixed(2)}%`;};

  const hasApplied = rows.some((row) => row.applied !== null);
  const appliedEstimated = rows.some(
    (row) => row.slot.kind === "present" && row.applied !== null && row.slot.recorded === null,
  );
  const byLabel = new Map(rows.map((row) => [row.label, row]));

  const applyPreset = (months: number | "ytd" | "all") => {
    const lastIndex = rows.length - 1;

    if (months === "all") {
      setRange({ key: rangeKey, range: [0, lastIndex] });
      return;
    }

    if (months === "ytd") {
      const year = rows[defaultEnd]?.month.slice(0, 4);
      const firstOfYear = rows.findIndex((row) => row.month.startsWith(`${year}-`));
      setRange({ key: rangeKey, range: [firstOfYear === -1 ? 0 : firstOfYear, defaultEnd] });
      return;
    }

    if (months === 1) {
      const cutoff = periodStart(monthlyObservationTime(rows[defaultEnd].month), "1m");
      const first = rows.findIndex(row => monthlyObservationTime(row.month) >= cutoff);
      setRange({ key: rangeKey, range: [Math.max(0, first), defaultEnd] });
      return;
    }
    setRange({ key: rangeKey, range: [Math.max(defaultEnd - months, 0), defaultEnd] });
  };

  return (
    <div>
      {!valuationOnly?<p className="mb-3 text-xs text-muted-foreground">{tr("TWR")}</p>:null}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <ul aria-label={tr("Legend")} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="h-0.5 w-3.5 rounded-full bg-primary" />{tr("Position value")}</li>
          {hasApplied ? (
            <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground" data-testid="applied-legend">
              <span className="w-3.5 border-t border-dashed border-muted-foreground" />
              {appliedEstimated ? tr("Invested amount (estimated)") : tr("Invested amount")}
            </li>
          ) : null}
          {missingRuns.length > 0 ? (
            <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="size-2.5 rounded-[3px] border border-border" style={{ backgroundColor: GAP_FILL }} />{tr("No reporting month in history")}</li>
          ) : null}
        </ul>


      </div>


      {!valuationOnly&&(returns[selectedPeriod].points.length||selectedPeriod==='1m') ? <PositionTrailingChart points={returns[selectedPeriod].points}/> : <div className="h-[300px] w-full" data-testid="position-evolution-chart" {...touch.containerProps}>
        <ResponsiveContainer height="100%" width="100%">
          <AreaChart
            data={rows.slice(range[0], range[1] + 1)}
            margin={{ top: 8, right: mobile?0:4, bottom: 0, left: mobile?0:4 }}
          >
            <defs>
              <linearGradient id="position-value-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.26} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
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
            {missingRuns.map((run) => (
              <ReferenceArea
                key={run.key}
                x1={run.from}
                x2={run.to}
                fill={GAP_FILL}
                fillOpacity={1}
                ifOverflow="hidden"
              />
            ))}
            {selectedRow ? (
              <ReferenceLine
                x={selectedRow.label}
                stroke="var(--primary)"
                strokeOpacity={0.45}
                strokeDasharray="3 3"
                ifOverflow="hidden"
              />
            ) : null}
            <Tooltip
              filterNull={false}
              cursor={{ stroke: "oklch(1 0 0 / 0.12)" }}
              content={({ active, label }) => {
                const row = byLabel.get(String(label ?? ""));

                if (!active || !row) {
                  return null;
                }

                return (
                  <EvolutionTooltip
                    row={row}
                    scopeLabel={scopeLabel}
                  />
                );
              }}
            />
            <Area
              dataKey="value"
              name={tr("Position value")}
              type="monotone"
              stroke="var(--primary)"
              strokeWidth={2}
              fill="url(#position-value-fill)"
              connectNulls={false}
              dot={(props) => <ValueDot {...props} rows={rows.slice(range[0], range[1] + 1)} selectedMonth={selectedMonth} />}
              activeDot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
            />
            {hasApplied ? (
              <Line
                dataKey="applied"
                name={tr("Invested amount")}
                type="stepAfter"
                stroke="var(--muted-foreground)"
                strokeOpacity={0.8}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                activeDot={false}
                connectNulls={false}
              />
            ) : null}
            {bridges.map((key) => (
              <Line
                key={key}
                dataKey={key}
                type="linear"
                stroke="var(--primary)"
                strokeOpacity={0.55}
                strokeWidth={1.5}
                strokeDasharray="3 4"
                dot={false}
                activeDot={false}
                connectNulls
                legendType="none"
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>}
        {!valuationOnly&&returns[selectedPeriod].percent===null ? <p role="status" className="mt-3 text-center text-xs text-muted-foreground">{tr("Not enough daily history to calculate this return.")}</p> : null}
        <div role="group" aria-label={tr("Chart period")} className="chart-period-control mt-4 grid grid-cols-3 gap-1 sm:grid-cols-6">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              aria-pressed={selectedPeriod === preset.key}
              onClick={() => { setSelectedPeriod(preset.key); applyPreset(preset.months); }}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 ${selectedPeriod === preset.key ? "bg-white/[0.06] text-foreground" : "text-muted-foreground"}`}
            >
              {tr(englishLabel(preset.label))}
              {!valuationOnly?<span className={cn("mt-1 block font-mono text-[10px]", gainLabel(preset.key).startsWith("-") ? "text-destructive" : "text-primary")}>{gainLabel(preset.key)}</span>:null}
            </button>
          ))}
        </div>
    </div>
  );
}

function buildRows(slots: HistorySlot[], selectedMonth: string,locale:string) {
  const firstIndex = slots.findIndex((slot) => slot.kind === "present");

  if (firstIndex === -1) {
    return { rows: [] as EvolutionRow[], bridges: [] as string[], missingRuns: [], defaultEnd: 0 };
  }

  const rows: EvolutionRow[] = slots.slice(firstIndex).map((slot) => ({
    month: slot.month,
    label: formatChartMonth(slot.month,locale),
    slot,
    value: slot.kind === "present" ? slot.valueBrl : null,
    applied: slot.kind === "present" ? slot.appliedBrl : null,
  }));


  const bridges: string[] = [];
  let lastPresent = -1;

  rows.forEach((row, index) => {
    if (row.slot.kind !== "present") {
      return;
    }

    if (row.slot.step?.acrossMissing && lastPresent !== -1) {
      const key = `ponte${bridges.length}`;
      bridges.push(key);

      for (const [rowIndex, entry] of rows.entries()) {
        entry[key] = rowIndex === lastPresent || rowIndex === index ? (entry.value as number) : null;
      }
    }

    lastPresent = index;
  });


  const missingRuns: { key: string; from: string; to: string }[] = [];
  let runStart = -1;

  rows.forEach((row, index) => {
    if (row.slot.kind === "missing") {
      if (runStart === -1) {
        runStart = index;
      }

      return;
    }

    if (runStart !== -1) {
      missingRuns.push({ key: rows[runStart].month, from: rows[runStart - 1].label, to: row.label });
      runStart = -1;
    }
  });


  const lastPresentIndex = rows.findLastIndex((row) => row.slot.kind === "present");
  const selectedIndex = rows.findIndex((row) => row.month === selectedMonth);
  const defaultEnd = Math.min(
    rows.length - 1,
    Math.max(lastPresentIndex + (lastPresentIndex < rows.length - 1 ? 1 : 0), selectedIndex),
  );

  return { rows, bridges, missingRuns, defaultEnd };
}

function ValueDot({
  cx,
  cy,
  index,
  rows,
  selectedMonth,
}: {
  cx?: number;
  cy?: number;
  index?: number;
  rows: EvolutionRow[];
  selectedMonth: string;
}) {
  const row = typeof index === "number" ? rows[index] : undefined;

  if (!row || row.value === null || typeof cx !== "number" || typeof cy !== "number") {
    return null;
  }

  const isolated = rows[index! - 1]?.value == null && rows[index! + 1]?.value == null;
  const selected = row.month === selectedMonth;

  if (!selected && !isolated) {
    return null;
  }

  return (
    <circle
      cx={cx}
      cy={cy}
      r={selected ? 4.5 : 3}
      fill="var(--primary)"
      stroke="var(--card)"
      strokeWidth={2}
    />
  );
}

function EvolutionTooltip({
  row,
  scopeLabel,
}: {
  row: EvolutionRow;
  scopeLabel: "account" | "all";
}) {
 const { formatSharePercent } = useFormatters();

 const tr = useT();

 const { formatBrl } = usePositionMoney();

  const slot = row.slot;

  return (
    <div className="max-w-[260px] rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
      <p className="text-[11px] font-medium text-foreground">{tr(englishLabel(row.label))}</p>
      {slot.kind === "missing" ? (
        <p className="mt-1 text-[11px] text-muted-foreground">{tr("No reporting month in history")}</p>
      ) : slot.kind === "absent" ? (
        <>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {scopeLabel === "account" ? tr("Outside this account") : tr("Outside the portfolio")}
          </p>
          {slot.elsewhere.length > 0 ? (
            <p className="mt-0.5 text-[10px] text-muted-foreground">{tr("In") + " "}{slot.elsewhere.join(", ")}</p>
          ) : null}
        </>
      ) : (
        <>
          <p className="mt-1 font-mono text-xs text-foreground">{formatBrl(slot.valueBrl)}</p>
          <div className={cn("mt-2 space-y-1")}>
            {slot.appliedBrl !== null ? (
              <>
                <TooltipRow label={tr("Invested amount")} value={formatBrl(slot.appliedBrl)} />
                <TooltipRow label={tr("Total Gain")} value={formatBrl(slot.gainBrl ?? slot.valueBrl - slot.appliedBrl)} />
              </>
            ) : null}
            <TooltipRow label={tr("Allocation")} value={formatSharePercent(slot.share)} />
          </div>
          {scopeLabel === "all" ? (
            <p className="mt-1.5 text-[10px] text-muted-foreground">{tr("In") + " "}{slot.accounts.join(", ")}</p>
          ) : null}
        </>
      )}
    </div>
  );
}

function TooltipRow({ label, value }: { label: string; value: string }) {
 const tr = useT();

  return (
    <div className="flex items-center gap-3">
      <span className="text-[10px] text-muted-foreground">{tr(englishLabel(label))}</span>
      <span className="ml-auto font-mono text-[10px] text-muted-foreground">{value}</span>
    </div>
  );
}
