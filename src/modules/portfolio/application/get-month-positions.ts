import {readIrishPension,isUnfundedPension} from '../domain/irish-pension';
import { cache } from "react";
import { getCashState } from "./cash";
import { getCashFx } from "./cash-valuation";
import { cashValue, cashValuationFx } from "../domain/cash-reporting";
import { historicalClosingValues } from "./historical-closing-values";
import { readSavings } from "../domain/legacy-savings";
import { productType, listingMarket, reviewedDebtProduct } from "../presentation/asset-classification";
import { readFixedIncomeContract } from "../domain/brazilian-fixed-income";
import { hasSecurityQuantity, nativePositionValue, nativeUnitPrice, valuationCurrency } from "../presentation/position-display";
import { bondCostState, readInternationalBond } from "../domain/international-bond";
import { Prisma, type PortfolioMonthStatus } from "@/generated/prisma/client";
import { getUserDb } from "@/lib/user-db";
import { assetTypeOf, type AssetType } from "@/modules/portfolio/domain/classification";
import { readMonthQuoteValues } from "@/modules/quotes/application/month-quote-values";
import { calendarDay, currentReferenceMonth, lastDayOf, toDateKey } from "@/modules/quotes/domain/calendar";

export type MonthPositionAllocation = {
  assetClass: string;
  subclass: string;
  duration: string;
  weight: number;

  ratePercent?: number | null;
};

export type MonthPosition = {
  id: string;
  accountId: string;
  assetId: string;
  assetName: string;
  ticker: string | null;
  quoteSymbol: string | null;
  strategy: string | null;
  baseCurrency: string;

  maturityDate: string | null;


  cashAccount: boolean;

  assetType: AssetType;

  assetTypeInferred: boolean;
  productType?: string;
  market?: string;

  fixedIncomeEstimate?: boolean;
  bondAtCost?: boolean;
  bondFamily?: string;
  bondIssuer?: string;
  bondSecurityType?: "Bill" | "Note" | "Bond" | "TIPS" | "FRN";
  issuerCountry?: string|null;
  savingsFund?: boolean;
  bondValuationDate?: string | null;
  autoIncome?: boolean;
  fixedIncomeBasis?: "BUSINESS_252" | "CALENDAR_365";
  appliedOn?: string | null;
  calculationStartDate?: string | null;
  calculatedIncomeBrl?: number;
  incomeCalculatedThrough?: string | null;
  incomeCalculationError?: string | null;
  quantity: number;
  quantityText: string;
  securityQuantity: string | null;
  valueCurrency: "BRL" | "USD" | "EUR";
  nativeValue: number | null;
  unitPriceNative?: number | null;


  liquidated: boolean;
  historicalSold?: boolean;
  unitPriceBrl: number | null;
  totalBrl: number;
  totalUsd: number | null;
  share: number;
  allocations: MonthPositionAllocation[];
};

export type MonthQuote = {
  symbol: string;
  valueBrl: number | null;
  valueText: string;
  positionCount: number;
};

export type MonthPositions = {
  id: string;
  referenceDate: Date;
  status: PortfolioMonthStatus;
  isLatest: boolean;

  isLocked: boolean;

  isCurrent: boolean;


  referenceDay: string;
  totalBrl: number;
  usdRate: number | null;
  eurRate?: number | null;
  quotes: MonthQuote[];
  positions: MonthPosition[];
};

/** Deduplicate monthly reads within one authenticated render, keyed by date value. */
const requestMonthPositions = cache((referenceKey: string | undefined) =>
  loadMonthPositions(referenceKey ? new Date(referenceKey) : undefined));
export function getMonthPositions(referenceDate?: Date): Promise<MonthPositions | null> {
  return requestMonthPositions(referenceDate?.toISOString());
}

async function loadMonthPositions(
  referenceDate?: Date,
): Promise<MonthPositions | null> {
  const prisma = await getUserDb();

  if (!prisma) {
    return null;
  }

  try {
    const [month, latest] = await Promise.all([
      prisma.portfolioMonth.findFirst({
        where: referenceDate ? { referenceDate } : undefined,
        orderBy: { referenceDate: "desc" },
        select: {
          id: true,
          referenceDate: true,
          status: true,
          positions: {
            select: {
              id: true,
              accountId: true,
              assetId: true,
              quantity: true,
              calculationStartDate: true,
              calculatedIncomeBrl: true,
              incomeCalculatedThrough: true,
              incomeCalculationError: true,
              unitPriceBrl: true,
              totalBrl: true,
              strategy: true,
              asset: {
                select: {
                  name: true,
                  ticker: true,
                  quoteSymbol: true,
                  baseCurrency: true,
                  maturityDate: true,
                  cashAccount: true,
                  fixedIncomeContract: true,
                  autoIncome: true,
                  appliedOn: true,
                  assetType: true,
                },
              },
              allocations: {
                select: { assetClass: true, subclass: true, duration: true, weight: true, ratePercent: true },
              },
            },
          },
        },
      }),
      prisma.portfolioMonth.findFirst({
        orderBy: { referenceDate: "desc" },
        select: { id: true },
      }),
    ]);

    if (!month) {
      return null;
    }


    const storedQuotes = await readMonthQuoteValues(prisma, month.referenceDate);
    const listingQuotes = await prisma.marketQuote.findMany({
      where: { symbol: { in: month.positions.flatMap((p) => p.asset.quoteSymbol ? [p.asset.quoteSymbol] : []) }, referenceDate: { lte: month.referenceDate }, instrumentType: { in: ["REIT", "EU_REIT", "ETF", "EU_ETF", "EU_ETC", "EU_ETN", "EU_STOCK", "EU_FUND", "ACAO", "EQUITY", "MUTUALFUND"] } },
      orderBy: { referenceDate: "desc" }, distinct: ["symbol"], select: { symbol: true, instrumentType: true },
    });
    const instruments = new Map(listingQuotes.map((q) => [q.symbol, q.instrumentType]));
    const quoteBySymbol = new Map([...storedQuotes].map(([symbol, quote]) => [symbol, quote.valueBrl]));
    const usdRate = quoteBySymbol.get("USD")?.toNumber() ?? null;
    const closingValues = await historicalClosingValues(month.referenceDate, month.positions.flatMap(p=>p.asset.quoteSymbol?[p.asset.quoteSymbol]:[]));
    for (const position of month.positions) {
      const close = position.asset.quoteSymbol ? closingValues.get(position.asset.quoteSymbol) : undefined;
      if (close !== undefined) { position.unitPriceBrl = new Prisma.Decimal(close); position.totalBrl = position.quantity.mul(close); }
    }
    let totalBrl = month.positions
      .reduce((total, position) => total.plus(position.totalBrl), new Prisma.Decimal(0))
      .toNumber();
    const cash = await getCashState();
    if (cash) {
      const on = new Date(Math.min(Date.now(), lastDayOf(month.referenceDate).getTime())).toISOString().slice(0, 10);
      const value = cashValue(cash.legs, on, "BRL", cashValuationFx({ USD: quoteBySymbol.get("USD")?.toNumber() ?? null, EUR: quoteBySymbol.get("EUR")?.toNumber() ?? null }, await getCashFx(), on));
      if (value === null) throw new Error("The cash exchange rate is unavailable.");
      totalBrl += value;
    }

    const usage = new Map<string, number>();
    for (const position of month.positions) {
      const symbol = position.asset.quoteSymbol;
      if (symbol) {
        usage.set(symbol, (usage.get(symbol) ?? 0) + 1);
      }
    }
    const symbols = [...new Set([...quoteBySymbol.keys(), ...usage.keys()])].sort((left, right) =>
      left === "USD" ? -1 : right === "USD" ? 1 : left.localeCompare(right),
    );

    const today = calendarDay(new Date());
    const lastDay = lastDayOf(month.referenceDate);

    return {
      id: month.id,
      referenceDate: month.referenceDate,
      status: month.status,
      isLatest: latest?.id === month.id,
      isLocked: false,
      isCurrent: month.referenceDate.getTime() === currentReferenceMonth().getTime(),
      referenceDay: toDateKey(today.getTime() < lastDay.getTime() ? today : lastDay),
      totalBrl,
      usdRate,
      eurRate: quoteBySymbol.get("EUR")?.toNumber() ?? null,
      quotes: symbols.map((symbol) => {
        const stored = quoteBySymbol.get(symbol);

        return {
          symbol,
          valueBrl: stored?.toNumber() ?? null,
          valueText: stored?.toString() ?? "",
          positionCount: usage.get(symbol) ?? 0,
        };
      }),
      positions: month.positions
        .map((position) => {
          const positionTotal = position.totalBrl.toNumber();
          const assetType = assetTypeOf(position.asset);
          const bond = readInternationalBond(position.asset.fixedIncomeContract);
          const pension=readIrishPension(position.asset.fixedIncomeContract);
          const fixedIncome = readFixedIncomeContract(position.asset.fixedIncomeContract);
          const displayProduct = productType(assetType, /fundo de investimento imobili[aá]rio/i.test(position.asset.name) ? "FII" : instruments.get(position.asset.quoteSymbol ?? "") ?? storedQuotes.get(position.asset.quoteSymbol ?? "")?.instrumentType, fixedIncome?.product ?? reviewedDebtProduct(position.asset.fixedIncomeContract) ?? position.asset.name.match(/^(CDB|LCI|LCA)\b/i)?.[1]?.toUpperCase(), bond?.family, position.allocations.find((a) => a.assetClass === "Cripto" || a.subclass === "Stablecoin")?.subclass ?? (position.asset.quoteSymbol === "BTC" ? "BTC" : null));
          const asOf = toDateKey(today.getTime() < lastDay.getTime() ? today : lastDay);
          const securityQuantity = bond
            ? bond.faceValuePerBond ? position.quantity.div(bond.faceValuePerBond).toFixed() : null
            : fixedIncome?.purchaseQuantity && position.quantity.gt(0) ? fixedIncome.purchaseQuantity
            : hasSecurityQuantity(assetType, position.asset.quoteSymbol) ? position.quantity.toString() : null;

          return {
            id: position.id,
            accountId: position.accountId,
            assetId: position.assetId,
            assetName: position.asset.name,
            ticker: position.asset.ticker,
            quoteSymbol: position.asset.quoteSymbol,
            strategy: position.strategy,
            baseCurrency: position.asset.baseCurrency,
            maturityDate: position.asset.maturityDate ? toDateKey(position.asset.maturityDate) : null,
            cashAccount: position.asset.cashAccount,
            assetType,
            productType: displayProduct,
            market: listingMarket(displayProduct === "Cryptocurrency" ? "crypto" : assetType, position.asset.baseCurrency, bond?.issuerCountry ?? readSavings(position.asset.fixedIncomeContract)?.country),
            assetTypeInferred: position.asset.assetType === null,
            bondFamily: bond?.family,
            bondIssuer: bond?.issuer,
            bondSecurityType: bond?.treasuryMarket?.securityType,
            issuerCountry: bond?.issuerCountry ?? readSavings(position.asset.fixedIncomeContract)?.country ?? null,
            savingsFund: readSavings(position.asset.fixedIncomeContract)?.product === "FLEXIBLE",
            bondAtCost: bond?.valuationMode === "Cost",
            bondValuationDate: bond?.treasuryMarket?.observations.filter(q=>q.date<=asOf).at(-1)?.date ?? bond?.quotes.filter((q) => q.date <= asOf).sort((a, b) => b.date.localeCompare(a.date))[0]?.date ?? null,
            fixedIncomeEstimate: Boolean(position.asset.autoIncome && position.allocations.some((allocation) => allocation.subclass === "IPCA")),
            autoIncome: position.asset.autoIncome,
            fixedIncomeBasis: fixedIncome?.basis,
            appliedOn: position.asset.appliedOn ? toDateKey(position.asset.appliedOn) : null,
            calculationStartDate: position.calculationStartDate ? toDateKey(position.calculationStartDate) : null,
            calculatedIncomeBrl: position.calculatedIncomeBrl.toNumber(),
            incomeCalculatedThrough: position.incomeCalculatedThrough ? toDateKey(position.incomeCalculatedThrough) : null,
            incomeCalculationError: position.incomeCalculationError,
            quantity: position.quantity.toNumber(),
            quantityText: position.quantity.toString(),
            securityQuantity,
            valueCurrency: valuationCurrency(assetType, position.asset.baseCurrency),
            nativeValue: nativePositionValue({ assetType, baseCurrency: position.asset.baseCurrency,
              totalBrl: positionTotal, quantity: position.quantity.toNumber(), usdRate, eurRate: quoteBySymbol.get("EUR")?.toNumber() ?? null,
              ...(bond?.valuationMode === "Cost" ? { bondCost: bondCostState(bond, asOf).cost.toNumber() } : {}),
            }),
            liquidated: !position.quantity.greaterThan(0)&&!(pension&&isUnfundedPension(pension)),
            unitPriceNative: assetType === "pension" ? null : (()=>{const price=nativeUnitPrice(position.unitPriceBrl?.toNumber() ?? null, valuationCurrency(assetType, position.asset.baseCurrency), usdRate, quoteBySymbol.get("EUR")?.toNumber() ?? null);return price!==null&&bond?.treasuryMarket&&bond.faceValuePerBond?price*Number(bond.faceValuePerBond):price;})(),
            unitPriceBrl: position.unitPriceBrl ? position.unitPriceBrl.toNumber() : null,
            totalBrl: positionTotal,
            totalUsd: usdRate === null || usdRate === 0 ? null : positionTotal / usdRate,
            share: totalBrl === 0 ? 0 : (positionTotal / totalBrl) * 100,
            allocations: position.allocations.map((allocation) => ({
              assetClass: allocation.assetClass,
              subclass: allocation.subclass,
              duration: allocation.duration,
              weight: allocation.weight.mul(100).toNumber(),
              ratePercent: allocation.ratePercent?.toNumber() ?? null,
            })),
          };
        })
        .sort((left, right) => right.totalBrl - left.totalBrl),
    };
  } catch {
    return null;
  }
}
