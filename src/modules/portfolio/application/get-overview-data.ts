import {pensionFundingLegs} from '../domain/investment-cash';
import { readRequestFiatHistory, readRequestFiatMonthSeries } from "@/modules/quotes/application/request-fiat-history";
import {incomeMetadata} from "../domain/fixed-income-exposure";
import { getCashState } from "./cash";
import { getCashFx } from "./cash-valuation";
import { cashGains, cashValue, cashValuationFx, realizedHistoryWithCash } from "../domain/cash-reporting";
import { replayCash } from "../domain/cash-ledger";
import { dividendIncomeTotal } from "../domain/dividends";
import {holdingCountryMetadata} from "../domain/country-exposure";
import type { ReportingCurrency } from "../domain/reporting-preference";
import { sectorExposure } from "../domain/sector-exposure";
import { cache } from "react";
import { bondChartLabels } from "../presentation/bond-chart-labels";
import { buildPortfolioDistribution, type PortfolioDistribution, type DistributionHolding } from "../domain/portfolio-distribution";
import { englishLabel } from "@/lib/english-labels";
import { maturityChartLabel } from "../presentation/position-display";
import { historicalClosingValues } from "./historical-closing-values";
import { getMonthPositions } from "./get-month-positions";
import { exposureCurrency } from "../presentation/position-display";
import { getPortfolioGains } from "@/modules/portfolio/application/get-portfolio-gains";
import type { PortfolioGains } from "@/modules/portfolio/domain/portfolio-gains";
import { Prisma, type PortfolioMonthStatus } from "@/generated/prisma/client";
import { getUserDb } from "@/lib/user-db";
import { assetTypeOf } from "@/modules/portfolio/domain/classification";
import { toMonthParam } from "@/modules/portfolio/presentation/reference-month";
import { readMonthQuoteValues } from "@/modules/quotes/application/month-quote-values";
import { addMonths, currentReferenceMonth } from "@/modules/quotes/domain/calendar";


import { reportingAmounts, reportingChange, type ReportingAmounts, type ReportingChange } from "@/modules/portfolio/domain/reporting-currency";

export const PERIOD_START = new Date(Date.UTC(2023, 9, 1));

export type OverviewHistoryPoint = {
  month: string;
  day?: string;
  date: Date;
  totalBrl: number;
  cashBrl?: number;
  totalUsd?: number | null;
  totalEur?: number | null;
  totalReference?: number | null;
  byClassReference?: Record<string,number>;
  byCurrencyReference?: Record<string,number>;
  byClassUsd?: Record<string, number>;
  byCurrencyUsd?: Record<string, number>;
  byClass: Record<string, number>;
  byCurrency: Record<string, number>;
};

export type OverviewData = {
  dividendsReceived: number | null;
  referenceDate: Date;
  monthStatus: PortfolioMonthStatus;
  totalBrl: number;
  totalUsd: number | null;
  usdRate: number | null;
  btcRate: number | null;
  eurRate: number | null;
  gains: PortfolioGains;
  realizedHistory: {day:string;value:number}[];
  holdingResults: {assetId:string;name:string;ticker:string|null;assetType:string|null;quoteSymbol:string|null;maturityDate?:string|null;sold:boolean;principal:number;totalUsd:number|null}[];
  accountingCurrency: ReportingCurrency;
  reporting: { total: ReportingAmounts; monthly: ReportingChange; annual: ReportingChange; allTime: ReportingChange };
  changeBrl: number | null;
  changePercent: number | null;

  previousMonth: Date | null;
  previousMissing: boolean;
  change12mBrl: number | null;
  change12mPercent: number | null;
  yearAgoMonth: Date;
  yearAgoMissing: boolean;
  periodStart: Date;

  beforePeriodStart: boolean;
  changeSinceStartBrl: number | null;
  changeSinceStartPercent: number | null;
  positionCount: number;
  institutionCount: number;
  history: OverviewHistoryPoint[];

  distribution: PortfolioDistribution;
  byType: { label: string; valueBrl: number; valueUsd?: number | null; share: number }[];
  classLabels: string[];
  currencyLabels: string[];
};

/** Canonical date keys deduplicate equivalent page/header reads within one user request. */
export function getOverviewData(referenceDate?:Date,currency:ReportingCurrency="USD"):Promise<OverviewData|null>{return requestOverviewData(referenceDate?.toISOString(),currency);}
const requestOverviewData=cache(async function requestOverviewData(referenceKey:string|undefined,currency:ReportingCurrency): Promise<OverviewData | null> {
  const referenceDate=referenceKey?new Date(referenceKey):undefined;
  const prisma = await getUserDb();

  if (!prisma) {
    return null;
  }

  try {
    const months = await prisma.portfolioMonth.findMany({
      orderBy: { referenceDate: "asc" },
      select: {
        referenceDate: true,
        status: true,

        positions: {
          where: { quantity: { gt: 0 } },
          select: {
            quantity: true,
            totalBrl: true,
            asset: { select: { baseCurrency: true, assetType: true, quoteSymbol: true, name: true, cashAccount: true } },
            account: { select: { institutionId: true } },
            allocations: { select: { assetClass: true, subclass: true, weight: true } },
          },
        },
      },
    });

    const requestedIndex = referenceDate
      ? months.findIndex((month) => month.referenceDate.getTime() === referenceDate.getTime())
      : -1;
    const selectedIndex = requestedIndex === -1 ? months.length - 1 : requestedIndex;
    const selected = months[selectedIndex];

    if (!selected) return null;
    const cash = await getCashState();
    const cashFx = cash ? await getCashFx() : null;
    if (!months.some((month) => month.positions.length > 0) && !cash?.movements.length && !(await prisma.positionTransaction.findFirst({ select: { id: true } }))) return null;

    const closingValues = await historicalClosingValues(selected.referenceDate, selected.positions.flatMap(p=>p.asset.quoteSymbol?[p.asset.quoteSymbol]:[]));
    for (const position of selected.positions) {
      const close = position.asset.quoteSymbol ? closingValues.get(position.asset.quoteSymbol) : undefined;
      if (close !== undefined) position.totalBrl = position.quantity.mul(close);
    }
    const history: OverviewHistoryPoint[] = months.map((month) => {
      const byClass: Record<string, number> = {};
      const byCurrency: Record<string, number> = {};
      let total = new Prisma.Decimal(0);

      for (const position of month.positions) {
        total = total.plus(position.totalBrl);
        const currency = exposureCurrency(assetTypeOf(position.asset), position.asset.baseCurrency);
        byCurrency[currency] = (byCurrency[currency] ?? 0) + position.totalBrl.toNumber();

        if (position.allocations.length === 0) {
          byClass["Unclassified"] =
            (byClass["Unclassified"] ?? 0) + position.totalBrl.toNumber();
          continue;
        }

        for (const allocation of position.allocations) {
          const value = position.totalBrl.mul(allocation.weight).toNumber();
          const label = allocation.subclass === "Stablecoin" ? "Cripto" : allocation.assetClass;
          byClass[label] = (byClass[label] ?? 0) + value;
        }
      }

      return {
        month: toMonthParam(month.referenceDate),
        date: month.referenceDate,
        totalBrl: total.toNumber(),
        byClass,
        byCurrency,
      };
    });


    const selectedHistory = history[selectedIndex];
    const byTime = new Map(history.map((point) => [point.date.getTime(), point]));
    const previousMonth = addMonths(selected.referenceDate, -1);
    const yearAgoMonth = addMonths(selected.referenceDate, -12);
    const previousHistory = byTime.get(previousMonth.getTime()) ?? null;
    const yearAgoHistory = byTime.get(yearAgoMonth.getTime()) ?? null;
    const firstHistory = history.find((point) => point.date.getTime() >= PERIOD_START.getTime()) ?? history[0];
    const beforePeriodStart = selected.referenceDate.getTime() < firstHistory.date.getTime();
    let changeBrl = previousHistory ? selectedHistory.totalBrl - previousHistory.totalBrl : null;
    let change12mBrl = yearAgoHistory ? selectedHistory.totalBrl - yearAgoHistory.totalBrl : null;
    let changeSinceStartBrl =
      selected.referenceDate.getTime() > firstHistory.date.getTime()
        ? selectedHistory.totalBrl - firstHistory.totalBrl
        : null;

    // Independent quote reads share one network wait instead of three round trips.
    const [quotes, fxSeries, dailyFx] = await Promise.all([
      readMonthQuoteValues(prisma, selected.referenceDate, ["USD", "EUR", "BTC"]),
      readRequestFiatMonthSeries(),
      readRequestFiatHistory().then(rows => rows.filter(row => row.quoteDate < currentReferenceMonth())),
    ]);
    let usdRate = quotes.get("USD")?.valueBrl.toNumber() ?? null;
    const btcRate = quotes.get("BTC")?.valueBrl.toNumber() ?? null;

    let eurRate = quotes.get("EUR")?.valueBrl.toNumber() ?? null;
    const fxByMonth = new Map<string, Map<string, number>>();
    // Existing backfills may have daily closes without a materialized monthly quote.
    for (const quote of dailyFx) {
      const key = quote.quoteDate.toISOString().slice(0, 7);
      const rates = fxByMonth.get(key) ?? new Map<string, number>();
      rates.set(quote.symbol, quote.valueBrl.toNumber());
      fxByMonth.set(key, rates);
    }
    for (const quote of fxSeries) {
      if (quote.carriedFrom !== null) continue;
      const key = toMonthParam(quote.referenceDate);
      const rates = fxByMonth.get(key) ?? new Map<string, number>();
      rates.set(quote.symbol, quote.valueBrl.toNumber());
      fxByMonth.set(key, rates);
    }
    const selectedFx = fxByMonth.get(selectedHistory.month);
    usdRate ??= selectedFx?.get("USD") ?? null;
    eurRate ??= selectedFx?.get("EUR") ?? null;
    if (cash && cashFx) for (const point of history) {
      const monthEnd = new Date(Date.UTC(point.date.getUTCFullYear(), point.date.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
      const on = monthEnd < new Date().toISOString().slice(0, 10) ? monthEnd : new Date().toISOString().slice(0, 10);
      const rates = fxByMonth.get(point.month) ?? new Map<string, number>();
      if (!rates.has("USD")) { const rate = cashFx("USD", "BRL", on); if (rate !== null) rates.set("USD", rate); }
      if (!rates.has("EUR")) { const rate = cashFx("EUR", "BRL", on); if (rate !== null) rates.set("EUR", rate); }
      fxByMonth.set(point.month, rates);
      if (point === selectedHistory) { usdRate ??= rates.get("USD") ?? null; eurRate ??= rates.get("EUR") ?? null; }
      const pointFx = cashValuationFx({ USD: point === selectedHistory ? usdRate : rates.get("USD") ?? null, EUR: point === selectedHistory ? eurRate : rates.get("EUR") ?? null }, cashFx, on);
      const value = cashValue(cash.legs, on, "BRL", pointFx);
      if (value === null) throw new Error("Cash valuation is unavailable.");
      point.cashBrl = value;
      point.totalBrl += value;
      point.byClass.Cash = (point.byClass.Cash ?? 0) + value;
      for (const [code, balance] of replayCash(cash.legs, on).balances) {
        const fx = pointFx(code, "BRL", on);
        if (fx !== null) point.byCurrency[code] = (point.byCurrency[code] ?? 0) + balance.mul(fx).toNumber();
      }
    }
    changeBrl = previousHistory ? selectedHistory.totalBrl - previousHistory.totalBrl : null;
    change12mBrl = yearAgoHistory ? selectedHistory.totalBrl - yearAgoHistory.totalBrl : null;
    changeSinceStartBrl = selected.referenceDate > firstHistory.date ? selectedHistory.totalBrl - firstHistory.totalBrl : null;
    const amountsFor = (point: OverviewHistoryPoint | null) => {
      if (!point) return null;
      const rates = fxByMonth.get(point.month);
      return reportingAmounts(point.totalBrl, rates?.get("USD") ?? null, rates?.get("EUR") ?? null);
    };
    const reportingTotal = reportingAmounts(selectedHistory.totalBrl, usdRate, eurRate);
    const reporting = {
      total: reportingTotal,
      monthly: reportingChange(reportingTotal, amountsFor(previousHistory)),
      annual: reportingChange(reportingTotal, amountsFor(yearAgoHistory)),
      allTime: reportingChange(reportingTotal, selected.referenceDate > firstHistory.date ? amountsFor(firstHistory) : null),
    };

    for (const point of history) {
      const monthEnd = new Date(Date.UTC(point.date.getUTCFullYear(),point.date.getUTCMonth()+1,0)).toISOString().slice(0,10);
      const today = new Date().toISOString().slice(0,10);
      // A carried reference FX observation does not move today's valuation back a day.
      point.day = monthEnd < today ? monthEnd : today;
      const rate = point.month === selectedHistory.month ? usdRate : fxByMonth.get(point.month)?.get("USD");
      point.totalUsd = rate && rate > 0 ? point.totalBrl / rate : null;
      const euroRate = point.month === selectedHistory.month ? eurRate : fxByMonth.get(point.month)?.get("EUR");
      point.totalEur = euroRate && euroRate > 0 ? point.totalBrl / euroRate : null;
      point.byClassUsd = rate && rate > 0 ? Object.fromEntries(Object.entries(point.byClass).map(([key,value])=>[key,value/rate])) : {};
      point.byCurrencyUsd = rate && rate > 0 ? Object.fromEntries(Object.entries(point.byCurrency).map(([key,value])=>[key,value/rate])) : {};
      const referenceRate = currency === "BRL" ? 1 : currency === "EUR" ? euroRate : rate;
      point.totalReference = referenceRate && referenceRate > 0 ? point.totalBrl/referenceRate : null;
      point.byClassReference = referenceRate && referenceRate > 0 ? Object.fromEntries(Object.entries(point.byClass).map(([key,value])=>[key,value/referenceRate])) : {};
      point.byCurrencyReference = referenceRate && referenceRate > 0 ? Object.fromEntries(Object.entries(point.byCurrency).map(([key,value])=>[key,value/referenceRate])) : {};
    }
    // Use precisely the same product resolver as the Positions table.
    const positionsView = await getMonthPositions(selected.referenceDate);
    const typeTotals = new Map<string, number>();
    for (const position of positionsView?.positions ?? []) {
      if (position.liquidated || position.totalBrl <= 0) continue;
      const label = position.productType || "Unclassified";
      typeTotals.set(label, (typeTotals.get(label) ?? 0) + position.totalBrl);
    }
    if (selectedHistory.cashBrl) typeTotals.set("Cash", (typeTotals.get("Cash") ?? 0) + selectedHistory.cashBrl);
    const referenceRate = currency === "BRL" ? 1 : currency === "EUR" ? eurRate : usdRate;
    const byType = [...typeTotals].map(([label,valueBrl])=>({label,valueBrl,
      valueUsd: referenceRate && referenceRate > 0 ? valueBrl/referenceRate : null,
      share: selectedHistory.totalBrl > 0 ? valueBrl/selectedHistory.totalBrl*100 : 0,
    })).sort((a,b)=>b.valueBrl-a.valueBrl);

    const dollarGains = await getPortfolioGains(selected.referenceDate, referenceRate, currency);
    const {byAsset:assetGains,realizedHistory,unrealizedUsd,unrealizedPercent,realizedUsd,realizedPercent,totalUsd,issue}=dollarGains;
    const referenceGains = {unrealizedUsd,unrealizedPercent,realizedUsd,realizedPercent,totalUsd,issue};
    const cashOn = selectedHistory.day!;
    const accountingCashFx = cashFx ? cashValuationFx({ USD: usdRate, EUR: eurRate }, cashFx, cashOn) : null;
    const cashGain = cash && accountingCashFx ? cashGains(cash.legs, cashOn, currency, accountingCashFx) : null;
    if (cash) {
      referenceGains.unrealizedUsd = cashGain && unrealizedUsd !== null ? unrealizedUsd + cashGain.unrealized : null;
      referenceGains.realizedUsd = cashGain && realizedUsd !== null ? realizedUsd + cashGain.realized : null;
      referenceGains.totalUsd = cashGain && totalUsd !== null ? totalUsd + cashGain.total : null;
      // Percentages require the combined portfolio's actual funding denominator.
      const openCost = [...dollarGains.remainingCosts.values()].reduce((sum, value) => sum + value, 0) + (cashGain?.remainingCost ?? 0);
      let deposits: number | null = 0;
      for (const leg of [...cash.legs,...pensionFundingLegs(cash.sources)].filter(row => row.external && Number(row.amount) > 0 && row.day <= cashOn)) {
        const fx = cashFx?.(leg.currency, currency, leg.day, leg);
        if (fx == null) { deposits = null; break; }
        deposits += Number(leg.amount) * fx;
      }
      referenceGains.unrealizedPercent = openCost > 0 && referenceGains.unrealizedUsd !== null ? referenceGains.unrealizedUsd / openCost * 100 : null;
      referenceGains.realizedPercent = deposits !== null && deposits > 0 && referenceGains.realizedUsd !== null ? referenceGains.realizedUsd / deposits * 100 : null;
    }
    const gainByAsset = new Map(assetGains.map(row=>[row.assetId,row.unrealizedUsd]));
    const bondLabels=bondChartLabels(positionsView?.positions??[]);
    const uniqueHoldings = new Map<string,DistributionHolding>();
    for (const position of positionsView?.positions ?? []) {
      if(position.liquidated || position.totalBrl<=0 || !referenceRate)continue;
      const dominant=[...position.allocations].sort((a,b)=>b.weight-a.weight)[0];
      const gainUsd=gainByAsset.get(position.assetId);
      const previous=uniqueHoldings.get(position.assetId);
      uniqueHoldings.set(position.assetId,{...holdingCountryMetadata(position),income:incomeMetadata(position),assetId:position.assetId,identity:{symbol:position.ticker??position.quoteSymbol??"",name:position.assetName,assetType:position.assetType,quoteSymbol:position.quoteSymbol,productType:position.productType},label:bondLabels.get(position.assetId)||maturityChartLabel(position.assetName,position.ticker,position.maturityDate),maturityDate:position.maturityDate,assetClass:englishLabel(dominant?.assetClass??"Unclassified"),productType:position.productType||"Unclassified",sectorSymbol:["ETF","Stock","REIT","FII","REIT/FII"].includes(position.productType??"")&&!(["CSH2.PA","CSH2"].includes((position.quoteSymbol??position.ticker??"").toUpperCase()))?(position.quoteSymbol??position.ticker??undefined):undefined,sectorExposure:sectorExposure(position,selectedHistory.day??selected.referenceDate.toISOString().slice(0,10)),currency:position.valueCurrency,valueUsd:(previous?.valueUsd??0)+position.totalBrl/referenceRate,unrealizedGainUsd:gainUsd??null});
    }
    if (cash && cashFx && referenceRate) for (const [code, balance] of replayCash(cash.legs, cashOn).balances) {
      if (balance.isZero()) continue;
      const fx = accountingCashFx?.(code, currency, cashOn) ?? null;
      if (fx === null) continue;
      const currencyGain=accountingCashFx?cashGains(cash.legs.filter(leg=>leg.currency===code),cashOn,currency,accountingCashFx):null;
      uniqueHoldings.set(`cash:${code}`, { assetId: `cash:${code}`, label: ({USD:"US Dollar",EUR:"Euro",BRL:"Brazilian Real"})[code], sectorExposure:{weights:[{sector:"Cash & Savings",weight:100}],sources:[]}, assetClass: "Cash", productType: "Cash", currency: code, valueUsd: balance.mul(fx).toNumber(), unrealizedGainUsd: currencyGain?.unrealized??null, countryExposure: { weights: [{ country: "Not Classified", weight: 100 }], sources: [] } });
    }
    const distribution=buildPortfolioDistribution([...uniqueHoldings.values()],selectedHistory.day??selected.referenceDate.toISOString().slice(0,10));
    const gains = referenceGains;

    return {
      referenceDate: selected.referenceDate,
      monthStatus: selected.status,
      totalBrl: selectedHistory.totalBrl,
      totalUsd: usdRate && usdRate !== 0 ? selectedHistory.totalBrl / usdRate : null,
      usdRate,
      btcRate,
      eurRate,
      reporting,
      gains,
      accountingCurrency: currency,
      realizedHistory: cash && cashFx && !issue ? realizedHistoryWithCash(realizedHistory, cash.legs, cashOn, currency, cashFx) : realizedHistory,
      dividendsReceived: dividendIncomeTotal((cash?.movements ?? []).map(row => ({ kind: row.kind, day: row.occurredOn.toISOString().slice(0, 10), currency: row.currency as "USD" | "EUR" | "BRL", amount: row.amount.toFixed(), fxBrl: row.fxBrl.toFixed(), usdRateBrl: row.usdRateBrl?.toFixed() ?? null, eurRateBrl: row.eurRateBrl?.toFixed() ?? null })), cashOn, currency),
      holdingResults: assetGains.map(row=>({...row,maturityDate:positionsView?.positions.find(p=>p.assetId===row.assetId)?.maturityDate??null})),
      changeBrl,
      changePercent:
        changeBrl === null || !previousHistory || previousHistory.totalBrl === 0
          ? null
          : (changeBrl / previousHistory.totalBrl) * 100,
      previousMonth: selectedIndex > 0 ? previousMonth : null,
      previousMissing: selectedIndex > 0 && !previousHistory,
      change12mBrl,
      change12mPercent:
        change12mBrl === null || !yearAgoHistory || yearAgoHistory.totalBrl === 0
          ? null
          : (change12mBrl / yearAgoHistory.totalBrl) * 100,
      yearAgoMonth,
      yearAgoMissing: !yearAgoHistory && yearAgoMonth.getTime() >= history[0].date.getTime(),
      periodStart: firstHistory.date,
      beforePeriodStart,
      changeSinceStartBrl,
      changeSinceStartPercent:
        changeSinceStartBrl === null || firstHistory.totalBrl === 0
          ? null
          : (changeSinceStartBrl / firstHistory.totalBrl) * 100,
      positionCount: selected.positions.length,
      institutionCount: new Set(
        selected.positions.map((position) => position.account.institutionId),
      ).size,
      history,
      byType,
      distribution,
      classLabels: collectLabels(history, "byClass"),
      currencyLabels: collectLabels(history, "byCurrency"),
    };
  } catch {
    return null;
  }
});

function collectLabels(history: OverviewHistoryPoint[], key: "byClass" | "byCurrency") {
  const totals = new Map<string, number>();

  for (const point of history) {
    for (const [label, value] of Object.entries(point[key])) {
      totals.set(label, (totals.get(label) ?? 0) + value);
    }
  }

  return [...totals.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([label]) => label);
}
