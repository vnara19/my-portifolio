"use client";
import { useIntlLocale, useFormatters } from "@/lib/i18n/formatters";

import { useT } from "@/lib/i18n/provider";

import { usePositionMoney } from "./position-money-context";

/** Show observed market prices alongside the position's cost basis and dated cash movements. */

import { englishLabel } from "@/lib/english-labels";

import { CHART_PERIODS, periodStart, type ChartPeriod } from "../domain/chart-period";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { cn } from "@/lib/utils";
import { monthFromKey } from "@/modules/portfolio/domain/position-history";

import { formatUsd, monthLabel } from "@/modules/portfolio/presentation/position-page";
import { portfolioQuoteHistory, type PriceHistory, type PricePoint } from "@/modules/quotes/domain/price-history";
import { useTouchTooltip } from "@/modules/portfolio/ui/use-touch-tooltip";

type Currency = "BRL" | "USD";

export type PriceMarker = { day: string; kind: "CONTRIBUTION" | "WITHDRAWAL"; unitPriceBrl: number; quantity:number|null; amountBrl:number|null };
type RangeKey = ChartPeriod;

type PriceRow = {
  t: number;
  point: PricePoint;
  value: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

const dayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" });


export function AssetPriceChart({
  prices,
  symbol,
  selectedMonth,firstTransactionDay,
  averagePriceBrl,
  averageLabel,
  markers = [],
}: {
  prices: PriceHistory;
  symbol: string;
  selectedMonth: string;firstTransactionDay:string;
  averagePriceBrl: number | null;
  averageLabel: string;

  markers?: PriceMarker[];
}) {
 const { formatPercent } = useFormatters();

 const intl = useIntlLocale();

 const tr = useT();

 const { formatBrl, formatPriceBrl } = usePositionMoney();

  const touch = useTouchTooltip();
  const [rangeKey, setRangeKey] = useState<RangeKey>("all");
  const [hovered,setHovered]=useState<{marker:PriceMarker}|{average:true}|null>(null);
  const activeCurrency: Currency = "BRL";
  const activeRange: RangeKey = rangeKey;

  const points = portfolioQuoteHistory(prices,firstTransactionDay).points;
  const lastT = points.at(-1)?.t ?? 0;
  const startT = activeRange === "all" ? (points[0]?.t ?? 0) : periodStart(lastT, activeRange);

  const rows: PriceRow[] = points
    .filter((point) => point.t >= startT)
    .map((point) => ({ t: point.t, point, value: activeCurrency === "BRL" ? point.valueBrl : point.valueUsd }))
    .filter((row) => row.value !== null);

  if (points.length === 0) {
    return (
      <div className="grid h-[240px] place-items-center rounded-xl border border-dashed border-border/70 px-6 text-center text-[11px] text-muted-foreground">{tr("No quotes recorded for") + " "}{symbol}.
      </div>
    );
  }

  const first = rows[0];
  const last = rows.at(-1);
  const firstValue = first?.value ?? null;
  const lastValue = last?.value ?? null;
  const change = firstValue && lastValue ? (lastValue / firstValue - 1) * 100 : null;
  const domain: [number, number] = [first?.t ?? startT, last?.t ?? lastT];
  const ticks = timeTicks(domain[0], domain[1]);
  const selectedStart = monthFromKey(selectedMonth).getTime();
  const selectedEnd = new Date(Date.UTC(new Date(selectedStart).getUTCFullYear(), new Date(selectedStart).getUTCMonth() + 1, 0)).getTime();
  const format = (value: number) => (activeCurrency === "BRL" ? formatPriceBrl(value) : `US$ ${formatUsd(value)}`);

  // Keep markers visible across the selected range.
  const visibleMarkers =
    activeCurrency === "BRL"
      ? markers
          .map((marker) => ({ ...marker, t: Date.parse(`${marker.day}T00:00:00.000Z`) }))
          .filter((marker) => marker.t >= domain[0] && marker.t <= domain[1] + DAY_MS * 31)
      : [];

  const tableRows=rows.length>180?[...new Map(rows.map(row=>[row.point.month,row])).values()]:rows;
  const ranges = [...CHART_PERIODS];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {change !== null ? (
            <span
              data-testid="price-range-change"
              className={cn(
                "rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold",
                change >= 0 ? "bg-chart-up/12 text-chart-up" : "bg-chart-down/12 text-chart-down",
              )}
            >
              {tr("Price change") + " "}{formatPercent(change)}
            </span>
          ) : null}
        </div>
        <Segmented
          label={tr("Chart period")}
          options={ranges}
          value={activeRange}
          onChange={(next) => {setHovered(null);setRangeKey(next as RangeKey);}}
        />
      </div>

      <ul aria-label={tr("Legend")} className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-0.5 w-3.5 rounded-full bg-primary" />{tr("Market price")}</li>
        {averagePriceBrl !== null && activeCurrency === "BRL" ? (
          <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="w-3.5 border-t border-dashed border-[#a78bfa]" />
            {averageLabel}
          </li>
        ) : null}
        {visibleMarkers.length > 0 ? (
          <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground" data-testid="price-markers-legend">
            <span className="size-2 rounded-full bg-chart-up" />{tr("Contribution")}<span className="ml-1.5 size-2 rounded-full bg-chart-down" />{tr("Withdrawal")}</li>
        ) : null}
      </ul>

      <div className="relative h-[300px] w-full sm:h-[320px]" data-testid="asset-price-chart" {...touch.containerProps} onTouchCancel={event=>{setHovered(null);touch.containerProps.onTouchCancel(event);}}>
        <ResponsiveContainer height="100%" width="100%">
          <LineChart data={rows} margin={{ top: 16, right: 8, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" strokeOpacity={0.55}/>
            <XAxis
              axisLine={false}
              dataKey="t"
              type="number"
              scale="time"
              domain={domain}
              ticks={ticks}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              tickFormatter={(value: number) => new Intl.DateTimeFormat(intl,{timeZone:'UTC',...(domain[1]-domain[0]<=90*DAY_MS?{day:'2-digit' as const,month:'short' as const}:{month:'short' as const,year:'2-digit' as const})}).format(new Date(value))}
              tickLine={false}
            />
            <YAxis
              tickCount={12}
              interval={0}
              minTickGap={12}
              axisLine={false}
              domain={["auto", "auto"]}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              tickFormatter={(value: number) =>
                activeCurrency === "BRL"
                  ? formatBrl(value, { compact: true })
                  : `US$ ${value.toLocaleString("en-GB", { notation: "compact", maximumFractionDigits: 1 })}`
              }
              tickLine={false}
              width={62}
            />
            <ReferenceArea
              x1={selectedStart}
              x2={selectedEnd}
              fill="var(--primary)"
              fillOpacity={0.07}
              ifOverflow="hidden"
            />
            {averagePriceBrl !== null && activeCurrency === "BRL" ? (
              <ReferenceLine
                y={averagePriceBrl}
                stroke="#a78bfa"
                strokeOpacity={1}
                strokeDasharray="5 4"
                ifOverflow="extendDomain"
                shape={({x1,y1,x2,y2}:{x1:number;y1:number;x2:number;y2:number})=><g tabIndex={0} role="button" aria-label={`${averageLabel}: ${format(averagePriceBrl)}`} className="outline-none focus-visible:stroke-foreground" onMouseEnter={()=>{if(!touch.isTouch())setHovered({average:true});}} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered({average:true})} onBlur={()=>setHovered(null)} onTouchStart={()=>setHovered({average:true})} onTouchEnd={()=>setHovered(null)} onKeyDown={event=>{if(event.key==='Escape')setHovered(null);}}>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={14} pointerEvents="stroke"/>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#a78bfa" strokeDasharray="5 4" pointerEvents="none"/>
                </g>}
              />
            ) : null}
            <Tooltip
              cursor={{ stroke: "oklch(1 0 0 / 0.12)" }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as PriceRow | undefined;

                if (hovered || !active || !row) {
                  return null;
                }

                return (
                  <div className="rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
                    <p className="font-mono text-xs text-foreground">
                      {row.value === null ? "—" : format(row.value)}
                    </p>
                    <p className="mt-1 text-[10px] text-muted-foreground">{tr("Quote for") + " "}{dayFormat.format(new Date(row.t))}
                    </p>
                  </div>
                );
              }}
            />
            {visibleMarkers.map((marker, index) => (
              <ReferenceDot
                key={`${marker.day}-${index}`}
                x={marker.t}
                y={marker.unitPriceBrl}
                r={4}
                fill={marker.kind === "CONTRIBUTION" ? "var(--chart-up)" : "var(--chart-down)"}
                stroke="var(--card)"
                strokeWidth={1.5}
                ifOverflow="extendDomain"
                shape={({cx,cy})=><g tabIndex={0} role="button" aria-label={tr("{0} on {1}, price {2}", {"0": String(marker.kind==='CONTRIBUTION'?'Contribution':'Withdrawal'), "1": String(dayFormat.format(new Date(marker.t))), "2": String(format(marker.unitPriceBrl))})} className="cursor-pointer outline-none focus-visible:[&>circle:last-child]:stroke-foreground" onMouseEnter={()=>{if(!touch.isTouch())setHovered({marker});}} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered({marker})} onBlur={()=>setHovered(null)} onClick={()=>{if(!touch.isTouch())setHovered({marker});}} onTouchStart={()=>setHovered({marker})} onTouchEnd={()=>setHovered(null)} onKeyDown={event=>{if(event.key==='Escape')setHovered(null);if(event.key==='Enter'||event.key===' '){event.preventDefault();setHovered({marker});}}}>
                  <circle cx={cx} cy={cy} r={13} fill="transparent" pointerEvents="all"/>
                  <circle cx={cx} cy={cy} r={4.5} fill={marker.kind==='CONTRIBUTION'?'var(--chart-up)':'var(--chart-down)'} stroke="var(--card)" strokeWidth={1.5} pointerEvents="none"/>
                </g>}
              />
            ))}
            <Line
              dataKey="value"
              name={tr("Market price")}
              type="linear"
              stroke="var(--primary)"
              strokeWidth={2}
              dot={rows.length===1?{ r: 3, fill: "var(--primary)", strokeWidth: 0 }:false}
              activeDot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
        {hovered ? <div role="tooltip" className="pointer-events-none absolute top-2 right-2 z-20 max-w-[min(280px,calc(100%-16px))] rounded-xl border border-border bg-card/95 p-3 text-xs leading-5 shadow-lg backdrop-blur">
          {'marker' in hovered?<>
            <p className="font-medium" style={{color:hovered.marker.kind==='CONTRIBUTION'?'var(--chart-up)':'var(--chart-down)'}}>{hovered.marker.kind==='CONTRIBUTION'?tr("Contribution"):tr("Withdrawal")}</p>
            <p className="text-muted-foreground">{dayFormat.format(new Date(hovered.marker.day))}</p>
            {hovered.marker.quantity!==null?<p>{tr("Quantity:") + " "}<span className="font-mono">{new Intl.NumberFormat(intl,{maximumFractionDigits:8}).format(hovered.marker.quantity)}</span></p>:null}
            <p>{tr("Execution price:") + " "}<span className="font-mono">{format(hovered.marker.unitPriceBrl)}</span></p>
            {hovered.marker.amountBrl!==null?<p>{hovered.marker.kind==='CONTRIBUTION'?tr("Total paid"):tr("Proceeds")}: <span className="font-mono">{formatBrl(hovered.marker.amountBrl)}</span></p>:null}
          </>:<><p className="text-[#a78bfa]">{averageLabel}</p><p className="font-mono">{averagePriceBrl===null?'—':format(averagePriceBrl)}</p></>}
        </div> : null}
      </div>

      <table className="sr-only">
        <caption>{rows.length>180 ? tr("Monthly summary of quote history") : tr("Quote history")} {" " + tr("for") + " "}{symbol}</caption>
        <thead>
          <tr>
            <th scope="col">{tr("Date")}</th>
            <th scope="col">{tr("Source")}</th>
            <th scope="col">{tr("Value")}</th>
          </tr>
        </thead>
        <tbody>
          {tableRows.map((row) => (
            <tr key={row.point.day}>
              <th scope="row">{dayFormat.format(new Date(row.t))}</th>
              <td>{pointLabel(row.point)}</td>
              <td>{format(row.value!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
 const tr = useT();

  return (
    <div role="group" aria-label={tr(englishLabel(label))} className="flex items-center gap-0.5 rounded-lg border border-border bg-card/60 p-0.5">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
          className={cn(
            "rounded-md px-2.5 py-1 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
            value === option.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tr(englishLabel(option.label))}
        </button>
      ))}
    </div>
  );
}


function timeTicks(start: number, end: number) {
  if (end <= start) {
    return [start];
  }

  if(end-start<=90*DAY_MS){
    const step=Math.max(1,Math.ceil((end-start)/DAY_MS/6));
    return Array.from({length:Math.floor((end-start)/DAY_MS/step)+1},(_,index)=>start+index*step*DAY_MS);
  }
  const startDate = new Date(start);
  const endDate = new Date(end);
  const months =
    (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12 + endDate.getUTCMonth() - startDate.getUTCMonth();
  const step = [1, 2, 3, 6, 12, 24].find((candidate) => months / candidate <= 7) ?? 24;
  const ticks: number[] = [];
  let year = startDate.getUTCFullYear();
  let month = startDate.getUTCMonth();

  for (;;) {
    const lastDay = Date.UTC(year, month + 1, 0);

    if (lastDay > end) {
      break;
    }

    if (lastDay >= start && (year * 12 + month) % step === step - 1) {
      ticks.push(lastDay);
    }

    month += 1;

    if (month === 12) {
      month = 0;
      year += 1;
    }
  }

  return ticks;
}

function pointLabel(point: PricePoint) {
  if(point.source==='daily')return `Market price on ${dayFormat.format(new Date(point.t))}`;
  return point.open ? `Latest quote for ${monthLabel(point.month)}` : `Closing price for ${monthLabel(point.month)}`;
}
