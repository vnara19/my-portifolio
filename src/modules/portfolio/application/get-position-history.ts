import {positionTitle} from "../presentation/position-display";
import {transactionFileAssets} from './transaction-file-symbols';
import {pensionSourceRecords,type PensionSourceRecord} from './pension-source-records';
import {readIrishPension} from '../domain/irish-pension';
import { getPublicListingHistory } from "@/modules/quotes/application/public-listing-history";
import { cashEnabled, cashReceiptDivisor, getCashState } from "./cash";
import { recordedCashReceiptBrl } from "../domain/cash-receipt-cost";
import { treasuryEntitlements, treasuryMarketValue } from "../domain/us-treasury-market";
import { brazilianNetValue } from "../domain/brazilian-net-value";
import { MATURITY_EXIT_NOTE } from "./maturity-exits";
import { nativeHistory, datedFx, type MoneyCurrency } from "../domain/position-money";
import { readInternationalBond, type InternationalBond } from "../domain/international-bond";

/** Assemble user-scoped position, cost and transaction history with cached public daily listing history where supported. */
import { readFixedIncomeContract, type BrazilianFixedIncome } from "@/modules/portfolio/domain/brazilian-fixed-income";
import { Prisma, type PortfolioMonthStatus } from "@/generated/prisma/client";
import { getUserDb } from "@/lib/user-db";
import { readMonthQuoteValues, readQuoteSeries } from "@/modules/quotes/application/month-quote-values";
import type { PortfolioMonthSummary } from "@/modules/portfolio/application/get-portfolio-months";
import {
  buildHistorySlots,
  monthKey,
  summarizeHistory,
  type HistorySlot,
  type PositionObservation,
  type PositionSummary,
} from "@/modules/portfolio/domain/position-history";
import { calendarDay, lastDayOf, toDateKey } from "@/modules/quotes/domain/calendar";
import { portfolioQuoteHistory, nativeDailyPriceHistory, buildPriceHistory, type PriceHistory } from "@/modules/quotes/domain/price-history";
import { emptyRecordedMonth, recordedByMonth } from "@/modules/portfolio/domain/position-transactions";
import { autoIncomeParts, indexerOfSubclass, type AutoIncomeIndexer } from "@/modules/portfolio/domain/fixed-income-policy";
import { businessDaysBetween } from "@/modules/portfolio/domain/business-days";


export type PositionScopeView = {
  slots: HistorySlot[];
  summary: PositionSummary;
  transactions: PositionTransactionView[];
};

export type OtherAccountHolding = {
  accountId: string;
  label: string;
  firstMonth: string;
  lastMonth: string;
  months: number;
};

export type PositionHistoryView = {
  accountId: string;
  assetId: string;
  displayCurrency?: MoneyCurrency;
  native?: { account: PositionScopeView; all: PositionScopeView; prices: PriceHistory | null; estimated: boolean; error?: string };
  assetName: string;
  ticker: string | null;
  quoteSymbol: string | null;
  baseCurrency: string;

  maturityDate: string | null;

  selectedMonth: string;
  monthStatus: PortfolioMonthStatus;

  referenceDay: string;
  treasurySelicStockBrl?: number | null;
  treasuryQuote?: { day: string; price: number } | null;

  usdRate: number | null;

  classTotals: Record<string, number>;
  otherAccounts: OtherAccountHolding[];
  account: PositionScopeView;

  all: PositionScopeView | null;
  prices: PriceHistory | null;


  history: { state: "ready" | "pending" | "failed"; error: string | null } | null;

  transactions: PositionTransactionView[];

  bond?: InternationalBond | null;
  cdi: CdiView | null;

  rate: { parts: RatePart[]; automatic: boolean } | null;
};


export type RatePart = { indexer: AutoIncomeIndexer; percent: number; weight: number };

export type CdiView = {
  contract?: BrazilianFixedIncome | null;
  inflationThrough?: string | null;
  parts: RatePart[];

  start: string;
  lifetime: { investedBrl: number; interestBrl: number; netBrl: number | null } | null;
  baseBrl: number;

  incomeBrl: number;
  balanceBrl: number;

  through: string | null;
  error: string | null;

  projection: { until: string; businessDays: number; balanceBrl: number; dailyPercent: number; toMaturity: boolean } | null;
};

export type PositionTransactionView = {
  pensionRecord?: PensionSourceRecord;
  listingExchange?: string | null;
  receiptFx?: Partial<Record<MoneyCurrency, number>>;
  id: string;
  accountId: string;
  accountLabel: string;
  positionId?: string;
  assetId?: string;
  assetName?: string;
  ticker?: string | null;
  quoteSymbol?: string | null;
  assetType?: string | null;
  baseCurrency?: string;
  moneyUnavailable?: boolean;
  fixedIncomePurchase?: { quantity: string | null; contract: NonNullable<ReturnType<typeof readFixedIncomeContract>>; maturityDate: string };
  maturityDate?: string|null;
  bondPurchase?: InternationalBond | null;
  kind: "OPENING" | "CONTRIBUTION" | "WITHDRAWAL" | "INCOME";

  transferId: string | null;
  /** YYYY-MM-DD */
  occurredOn: string;
  quantity: number;
  unitPriceBrl: number | null;
  amountBrl: number;
  note: string | null;

  monthId: string;
  /** YYYY-MM */
  month: string;


  automatic?: boolean;
  locked?: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getPositionHistory({
  accountId,
  assetId,
  months,
  selected,
}: {
  accountId: string;
  assetId: string;
  months: PortfolioMonthSummary[];
  selected: PortfolioMonthSummary | null;
}): Promise<PositionHistoryView | null> {
  const prisma = await getUserDb();

  if (!prisma || !selected || !UUID.test(accountId) || !UUID.test(assetId)) {
    return null;
  }

  try {
    const [asset, account, positions, classRows] = await Promise.all([
      prisma.asset.findUnique({
        where: { id: assetId },
        select: {
          name: true,
          fixedIncomeContract: true,
          ticker: true,
          quoteSymbol: true,
          baseCurrency: true,
          assetType: true,
          maturityDate: true,
          autoIncome: true,
        },
      }),
      prisma.account.findUnique({
        where: { id: accountId },
        select: { id: true },
      }),
      prisma.position.findMany({
        where: { assetId },
        select: {
          id: true,
          accountId: true,
          portfolioMonthId: true,
          openingQuantity: true,
          calculationStartDate: true,
          calculatedIncomeBrl: true,
          incomeCalculatedThrough: true,
          quantity: true,
          unitPriceBrl: true,
          totalBrl: true,
          strategy: true,
          portfolioMonth: { select: { referenceDate: true } },
          allocations: { select: { assetClass: true, subclass: true, duration: true, weight: true, ratePercent: true } },
        },
      }),
      prisma.positionAllocation.findMany({
        where: { position: { portfolioMonthId: selected.id } },
        select: { assetClass: true, weight: true, position: { select: { totalBrl: true } } },
      }),
    ]);

    if (!asset || !account || !positions.some((position) => position.accountId === accountId)) {
      return null;
    }


    const accountIds = [...new Set(positions.map((position) => position.accountId))].sort();
    const positionLabel = (id: string) => `Position ${accountIds.indexOf(id) + 1}`;
    const transactions = [...(await readTransactions(assetId)), ...automaticIncome(positions)].map((entry) => ({ ...entry, accountLabel: positionLabel(entry.accountId) })).sort(
      (left, right) => right.occurredOn.localeCompare(left.occurredOn) || Number(Boolean(right.automatic)) - Number(Boolean(left.automatic)),
    );
    const recordedByAccount = new Map(
      [...new Set(positions.map((position) => position.accountId))].map((id) => [
        id,
        recordedByMonth(transactions.filter((entry) => entry.accountId === id).reverse()),
      ]),
    );


    // Preserve estimated cost basis (spec 073).
    const trackedSince = new Map(
      [...recordedByAccount].map(([id, byMonth]) => [id, [...byMonth.keys()].sort()[0] ?? null]),
    );
    const treasuryPrices = asset.quoteSymbol?.startsWith("TD:") ? await prisma.dailyQuote.findMany({where:{symbol:asset.quoteSymbol},orderBy:{quoteDate:"asc"},select:{quoteDate:true,valueBrl:true}}) : [];
    const observations: PositionObservation[] = positions.map((position) => {
      const month = monthKey(position.portfolioMonth.referenceDate);
      const closingDay = new Date(Math.min(Date.now(), Date.UTC(position.portfolioMonth.referenceDate.getUTCFullYear(),position.portfolioMonth.referenceDate.getUTCMonth()+1,0)));
      const observed = treasuryPrices.findLast(point=>point.quoteDate<=closingDay);
      const treasuryPrice = observed && +closingDay-+observed.quoteDate<=7*86400000 ? observed.valueBrl : null;
      const movements = recordedByAccount.get(position.accountId)?.get(month) ?? null;
      const since = trackedSince.get(position.accountId) ?? null;
      const tracked = since !== null && month >= since;
      const recorded = movements ?? (position.calculationStartDate || tracked ? emptyRecordedMonth() : null);
      return {
      month: monthKey(position.portfolioMonth.referenceDate),
      accountId: position.accountId,

      accountLabel: positionLabel(position.accountId),
      quantity: position.quantity.toNumber(),
      openingQuantity: position.openingQuantity.toNumber(),


      recorded,
      unitPriceBrl: (treasuryPrice ?? position.unitPriceBrl)?.toNumber() ?? null,
      totalBrl: treasuryPrice ? position.quantity.mul(treasuryPrice).toNumber() : position.totalBrl.toNumber(),
      strategy: position.strategy,
      allocations: position.allocations.map((allocation) => ({
        assetClass: allocation.assetClass,
        subclass: allocation.subclass,
        duration: allocation.duration,
        weight: allocation.weight.mul(100).toNumber(),
      })),
    }; });

    const quoted = Boolean(asset.quoteSymbol) || Boolean(readInternationalBond(asset.fixedIncomeContract));
    const monthTotals = months.map((month) => ({ month: month.month, totalBrl: month.totalBrl }));
    const selectedMonth = selected.month;
    const scope = (scopeAccountId: string | null): PositionScopeView => {
      const slots = buildHistorySlots({ months: monthTotals, observations, scopeAccountId, quoted });
      return {
        slots,
        summary: summarizeHistory(slots, selectedMonth, quoted),
        transactions: transactions.filter((entry) => scopeAccountId === null || entry.accountId === scopeAccountId),
      };
    };

    const others = new Map<string, OtherAccountHolding>();

    for (const observation of [...observations].sort((left, right) => left.month.localeCompare(right.month))) {
      if (observation.accountId === accountId) {
        continue;
      }

      const current = others.get(observation.accountId);

      if (current) {
        current.lastMonth = observation.month;
        current.months += 1;
      } else {
        others.set(observation.accountId, {
          accountId: observation.accountId,
          label: observation.accountLabel,
          firstMonth: observation.month,
          lastMonth: observation.month,
          months: 1,
        });
      }
    }

    const classTotals: Record<string, number> = {};

    for (const row of classRows) {
      classTotals[row.assetClass] =
        (classTotals[row.assetClass] ?? 0) + row.position.totalBrl.mul(row.weight).toNumber();
    }

    const today = calendarDay(new Date());
    const lastDay = lastDayOf(selected.referenceDate);
    const referenceDay = toDateKey(today < lastDay ? today : lastDay);
    const treasuryQuote = treasuryPrices.findLast(point => toDateKey(point.quoteDate) <= referenceDay);
    const usdQuote = (await readMonthQuoteValues(prisma, selected.referenceDate, ["USD"])).get("USD");

    const displayCurrency: MoneyCurrency = asset.assetType === "crypto" ? "USD" : asset.baseCurrency === "EUR" ? "EUR" : asset.baseCurrency === "USD" ? "USD" : "BRL";
    let prices = asset.quoteSymbol && asset.assetType !== "pension" ? await getPriceHistory(asset.quoteSymbol, toDateKey(today)) : null;
    const usBond=readInternationalBond(asset.fixedIncomeContract);
    if(usBond?.treasuryMarket){
      const fx=await prisma.dailyQuote.findMany({where:{symbol:'USD',quoteDate:{lte:new Date(referenceDay)}},orderBy:{quoteDate:'asc'},select:{quoteDate:true,valueBrl:true}});
      const marketPoints:NonNullable<PriceHistory>['points']=[];
      for(const point of usBond.treasuryMarket.observations.filter(p=>p.date<=referenceDay)){
        const rate=fx.findLast(p=>toDateKey(p.quoteDate)<=point.date);if(!rate||Date.parse(point.date)-+rate.quoteDate>7*86400000)continue;
        const native=treasuryMarketValue(usBond,point.date,usBond.faceValuePerBond??'1').total.toNumber();
        marketPoints.push({source:'daily',day:point.date,month:point.date.slice(0,7),t:Date.parse(point.date),open:point.date.slice(0,7)>=toDateKey(today).slice(0,7),valueBrl:native*rate.valueBrl.toNumber(),valueUsd:native});
      }
      prices={points:marketPoints,carriedMonths:[]};
    }
    const listingSymbol=asset.quoteSymbol&&['crypto','us-stock','us-etf','br-stock','br-etf','eu-market','us-market','br-market'].includes(asset.assetType??'')
      ? asset.assetType==='crypto'?`${asset.quoteSymbol.replace(/(?:-?USD|-?EUR|-?BRL)$/,'')}-USD`:asset.quoteSymbol:null;
    const listing=listingSymbol?await getPublicListingHistory(listingSymbol):null;
    const firstTransactionDay=transactions.filter(entry=>!entry.automatic).map(entry=>entry.occurredOn).sort()[0]??`${observations.map(entry=>entry.month).sort()[0]??selectedMonth}-01`;
    if(prices)prices=portfolioQuoteHistory(prices,firstTransactionDay);
    const listingHistory=listing?nativeDailyPriceHistory(listing.points,listing.currency,displayCurrency,toDateKey(today)):null;
    const listingPrices=listingHistory?portfolioQuoteHistory(listingHistory,firstTransactionDay):null;
    if(displayCurrency==='BRL'&&listingPrices?.points.length)prices=listingPrices;
    let native: PositionHistoryView["native"];
    if(displayCurrency !== "BRL") {
      const [fxSeries, daily] = await Promise.all([readQuoteSeries(prisma,[displayCurrency]), prisma.dailyQuote.findMany({where:{symbol:displayCurrency},orderBy:{quoteDate:"asc"},select:{quoteDate:true,valueBrl:true}})]);
      const monthly=new Map(fxSeries.map(p=>[monthKey(p.referenceDate),p.valueBrl.toNumber()]));
      const dailyFx=daily.map(p=>({day:toDateKey(p.quoteDate),rate:p.valueBrl.toNumber()}));
      try {
        const converted=nativeHistory({currency:displayCurrency,observations,months:monthTotals,transactions,monthly,daily:dailyFx,accountId,selectedMonth,quoted});
        const nativePrices=prices?{...prices,points:prices.points.flatMap(point=>{const fx=datedFx(point.day,null,displayCurrency,dailyFx,point.source==='daily'?new Map():monthly);return fx?[{...point,valueBrl:point.valueBrl/fx.rate,valueUsd:null}]:[];})}:null;
        native={...converted,prices:listingPrices?.points.length?listingPrices:nativePrices};
      }catch(error){native={account:{slots:[],summary:summarizeHistory([],selectedMonth,quoted),transactions:[]},all:{slots:[],summary:summarizeHistory([],selectedMonth,quoted),transactions:[]},prices:null,estimated:false,error:error instanceof Error?error.message:"Historical currency conversion is unavailable."};}
    }
    return {
      displayCurrency, native,
      accountId,
      assetId,
      assetName: asset.name,
      ticker: asset.ticker,
      quoteSymbol: asset.assetType === "pension" ? null : asset.quoteSymbol,
      baseCurrency: asset.baseCurrency,
      maturityDate: asset.maturityDate ? toDateKey(asset.maturityDate) : null,
      selectedMonth,
      monthStatus: selected.status,
      referenceDay,
      treasuryQuote: treasuryQuote && Date.parse(referenceDay) - +treasuryQuote.quoteDate <= 7 * 86400000
        ? { day: toDateKey(treasuryQuote.quoteDate), price: treasuryQuote.valueBrl.toNumber() } : null,
      usdRate: usdQuote?.valueBrl.toNumber() ?? null,
      classTotals,
      otherAccounts: [...others.values()],
      account: scope(accountId),
      all: others.size > 0 ? scope(null) : null,
      prices,
      history: asset.quoteSymbol && asset.assetType !== "pension" ? await readHistoryState(asset.quoteSymbol) : null,
      transactions: transactions.filter((entry) => entry.accountId === accountId),
      bond: readInternationalBond(asset.fixedIncomeContract),
      cdi: asset.autoIncome && !asset.quoteSymbol ? await readCdi(accountId, assetId, selected.id, asset.maturityDate, referenceDay, transactions) : null,
      rate: rateOf(positions, accountId, selected.id, asset.autoIncome),
    };
  } catch {
    return null;
  }
}


function rateOf(
  positions: {
    accountId: string;
    portfolioMonthId: string;
    portfolioMonth: { referenceDate: Date };
    allocations: { subclass: string; weight: Prisma.Decimal; ratePercent: Prisma.Decimal | null }[];
  }[],
  accountId: string,
  monthId: string,
  automatic: boolean,
): PositionHistoryView["rate"] {
  const inAccount = positions.filter((position) => position.accountId === accountId);
  const current =
    inAccount.find((position) => position.portfolioMonthId === monthId) ??
    [...inAccount].sort((left, right) => right.portfolioMonth.referenceDate.getTime() - left.portfolioMonth.referenceDate.getTime())[0];
  const parts = current ? rateParts(current.allocations) : [];

  return parts.length > 0 ? { parts, automatic } : null;
}

function rateParts(allocations: { subclass: string; weight: Prisma.Decimal | string; ratePercent: Prisma.Decimal | string | null }[]) {
  const parts: RatePart[] = [];

  for (const allocation of allocations) {
    const indexer = indexerOfSubclass(allocation.subclass);

    if (!indexer || allocation.ratePercent === null) {
      continue;
    }

    const percent = Number(allocation.ratePercent);
    const weight = Number(allocation.weight);
    const same = parts.find((part) => part.indexer === indexer && part.percent === percent);

    if (same) {
      same.weight += weight;
    } else {
      parts.push({ indexer, percent, weight });
    }
  }

  return parts;
}


async function readCdi(accountId: string, assetId: string, monthId: string, maturity: Date | null, referenceDay: string, transactions: PositionTransactionView[]): Promise<CdiView | null> {
  const prisma = (await getUserDb())!;
  const position = await prisma.position.findFirst({
    where: { accountId, assetId, portfolioMonthId: monthId, calculationStartDate: { not: null } },
    select: {
      openingQuantity: true,
      totalBrl: true,
      calculationStartDate: true,
      calculatedIncomeBrl: true,
      incomeCalculatedThrough: true,
      incomeCalculationError: true,
      asset: { select: { autoIncome: true, quoteSymbol: true, fixedIncomeContract: true } },
      allocations: { select: { subclass: true, weight: true, ratePercent: true } },
    },
  });
  const parts = position ? autoIncomeParts(position.asset, position.allocations) : null;

  if (!position?.calculationStartDate || !parts) {
    return null;
  }

  const contract = readFixedIncomeContract(position.asset.fixedIncomeContract);
  const movements = transactions.filter(entry => entry.accountId === accountId && !entry.automatic && entry.occurredOn <= referenceDay);
  const purchase = movements.length === 1 && movements[0].kind === "CONTRIBUTION" && !movements[0].transferId && movements[0].amountBrl > 0
    ? movements[0]
    : null;
  // A single known purchase gives an unambiguous remaining tax basis.
  const principal = purchase ? new Prisma.Decimal(purchase.amountBrl) : null;
  const lifetime = contract && principal && purchase && !position.incomeCalculationError && position.totalBrl.gt(0) ? {
    investedBrl: principal.toNumber(),
    interestBrl: position.totalBrl.minus(principal).toNumber(),
    netBrl: contract.product === "CDB" || Date.parse(referenceDay) - Date.parse(purchase.occurredOn) >= 30 * 86400000
      ? brazilianNetValue(position.totalBrl, principal, new Date(purchase.occurredOn), new Date(referenceDay), contract.product !== "CDB").net.toNumber()
      : null,
  } : null;
  const from = position.incomeCalculatedThrough ? addDay(toDateKey(position.incomeCalculatedThrough)) : toDateKey(calendarDay(new Date()));
  const twelve = new Date(`${from}T00:00:00.000Z`);
  twelve.setUTCFullYear(twelve.getUTCFullYear() + 1);
  const maturityKey = maturity ? toDateKey(maturity) : null;
  const until = maturityKey && maturityKey > from ? maturityKey : maturityKey ? null : toDateKey(twelve);
  const latest = parts.some((part) => part.indexer === "CDI")
    ? await prisma.rateObservation.findFirst({ where: { indexer: "CDI" }, orderBy: { date: "desc" }, select: { dailyPercent: true } })
    : null;
  let projection: CdiView["projection"] = null;

  if (until && !parts.some((part) => part.indexer === "IPCA") && (latest || parts.every((part) => part.indexer === "PRE"))) {


    const total = parts.reduce((sum, part) => sum.plus(part.weight), new Prisma.Decimal(0));
    const daily = parts.reduce((sum, part) => {
      const rate = new Prisma.Decimal(part.ratePercent).div(100);
      const factor =
        part.indexer === "PRE"
          ? new Prisma.Decimal(1).plus(rate).pow(new Prisma.Decimal(1).div(contract?.basis === "CALENDAR_365" ? 365 : 252))
          : new Prisma.Decimal(1).plus(latest!.dailyPercent.div(100).mul(rate));
      return sum.plus(factor.mul(part.weight).div(total));
    }, new Prisma.Decimal(0));
    const businessDays = contract?.basis === "CALENDAR_365" ? Math.round((Date.parse(until) - Date.parse(from)) / 86400000) : businessDaysBetween(from, until);
    projection = {
      until,
      businessDays,
      dailyPercent: daily.minus(1).mul(100).toNumber(),
      toMaturity: Boolean(maturityKey),
      balanceBrl: position.totalBrl.mul(daily.pow(businessDays)).toDecimalPlaces(2).toNumber(),
    };
  }

  return {
    inflationThrough: parts.some((part) => part.indexer === "IPCA") ? (await prisma.rateObservation.findFirst({ where: { indexer: "IPCA", date: { lte: new Date(from) } }, orderBy: { date: "desc" }, select: { date: true } }))?.date.toISOString().slice(0, 7) ?? null : null,
    contract,
    lifetime,
    parts: rateParts(position.allocations),
    start: toDateKey(position.calculationStartDate),
    baseBrl: position.openingQuantity.toNumber(),
    incomeBrl: position.calculatedIncomeBrl.toNumber(),
    balanceBrl: position.totalBrl.toNumber(),
    through: position.incomeCalculatedThrough ? toDateKey(position.incomeCalculatedThrough) : null,
    error: position.incomeCalculationError,
    projection,
  };
}


export function automaticIncome(
  positions: {
    id: string;
    accountId: string;
    portfolioMonthId: string;
    calculatedIncomeBrl: Prisma.Decimal;
    incomeCalculatedThrough: Date | null;
    portfolioMonth: { referenceDate: Date };
  }[],
): PositionTransactionView[] {
  return positions.flatMap((position) => {
    const income = position.calculatedIncomeBrl.toDecimalPlaces(2);

    if (income.isZero()) {
      return [];
    }

    const fixing = position.incomeCalculatedThrough ?? position.portfolioMonth.referenceDate;
    // A later month's balance adjustment must not be posted back into a closed
    // month merely because the latest official fixing predates the new month.
    const day = fixing < position.portfolioMonth.referenceDate ? position.portfolioMonth.referenceDate : fixing;
    return [
      {
        id: `auto-${position.id}`,
        accountId: position.accountId,
        accountLabel: "",
        kind: "INCOME" as const,
        transferId: null,
        occurredOn: toDateKey(day),
        quantity: income.abs().toNumber(),
        unitPriceBrl: null,
        amountBrl: income.toNumber(),
        note: `Automatic accrual through ${toDateKey(fixing).split("-").reverse().join("/")}`,
        monthId: position.portfolioMonthId,
        month: monthKey(position.portfolioMonth.referenceDate),
        automatic: true,
      },
    ];
  });
}

function addDay(day: string) {
  const value = new Date(`${day}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

export async function readTransactions(assetId?: string): Promise<PositionTransactionView[]> {
  const db = (await getUserDb())!;
  const rows = await db.positionTransaction.findMany({
    where: assetId ? { position: { assetId } } : {},
    orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      kind: true,
      occurredOn: true,
      quantity: true,
      unitPriceBrl: true,
      amountBrl: true,
      note: true,
      transferId: true,
      positionId: true,
      position: {
        select: {
          asset: { select: { id: true, name: true, ticker: true, quoteSymbol: true, assetType: true, baseCurrency: true, fixedIncomeContract: true, appliedOn: true, maturityDate: true } },
          accountId: true,
          portfolioMonthId: true,
          portfolioMonth: { select: { referenceDate: true } },
        },
      },
    },
  });

  const identities=new Map((await transactionFileAssets([...new Map(rows.map(row=>[row.position.asset.id,row.position.asset])).values()])).map(asset=>[asset.id,asset.listingExchange]));
  const receipts = new Map(((await getCashState())?.movements ?? []).flatMap(row => row.sourceTransactionId ? [[row.sourceTransactionId, row] as const] : []));
  const pensionSources=new Map<string,Map<string,PensionSourceRecord>>();
  const result:PositionTransactionView[] = rows.map((row) => {
    const pension=readIrishPension(row.position.asset.fixedIncomeContract);
    if(pension&&!pensionSources.has(row.position.asset.id))pensionSources.set(row.position.asset.id,new Map(pensionSourceRecords(row.position.asset.id,pension).map(source=>[source.id,source])));
    const pensionRecord=pensionSources.get(row.position.asset.id)?.get(row.id);
    const terms = readFixedIncomeContract(row.position.asset.fixedIncomeContract);
    const receipt = receipts.get(row.id);
    return {
      id: row.id,
      ...(pensionRecord?{pensionRecord}:{}),
      ...(receipt ? { receiptFx: Object.fromEntries((["USD", "EUR", "BRL"] as const).flatMap(currency => { const rate = cashReceiptDivisor(receipt, currency); return rate?.gt(0) ? [[currency, rate.toNumber()]] : []; })) } : {}),
      positionId: row.positionId,
      assetId: row.position.asset.id,
      assetName: positionTitle(row.position.asset.name,row.position.asset.ticker,readInternationalBond(row.position.asset.fixedIncomeContract)?.issuer,readInternationalBond(row.position.asset.fixedIncomeContract)?.treasuryMarket?.securityType),
      maturityDate: row.position.asset.maturityDate?toDateKey(row.position.asset.maturityDate):null,
      ticker: row.position.asset.ticker,
      quoteSymbol: row.position.asset.quoteSymbol,
      listingExchange:row.position.asset.assetType==='treasury'?'Tesouro Direto':row.position.asset.assetType==='crypto'?null:readInternationalBond(row.position.asset.fixedIncomeContract)?.family==='Sovereign'&&['US','United States'].includes(readInternationalBond(row.position.asset.fixedIncomeContract)?.issuerCountry??'')?'US Treasury':identities.get(row.position.asset.id)??null,
      assetType: row.position.asset.assetType,
      baseCurrency: row.position.asset.baseCurrency,
      accountId: row.position.accountId,
      accountLabel: "",
      kind: row.kind,
      occurredOn: toDateKey(row.occurredOn),
      quantity: row.quantity.toNumber(),
      unitPriceBrl: row.unitPriceBrl?.toNumber() ?? null,
      amountBrl: /^Net withdrawal: BRL (\d+(?:\.\d+)?);/.test(row.note ?? "") ? Number(/^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(row.note!)![1]) : (recordedCashReceiptBrl(row) ?? row.amountBrl).toNumber(),
      bondPurchase: row.kind === "CONTRIBUTION" ? readInternationalBond(row.position.asset.fixedIncomeContract) : null,
      locked: row.position.asset.assetType === "pension" || row.note?.startsWith("Dividend: ") || row.position.asset.assetType === "savings" || row.position.asset.assetType === "international-bond",
      fixedIncomePurchase: terms && row.position.asset.maturityDate && row.kind === "CONTRIBUTION" && row.occurredOn.getTime() === row.position.asset.appliedOn?.getTime() ? { quantity: terms.purchaseQuantity ?? null, contract: terms, maturityDate: toDateKey(row.position.asset.maturityDate) } : undefined,
      automatic: row.note === MATURITY_EXIT_NOTE || row.position.asset.assetType === "savings" && row.note === "Savings automatic return",
      note: row.note,
      transferId: row.transferId,
      monthId: row.position.portfolioMonthId,
      month: monthKey(row.position.portfolioMonth.referenceDate),
    };
  });
  const treasuryRows=rows.filter(row=>readInternationalBond(row.position.asset.fixedIncomeContract)?.treasuryMarket);
  if(treasuryRows.length && !await cashEnabled(db)){
    const fx=await db.dailyQuote.findMany({where:{symbol:'USD'},orderBy:{quoteDate:'asc'},select:{quoteDate:true,valueBrl:true}});
    const through=new Date().toISOString().slice(0,10);
    const groups=new Map(treasuryRows.map(row=>[`${row.position.accountId}:${row.position.asset.id}`,row]));
    for(const [key,row] of groups){
      const bond=readInternationalBond(row.position.asset.fixedIncomeContract)!;
      const moves=treasuryRows.filter(r=>`${r.position.accountId}:${r.position.asset.id}`===key);
      for(const entitlement of treasuryEntitlements(bond,moves.map(r=>({day:toDateKey(r.occurredOn),kind:r.kind,quantity:r.quantity.toString()})),through)){
        if(moves.some(r=>r.kind==='INCOME'&&r.quantity.eq(0)&&toDateKey(r.occurredOn)===entitlement.date))continue;
        const rate=fx.findLast(p=>toDateKey(p.quoteDate)<=entitlement.date);
        const verified=rate&&Date.parse(entitlement.date)-+rate.quoteDate<=7*86400000?rate.valueBrl:null;
        const template=result.find(r=>r.id===row.id)!;
        const month=entitlement.date.slice(0,7);
        const monthly=moves.find(r=>monthKey(r.position.portfolioMonth.referenceDate)===month);
        result.push({...template,id:`treasury-coupon:${row.position.asset.id}:${row.position.accountId}:${entitlement.date}`,kind:'INCOME',occurredOn:entitlement.date,month,monthId:monthly?.position.portfolioMonthId??template.monthId,
          bondPurchase:null,quantity:0,unitPriceBrl:null,amountBrl:verified?new Prisma.Decimal(entitlement.amountUsd).mul(verified).toNumber():0,moneyUnavailable:!verified,
          automatic:true,locked:true,transferId:null,note:`Bond coupon: USD ${entitlement.amountUsd}; Contractual Treasury distribution; no cash balance.${verified?` FX ${verified.toFixed()} BRL/USD.`:''}`});
      }
    }
  }
  return result;
}

async function readHistoryState(symbol: string): Promise<PositionHistoryView["history"]> {

  const registry = await (await getUserDb())!.quoteSymbol.findUnique({
    where: { symbol },
    select: { historySyncedUntil: true, historyError: true },
  });

  if (!registry || registry.historySyncedUntil) {
    return { state: "ready", error: null };
  }

  return registry.historyError
    ? { state: "failed", error: registry.historyError }
    : { state: "pending", error: null };
}

async function getPriceHistory(symbol: string, today: string): Promise<PriceHistory> {
  const prisma = (await getUserDb())!;
  const symbols = symbol === "USD" ? ["USD"] : [symbol, "USD"];

  const [monthly, daily] = await Promise.all([
    readQuoteSeries(prisma, symbols),
    prisma.dailyQuote.findMany({
      where: { symbol: { in: symbols } },
      orderBy: { quoteDate: "asc" },
      select: { symbol: true, quoteDate: true, valueBrl: true },
    }),
  ]);

  const toMonthly = (quote: (typeof monthly)[number]) => ({
    month: monthKey(quote.referenceDate),
    valueBrl: quote.valueBrl.toNumber(),
    quoteDate: quote.quoteDate ? toDateKey(quote.quoteDate) : null,
    carriedFrom: quote.carriedFrom ? monthKey(quote.carriedFrom) : null,
  });
  const toDaily = (quote: (typeof daily)[number]) => ({
    day: toDateKey(quote.quoteDate),
    valueBrl: quote.valueBrl.toNumber(),
  });

  return buildPriceHistory({
    symbol,
    monthly: monthly.filter((quote) => quote.symbol === symbol).map(toMonthly),
    daily: daily.filter((quote) => quote.symbol === symbol).map(toDaily),
    usdMonthly: monthly.filter((quote) => quote.symbol === "USD").map(toMonthly),
    usdDaily: daily.filter((quote) => quote.symbol === "USD").map(toDaily),
    today,
  });
}
