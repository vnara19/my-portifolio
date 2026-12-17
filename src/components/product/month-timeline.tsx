"use client";

/** The global reporting-month selector preserves navigation context and offers a compact mobile picker. */

import { useQueryState } from "nuqs";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, useTransition } from "react";
import { useHotkeys } from "react-hotkeys-hook";

import { createMonthReturnCache } from "./month-return-cache";
import { useReportingCurrency } from "@/modules/portfolio/ui/reporting-currency-context";
import { MonthStrip, type MonthStripItem } from "@/components/product/month-strip";
import { confirmDiscardChanges, hasPendingChanges } from "@/components/product/unsaved-changes";
import type { PortfolioMonthSummary } from "@/modules/portfolio/application/get-portfolio-months";
import { formatMonth, formatPercent } from "@/modules/portfolio/presentation/portfolio-format";

type MonthTimelineProps = {
  months: PortfolioMonthSummary[];
  selectedMonth: string;


  scoped?: boolean;
  monthlyReturns?: Record<string, number | null>;
  returnCacheKey?: string;
};


const returnCache = createMonthReturnCache();
const noServerReturns = () => null;

export function MonthTimeline({ months, selectedMonth, scoped = false, monthlyReturns, returnCacheKey }: MonthTimelineProps) {
  const currency = useReportingCurrency();
  const cachedReturns = useSyncExternalStore(returnCache.subscribe,
    useCallback(() => returnCacheKey ? returnCache.read(returnCacheKey) : null, [returnCacheKey]), noServerReturns);
  useEffect(() => {
    if (returnCacheKey && monthlyReturns !== undefined) returnCache.write(returnCacheKey, monthlyReturns);
  }, [returnCacheKey, monthlyReturns]);
  const shownReturns = monthlyReturns ?? cachedReturns;
  const [isPending, startTransition] = useTransition();
  const [monthParam, setMonth] = useQueryState("mes", { shallow: false, startTransition });
  const calendarSeen=useRef<string|null>(null);
  useEffect(() => {
    const followCalendar = () => {
      if (document.visibilityState !== "visible" || hasPendingChanges()) return;
      const current = new Date().toISOString().slice(0,7);
      if (months.at(-1)?.month !== current) return;
      let previous = calendarSeen.current;
      try { previous ??= sessionStorage.getItem("portfolio:calendar-month"); } catch {}
      if (previous === current) return;
      calendarSeen.current=current;
      try { sessionStorage.setItem("portfolio:calendar-month",current); } catch {}
      if (monthParam && monthParam !== current) void setMonth(null,{history:"replace"});
    };
    // Let AppRouter hydration settle before a calendar-driven URL replacement.
    const initialCheck=window.setTimeout(followCalendar,0);
    const timer=window.setInterval(followCalendar,60_000);
    document.addEventListener("visibilitychange",followCalendar);
    return ()=>{window.clearTimeout(initialCheck);window.clearInterval(timer);document.removeEventListener("visibilitychange",followCalendar);};
  }, [months,monthParam,setMonth]);
  const items = useMemo(() => months.map(month => toItem(month, shownReturns?.[month.month] ?? null, currency)), [months, shownReturns, currency]);


  const activeMonth =
    monthParam !== null && months.some((month) => month.month === monthParam) ? monthParam : selectedMonth;
  const activeIndex = months.findIndex((month) => month.month === activeMonth);

  const goTo = (month: string) => {
    if (month === activeMonth || !confirmDiscardChanges()) {
      return;
    }

    void setMonth(month);
  };

  const select = (index: number) => {
    const target = months[index];

    if (target) {
      goTo(target.month);
    }
  };


  useHotkeys("left", () => select(activeIndex - 1), [activeIndex, months, activeMonth]);
  useHotkeys("right", () => select(activeIndex + 1), [activeIndex, months, activeMonth]);

  if (months.length === 0) {
    return null;
  }

  return (
    <MonthStrip
      items={items}
      selected={activeMonth}
      onSelect={goTo}
      pending={isPending}
      scoped={scoped}
    />
  );
}

function toItem(month: PortfolioMonthSummary, monthlyReturn: number | null, currency: string): MonthStripItem {
  return {
    month: month.month,
    name: formatMonth(month.referenceDate),
    short: formatMonthLabel(month.referenceDate),
    description: monthlyReturn === null ? undefined : `${formatPercent(monthlyReturn)} monthly return (${currency})`,
    marker: monthlyReturn === null || Math.abs(monthlyReturn) < 0.005 ? "none" : monthlyReturn > 0 ? "up" : "down",
  };
}

function formatMonthLabel(referenceDate: Date) {
  const label = new Intl.DateTimeFormat("en-GB", {
    month: "short",
    timeZone: "UTC",
  })
    .format(referenceDate)
    .replace(".", "");

  return label.charAt(0).toLocaleUpperCase("en-GB") + label.slice(1);
}
