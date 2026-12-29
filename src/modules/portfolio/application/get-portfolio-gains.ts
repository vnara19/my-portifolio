import {pensionSourceRecords} from './pension-source-records';
import {readIrishPension} from '../domain/irish-pension';
import {splitTerms} from '../domain/stock-split';
import { holdingRecordedTotals } from "../domain/holding-recorded-totals";
import { readRequestFiatHistory } from "@/modules/quotes/application/request-fiat-history";
import { cache } from "react";
import { treasuryEntitlements } from "../domain/us-treasury-market";
import { cashEnabled, getCashState, cashReceiptDivisor } from "./cash";
import { recordedCashReceiptBrl } from "../domain/cash-receipt-cost";
import { historicalClosingValues } from "./historical-closing-values";
import { recordedBondAcquisition, recordedTradeAmounts, recordedTradeFeeBrl } from "../domain/purchase-cost";
import { reportingFxSeries, reportingUnitHistory, tradeReportingFx } from "../domain/trade-reporting-fx";
import type { GainComposition, GainIssue, GainMovement, GainSnapshot } from "../domain/portfolio-gains";
import { Prisma } from "@/generated/prisma/client";
import { readInternationalBond } from "../domain/international-bond";
import { readFixedIncomeContract } from "@/modules/portfolio/domain/brazilian-fixed-income";
import { getUserDb } from "@/lib/user-db";
import { portfolioGains, unavailableGains } from "@/modules/portfolio/domain/portfolio-gains";
import type { MonthPosition } from "./get-month-positions";

type PositionScope = { assetId: string; accountId?: string; valuations: MonthPosition[] };

/** Request-scoped deduplication only: never share a private ledger between users or renders. */
const readGainInputs = cache(async (referenceKey: string, assetId: string | null) => {
  const db = (await getUserDb())!;
  const referenceDate = new Date(referenceKey);
  const filter = assetId ? { assetId } : {};
  const end = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() + 1, 1));
  return Promise.all([
    db.positionTransaction.findMany({
      where: { occurredOn: { lt: end }, position: { ...filter, portfolioMonth: { referenceDate: { lte: referenceDate } } } },
      orderBy: [{ occurredOn: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true, kind: true, createdAt: true, occurredOn: true, quantity: true, unitPriceBrl: true, amountBrl: true, transferId: true, note: true, position: { select: { accountId: true, assetId: true } } },
    }),
    db.position.findMany({ where: { ...filter, portfolioMonth: { referenceDate }, OR: [{quantity: {gt:0}}, {asset:{assetType:"pension"}}] }, select: { accountId: true, assetId: true, quantity: true, totalBrl: true, asset: { select: { fixedIncomeContract: true, quoteSymbol: true } } } }),
    readRequestFiatHistory().then(rows => rows.filter(row => row.quoteDate < end)),
    db.asset.findMany({ where: assetId ? { id: assetId } : {}, select: { id: true, name:true, ticker:true, assetType:true, quoteSymbol:true, fixedIncomeContract: true } }),
  ]);
 });

/** Read only the selected user's ledger, including closed holdings, through the selected month. */
export async function getPortfolioGains(referenceDate: Date, currentUsdRate: number | null, currency: "USD" | "EUR" | "BRL" = "USD", scope?: PositionScope, nativeValuations?: MonthPosition[]) {
  const db = await getUserDb();
  if (!db) return { recordedTotals: new Map<string,{commission:number|null;totalDividends:number|null}>(), nativeRecordedTotals: new Map<string,{commission:number|null;totalDividends:number|null}>(), ...unavailableGains(), composition: null, holdingCompositions: new Map<string, GainComposition>(), nativeHoldingCompositions: new Map<string, GainComposition>(), reportingMovements: [] as GainMovement[], byHolding: new Map<string, ReturnType<typeof portfolioGains>>(), byHoldingNative: new Map<string, ReturnType<typeof portfolioGains>>(), fundedCosts: new Map<string, number>(), nativeFundedCosts: new Map<string, number>(), remainingCosts: new Map<string, number>(), nativeRemainingCosts: new Map<string, number>(), fxHistory: [] as {day:string;currency:string;usdPerUnit:number}[], byAsset: [], realizedHistory: [] as {day:string;value:number}[] };
  const end = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth() + 1, 1));
  const [storedTransactions, storedPositions, rates, bondAssets] = await readGainInputs(referenceDate.toISOString(), scope?.assetId ?? null);
  // Calculation-specific adjustments must not mutate the cached database result.
  const transactions = [...storedTransactions].sort((a,b)=>+a.occurredOn-+b.occurredOn||Number(Boolean(splitTerms(b.note)))-Number(Boolean(splitTerms(a.note))));
  const positions = storedPositions.map(position => ({ ...position }));
  const closingValues = await historicalClosingValues(referenceDate, positions.flatMap(p=>p.asset.quoteSymbol?[p.asset.quoteSymbol]:[]));
  for (const position of positions) {
    const close = position.asset.quoteSymbol ? closingValues.get(position.asset.quoteSymbol) : undefined;
    if (close !== undefined) position.totalBrl = position.quantity.mul(close);
  }
  const dailyRates = reportingFxSeries(rates);
  const holding = (row: { accountId: string; assetId: string }) => `${row.accountId}:${row.assetId}`;
  const bonds = new Map(bondAssets.map((asset) => [asset.id, readInternationalBond(asset.fixedIncomeContract)]));
  const treasuryTransactions=[...transactions];
  const integratedCash = await cashEnabled(db);
  const cashReceipts = new Map(((integratedCash ? await getCashState() : null)?.movements ?? []).flatMap(row => row.sourceTransactionId ? [[row.sourceTransactionId, row] as const] : []));
  const groups=new Map(treasuryTransactions.filter(row=>!integratedCash && bonds.get(row.position.assetId)?.treasuryMarket).map(row=>[holding(row.position),row]));
  const through=new Date(Math.min(Date.now(),end.getTime()-86400000)).toISOString().slice(0,10);
  for(const [key,template] of groups){
    const bond=bonds.get(template.position.assetId)!;
    const moves=treasuryTransactions.filter(row=>holding(row.position)===key);
    for(const coupon of treasuryEntitlements(bond,moves.map(row=>({day:row.occurredOn.toISOString().slice(0,10),kind:row.kind,quantity:row.quantity.toString()})),through)){
      if(moves.some(row=>row.kind==='INCOME'&&row.quantity.eq(0)&&row.occurredOn.toISOString().slice(0,10)===coupon.date))continue;
      const fx=rates.filter(r=>r.symbol==='USD'&&r.quoteDate.toISOString().slice(0,10)<=coupon.date).at(-1);
      const rate=fx&&Date.parse(coupon.date)-+fx.quoteDate<=7*86400000?fx.valueBrl:null;
      transactions.push({...template,kind:'INCOME',occurredOn:new Date(coupon.date),createdAt:new Date(coupon.date),quantity:new Prisma.Decimal(0),unitPriceBrl:null,
        amountBrl:new Prisma.Decimal(coupon.amountUsd).mul(rate??0),transferId:null,note:`Bond coupon: USD ${coupon.amountUsd}; Contractual Treasury distribution; no cash balance.${rate?` FX ${rate.toFixed()} BRL/USD.`:' Missing Treasury coupon FX.'}`});
    }
  }
  const bankDebtAssets = new Set(bondAssets.filter(asset => !asset.quoteSymbol && readFixedIncomeContract(asset.fixedIncomeContract)).map(asset => asset.id));
  const buildMovements = (target: "USD" | "EUR" | "BRL") => {
  const interest = new Map<string, { remaining: Prisma.Decimal; usdPerNative: Prisma.Decimal; units: Prisma.Decimal }>();
  // A savings payout is available before same-day withdrawal instructions.
  transactions.sort((a,b) => +a.occurredOn - +b.occurredOn || Number(b.note === "Savings automatic return") - Number(a.note === "Savings automatic return") || +a.createdAt - +b.createdAt);
  const pensionFees=new Map(bondAssets.flatMap(asset=>{const plan=readIrishPension(asset.fixedIncomeContract);return plan?pensionSourceRecords(asset.id,plan).map(source=>{const event=plan.events.find(e=>e.id===source.eventId)!;return [source.id,{source,event}] as const;}):[];}));
  const movements = transactions.map((row): GainMovement => {
    const key = holding(row.position);
    const pension=pensionFees.get(row.id);
    const exact = pension?null:recordedTradeAmounts(row);
    const bond = bonds.get(row.position.assetId);
    const acquisition = bond ? recordedBondAcquisition(row) : null;
    const fx = row.note?.includes("Missing Treasury coupon FX.") ? null : tradeReportingFx(row.occurredOn.toISOString().slice(0,10), row.note, target, dailyRates);
    const receipt = cashReceipts.get(row.id);
    const usdRate = pension?new Prisma.Decimal(target==='EUR'?pension.event.fx:target==='USD'?pension.event.usdFx:1):receipt ? cashReceiptDivisor(receipt, target) : fx?.divisor ?? null;
    const movement: GainMovement = { balanceAdjustment: bondAssets.some(asset=>asset.id===row.position.assetId&&asset.assetType==='pension'), holding: key, kind: row.kind, quantity: row.quantity, amountBrl: /^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(row.note ?? "")?.[1] ?? exact?.amountBrl ?? acquisition?.amountBrl ?? recordedCashReceiptBrl(row) ?? row.amountBrl, usdRate, transferId: row.transferId, assetId: row.position.assetId, day: row.occurredOn.toISOString().slice(0, 10), recordedFee:Boolean(pension&&['valuation','fee'].includes(pension.event.kind)), feeBrl:pension?new Prisma.Decimal(pension.source.fee).mul(pension.event.fx):exact?.feeBrl ?? recordedTradeFeeBrl(row.note), costRecoveryUsd: 0, commissionKnown: Boolean(exact||pension), dividend: row.kind === "INCOME" && row.quantity.eq(0) && row.note?.startsWith("Dividend: ") === true };
    // Both the holdings list and scoped detail need the same acquisition basis.
    if (fx && row.kind === "CONTRIBUTION") {
      const bankDebt = bankDebtAssets.has(row.position.assetId) && row.quantity.gt(0);
      const nativePurchase = exact ? { currency: exact.currency, price: exact.price }
        : acquisition ?? (bankDebt ? { currency: "BRL" as const, price: row.amountBrl.div(row.quantity) } : null);
      // Bank debt acquisitions are recorded directly in BRL. The ledger unit
      // represents principal, independently of the number of titles purchased.
      const usdPerUnit = fx.nativeRate ?? (bankDebt && nativePurchase?.currency === "BRL" ? new Prisma.Decimal(1).div(fx.divisor) : null);
      if (nativePurchase && usdPerUnit) movement.nativePurchase = {
        ...nativePurchase, usdPerUnit,
        reference: fx.reference ? { day: fx.reference.day, provider: fx.reference.provider } : undefined,
      };
    }
    if (!bond || !usdRate) return movement;
    let state = interest.get(key);
    if (!state && (row.kind === "CONTRIBUTION" || row.kind === "OPENING")) {
      state = { remaining: new Prisma.Decimal(bond.accruedInterestPaid), usdPerNative: (acquisition?.amountBrl ?? row.amountBrl).div(usdRate).div(bond.totalPaid), units: new Prisma.Decimal(0) };
      interest.set(key, state);
    }
    if (!state) return movement;
    if (row.kind === "CONTRIBUTION" || row.kind === "OPENING") state.units = state.units.plus(row.quantity);
    if (row.kind === "WITHDRAWAL" && state.units.gt(0)) {
      state.remaining = state.remaining.mul(Prisma.Decimal.max(0, new Prisma.Decimal(1).minus(row.quantity.div(state.units))));
      state.units = state.units.minus(row.quantity);
    }
    const coupon = /^Bond coupon: (USD|EUR) (\d+(?:\.\d+)?);/.exec(row.note ?? "");
    if (row.kind === "INCOME" && row.quantity.eq(0) && coupon && coupon[1] === bond.currency && state.remaining.gt(0)) {
      const recovered = Prisma.Decimal.min(state.remaining, new Prisma.Decimal(coupon[2]));
      movement.costRecoveryUsd = recovered.mul(state.usdPerNative).toNumber();
      state.remaining = state.remaining.minus(recovered);
    }
    return movement;
  });
  return movements;
  };
  const movements = buildMovements(currency);
  let issue:GainIssue|undefined;
  const valuations = new Map((scope?.valuations ?? nativeValuations)?.map(row => [holding(row), row]));
  const snapshots = positions.map((row): GainSnapshot => {
    const valuation = valuations.get(holding(row));
    const rate = currentUsdRate ? new Prisma.Decimal(currentUsdRate) : null;
    return {
      holding: holding(row),
      quantity: readFixedIncomeContract(row.asset?.fixedIncomeContract) && !row.asset.quoteSymbol
        ? transactions.filter(entry => holding(entry.position) === holding(row))
            .reduce((units, entry) => units.plus(entry.kind === "WITHDRAWAL" ? entry.quantity.neg() : entry.quantity), new Prisma.Decimal(0))
        : row.quantity,
      valueUsd: nativeValuations && valuation && currency === "USD" ? valuation.totalUsd : rate?.gt(0) ? (valuation ? new Prisma.Decimal(valuation.totalBrl) : row.totalBrl).div(rate) : null,
      native: valuation?.nativeValue != null ? { currency: valuation.valueCurrency, total: valuation.nativeValue } : undefined,
    };
  });
  const breakdown: { composition: GainComposition | null } = { composition: null };
  const realizedHistory: {day:string;value:number}[]=[];
  const gains=portfolioGains(movements, snapshots,reason=>{issue=reason;},(index,value)=>realizedHistory.push({day:transactions[index].occurredOn.toISOString().slice(0,10),value}), scope ? result => { breakdown.composition = result; } : undefined, scope?.accountId ? holding({ accountId: scope.accountId, assetId: scope.assetId }) : undefined);
  const byAsset=[...new Set([...positions.map(p=>p.assetId),...transactions.map(t=>t.position.assetId)])].map(assetId=>{
    const keys=new Set([...positions.filter(p=>p.assetId===assetId).map(holding),...transactions.filter(t=>t.position.assetId===assetId).map(t=>holding(t.position))]);
    const entries=movements.filter(m=>keys.has(m.holding));
    const principal=entries.filter(m=>m.kind==="CONTRIBUTION"||m.kind==="OPENING").reduce((sum,m)=>sum+(m.usdRate?new Prisma.Decimal(m.amountBrl).div(m.usdRate).toNumber():0),0);
    const identity=bondAssets.find(a=>a.id===assetId);
    return {assetId,name:identity?.name??"",ticker:identity?.ticker??null,assetType:identity?.assetType??null,quoteSymbol:identity?.quoteSymbol??null, sold:!positions.some(p=>p.assetId===assetId), principal, ...portfolioGains(movements.filter(m=>keys.has(m.holding)),snapshots.filter(p=>keys.has(p.holding)))};
  });
  const fundedCosts = new Map<string,number>();
  const nativeFundedCosts = new Map<string,number>();
  const remainingCosts = new Map<string,number>();
  const nativeRemainingCosts = new Map<string,number>();
  const holdingCompositions = new Map<string, GainComposition>();
  const nativeHoldingCompositions = new Map<string, GainComposition>();
  const byHolding = new Map<string, ReturnType<typeof portfolioGains>>();
  if (!scope) {
    const entriesByHolding = new Map<string, GainMovement[]>();
    for (const movement of movements) {
      const entries = entriesByHolding.get(movement.holding) ?? [];
      entries.push(movement);
      entriesByHolding.set(movement.holding, entries);
    }
    const valuationByHolding = new Map(snapshots.map(snapshot => [snapshot.holding, snapshot]));
    for (const key of new Set([...entriesByHolding.keys(), ...valuationByHolding.keys()])) {
      const snapshot = valuationByHolding.get(key);
      const entries = entriesByHolding.get(key) ?? [];
      if (entries.some(entry => entry.transferId)) {
        const assetId = entries[0].assetId;
        byHolding.set(key, portfolioGains(
          movements.filter(entry => entry.assetId === assetId),
          snapshots.filter(row => row.holding.endsWith(`:${assetId}`)),
          undefined, undefined, result=>holdingCompositions.set(key,result), key, (cost,funded)=>{remainingCosts.set(key,cost);fundedCosts.set(key,funded);},
        ));
      } else {
        byHolding.set(key, portfolioGains(entries, snapshot ? [snapshot] : [],undefined,undefined,result=>holdingCompositions.set(key,result),undefined,(cost,funded)=>{remainingCosts.set(key,cost);fundedCosts.set(key,funded);}));
      }
    }
  }
  const recordedTotals = holdingRecordedTotals(movements);
  const nativeRecordedTotals = new Map<string,{commission:number|null;totalDividends:number|null}>();
  const byHoldingNative = new Map<string, ReturnType<typeof portfolioGains>>();
  if (nativeValuations) {
    for (const target of new Set(nativeValuations.map(p => p.valueCurrency))) {
      const nativeMovements = target === currency ? movements : buildMovements(target);
      const nativeTotals = holdingRecordedTotals(nativeMovements);
      const nativeSnapshots = snapshots.flatMap(snapshot => {
        const position = nativeValuations.find(p => holding(p) === snapshot.holding);
        return position?.valueCurrency === target ? [{ ...snapshot, valueUsd: position.nativeValue }] : [];
      });
      for (const position of nativeValuations.filter(p => p.valueCurrency === target)) {
        const key = holding(position);
        const recorded = nativeTotals.get(key);
        if(recorded) nativeRecordedTotals.set(key,recorded);
        const own = nativeMovements.filter(m => m.holding === key);
        const transfer = own.some(m => m.transferId);
        byHoldingNative.set(key, portfolioGains(
          transfer ? nativeMovements.filter(m => m.assetId === position.assetId) : own,
          nativeSnapshots.filter(p => transfer ? p.holding.endsWith(`:${position.assetId}`) : p.holding === key),
          undefined, undefined, result=>nativeHoldingCompositions.set(key,result), transfer ? key : undefined, (cost,funded)=>{nativeRemainingCosts.set(key,cost);nativeFundedCosts.set(key,funded);},
        ));
      }
    }
  }
  // Same-day/provider FX legs avoid mixing incompatible historical references.
  const fxHistory = nativeValuations ? reportingUnitHistory(dailyRates, currency) : [];
  return {...gains, ...breakdown, recordedTotals, nativeRecordedTotals, holdingCompositions, nativeHoldingCompositions, reportingMovements: movements, byHolding, byHoldingNative, remainingCosts, nativeRemainingCosts, fundedCosts, nativeFundedCosts, fxHistory,...(issue?{issue}: {}),byAsset,realizedHistory:issue?[]:realizedHistory};
}
