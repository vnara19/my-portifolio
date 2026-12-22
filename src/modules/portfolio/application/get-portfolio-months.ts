import { cache } from "react";
import { getCashState } from "./cash";
import { getCashFx } from "./cash-valuation";
import { cashValue, cashValuationFx } from "../domain/cash-reporting";
import { readRequestFiatMonthSeries } from "@/modules/quotes/application/request-fiat-history";
import { Prisma, type PortfolioMonthStatus } from "@/generated/prisma/client";
import { getUserDb } from "@/lib/user-db";
import { toMonthParam } from "@/modules/portfolio/presentation/reference-month";

export type PortfolioMonthSummary = {
  id: string;
  month: string;
  referenceDate: Date;
  status: PortfolioMonthStatus;
  totalBrl: number;
  changeBrl: number | null;
  changePercent: number | null;
};

export const getPortfolioMonths = cache(async function getPortfolioMonths(): Promise<PortfolioMonthSummary[]> {
  const prisma = await getUserDb();

  if (!prisma) {
    return [];
  }

  try {
    const months = await prisma.portfolioMonth.findMany({
      orderBy: { referenceDate: "asc" },
      select: {
        id: true,
        referenceDate: true,
        status: true,
        positions: { select: { totalBrl: true } },
      },
    });

    const cash = await getCashState(), fx = cash ? await getCashFx() : null;
    const references = cash ? await readRequestFiatMonthSeries() : [];
    const cashTotals = new Map(months.map(month => {
      const on = new Date(Math.min(Date.now(), Date.UTC(month.referenceDate.getUTCFullYear(), month.referenceDate.getUTCMonth() + 1, 0))).toISOString().slice(0, 10);
      const points = references.filter(row => row.referenceDate.getTime() === month.referenceDate.getTime());
      const value = cash && fx ? cashValue(cash.legs, on, "BRL", cashValuationFx({ USD: points.find(row => row.symbol === "USD")?.valueBrl.toNumber() ?? null, EUR: points.find(row => row.symbol === "EUR")?.valueBrl.toNumber() ?? null }, fx, on)) : 0;
      if (value === null) throw new Error("Cash valuation is unavailable.");
      return [month.id, value];
    }));
    return months.map((month, index) => {
      const totalBrl = month.positions
        .reduce((total, position) => total.plus(position.totalBrl), new Prisma.Decimal(0))
        .toNumber() + (cashTotals.get(month.id) ?? 0);
      const previous = months[index - 1];
      const previousTotalBrl = previous
        ? previous.positions
            .reduce((total, position) => total.plus(position.totalBrl), new Prisma.Decimal(0))
            .toNumber() + (cashTotals.get(previous.id) ?? 0)
        : null;
      const changeBrl = previousTotalBrl === null ? null : totalBrl - previousTotalBrl;

      return {
        id: month.id,
        month: toMonthParam(month.referenceDate),
        referenceDate: month.referenceDate,
        status: month.status,
        totalBrl,
        changeBrl,
        changePercent:
          changeBrl === null || previousTotalBrl === null || previousTotalBrl === 0
            ? null
            : (changeBrl / previousTotalBrl) * 100,
      };
    });
  } catch {
    return [];
  }
});
