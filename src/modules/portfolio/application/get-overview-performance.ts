import {pensionFundingLegs} from '../domain/investment-cash';
import { readRequestFiatHistory } from "@/modules/quotes/application/request-fiat-history";
import { cache } from "react";
import { getCashState, cashReceiptDivisor } from "./cash";
import { getCashFx } from "./cash-valuation";
import { portfolioWithCash } from "../domain/cash-reporting";
import { recordedCashReceiptBrl } from "../domain/cash-receipt-cost";
import { fixedIncomeBalanceHistory } from "../domain/fixed-income-balance-history";
import { readFixedIncomeContract } from "../domain/brazilian-fixed-income";
import { autoIncomeParts } from "../domain/fixed-income-policy";
import { isAutomaticAccrualNote } from "@/lib/transaction-notes";
import { custodyTransferPair } from "../domain/custody-transfer";
import { readInternationalBond } from "../domain/international-bond";
import { bondReportingUnitPrice } from "../domain/bond-performance";
import { dailyOpenGain } from "../domain/overview-performance-metrics";
import { getUserDb } from "@/lib/user-db";
import type { PortfolioLedger } from "./get-portfolio-ledger";
import type { OverviewData } from "./get-overview-data";
import { datedObservationLookup } from "../domain/dated-observation-lookup";
import { historyThroughMonth, type TwrObservation } from "../domain/time-weighted-return";
import { Prisma } from "@/generated/prisma/client";
import { reportingFxSeries, tradeReportingFx } from "../domain/trade-reporting-fx";
import { recordedBondAcquisition, recordedTradeAmounts } from "../domain/purchase-cost";

/** Values at every external-flow boundary are mandatory; absent coverage is never interpolated. */
type PerformanceHistories = { portfolio:TwrObservation[]; assets:Record<string,TwrObservation[]> };
export const getOverviewPerformance = cache(async (overview:OverviewData|null,ledger:PortfolioLedger|null,currency:"USD"|"EUR"|"BRL"="USD") =>
  (await getPerformanceHistories(overview,ledger,currency)).portfolio);
export const getOverviewPerformanceWithAssets = cache(async (overview:OverviewData|null,ledger:PortfolioLedger|null,currency:"USD"|"EUR"|"BRL"="USD") =>
  getPerformanceHistories(overview,ledger,currency,true));
async function getPerformanceHistories(overview:OverviewData|null,ledger:PortfolioLedger|null,currency:"USD"|"EUR"|"BRL",includeAssets=false):Promise<PerformanceHistories> {
  const db=await getUserDb();
  if (!db || !overview || !ledger) return {portfolio:[],assets:{}};
  const history=historyThroughMonth(overview.history,overview.referenceDate);
  if (!history.length) return {portfolio:[],assets:{}};
  const tx=[...ledger.originals].sort((a,b)=>a.occurredOn.localeCompare(b.occurredOn)||a.id.localeCompare(b.id));
  const [assets, monthlyPositions] = await Promise.all([
    db.asset.findMany({select:{id:true,quoteSymbol:true,assetType:true,baseCurrency:true,fixedIncomeContract:true,autoIncome:true,appliedOn:true,maturityDate:true}}),
    db.position.findMany({select:{assetId:true,quantity:true,incomeCalculatedThrough:true,incomeCalculationError:true,allocations:{select:{subclass:true,weight:true,ratePercent:true}},portfolioMonth:{select:{referenceDate:true}}}}),
  ]);
  const invalidMonths=new Set<string>();
  const invalidAssetMonths=new Set<string>();
  for(const h of history){
    const end=h.day??`${h.month}-31`;
    const units=new Map<string,number>();
    for(const entry of tx.filter(t=>t.occurredOn<=end))if(entry.assetId)units.set(entry.assetId,(units.get(entry.assetId)??0)+(entry.kind==="WITHDRAWAL"||(entry.kind==="INCOME"&&entry.amountBrl<0)?-1:1)*entry.quantity);
    const saved=new Map(monthlyPositions.filter(p=>p.portfolioMonth.referenceDate.toISOString().slice(0,7)===h.month).map(p=>[p.assetId,0]));
    for(const p of monthlyPositions.filter(p=>p.portfolioMonth.referenceDate.toISOString().slice(0,7)===h.month))saved.set(p.assetId,(saved.get(p.assetId)??0)+p.quantity.toNumber());
    for(const id of new Set([...saved.keys(),...units.keys()]))if(Math.abs((saved.get(id)??0)-(units.get(id)??0))>1e-7){invalidMonths.add(h.month);invalidAssetMonths.add(`${id}:${h.month}`);}
  }
  const symbols=[...new Set(["USD","EUR",...assets.flatMap(a=>a.quoteSymbol?[a.quoteSymbol]:[])])];
  const assetSymbols=symbols.filter(symbol=>symbol!=="USD"&&symbol!=="EUR");
  const [fiatQuotes,assetQuotes]=await Promise.all([
    readRequestFiatHistory(),
    assetSymbols.length?db.dailyQuote.findMany({where:{symbol:{in:assetSymbols}},orderBy:{quoteDate:"asc"},select:{symbol:true,quoteDate:true,valueBrl:true,baseCurrency:true,provider:true,fetchedAt:true}}):[],
  ]);
  const quotes=[...fiatQuotes,...assetQuotes].sort((a,b)=>+a.quoteDate-+b.quoteDate);
  const operationRates = reportingFxSeries(quotes);
  const usd=quotes.filter(q=>q.symbol==="USD").map(q=>({day:q.quoteDate.toISOString().slice(0,10),rate:q.valueBrl.toNumber()}));
  const prices=new Map(symbols.map(symbol=>[symbol,quotes.filter(q=>q.symbol===symbol).map(q=>({day:q.quoteDate.toISOString().slice(0,10),rate:q.valueBrl.toNumber(),currency:q.baseCurrency}))]));
  const snapshots=new Map(history.map(h=>{
    const value=(currency==="BRL"?h.totalBrl:currency==="EUR"?h.totalEur:h.totalUsd)??null;
    const rate=currency==="BRL"?1:h.totalBrl&&value!==null?h.totalBrl/value:null;
    return [h.day??new Date(Date.UTC(h.date.getUTCFullYear(),h.date.getUTCMonth()+1,0)).toISOString().slice(0,10),value===null?null:value-(h.cashBrl&&rate?h.cashBrl/rate:0)];
  }));
  const end=[...snapshots.keys()].sort().at(-1)!;
  const bankAssets = assets.flatMap(asset => {
    const contract = readFixedIncomeContract(asset.fixedIncomeContract);
    if (!contract || !asset.appliedOn || asset.quoteSymbol || !asset.autoIncome) return [];
    const latest = monthlyPositions.filter(position => position.assetId === asset.id &&
      position.portfolioMonth.referenceDate <= overview.referenceDate)
      .sort((a, b) => +b.portfolioMonth.referenceDate - +a.portfolioMonth.referenceDate);
    const current = latest[0];
    const parts = current ? autoIncomeParts(asset, current.allocations) : null;
    if (!parts || current.incomeCalculationError) return [];
    const through = latest.find(position => position.incomeCalculatedThrough)?.incomeCalculatedThrough
      ?? new Date(+asset.appliedOn - 86_400_000);
    return [{ asset, contract, parts, through }];
  });
  const [rateRows, coverage] = bankAssets.length ? await Promise.all([
    db.rateObservation.findMany({ where: { indexer: { in: ["CDI", "IPCA"] }, date: { lte: new Date(end) } },
      select: { indexer: true, date: true, dailyPercent: true } }),
    db.rateCoverage.findMany({ where: { indexer: "CDI" }, select: { fromDate: true, throughDate: true } }),
  ]) : [[], []];
  const dateKey = (date: Date) => date.toISOString().slice(0, 10);
  const series = (indexer: string) => rateRows.filter(rate => rate.indexer === indexer)
    .map(rate => ({ date: dateKey(rate.date), dailyPercent: rate.dailyPercent.toString() }));
  const rates = series("CDI"), ipcaRates = series("IPCA");
  const verifiedCoverage = coverage.map(window => ({ from: dateKey(window.fromDate), through: dateKey(window.throughDate) }));
  const bankBalances = new Map(bankAssets.map(({ asset, contract, parts, through }) => {
    const movements = tx.filter(entry => entry.assetId === asset.id && entry.occurredOn <= end &&
      !entry.automatic && !isAutomaticAccrualNote(entry.note));
    const balances = movements.some(entry => entry.transferId) ? null : fixedIncomeBalanceHistory({
      openingBalance: "0", startDate: dateKey(asset.appliedOn!),
      asOf: new Date(Date.parse(end) + 86_400_000).toISOString().slice(0, 10),
      maturityDate: asset.maturityDate ? dateKey(asset.maturityDate) : null,
      annualBasis: contract.basis, parts, rates, ipcaRates, verifiedCoverage,
      movements: movements.map(entry => ({ date: entry.occurredOn, kind: entry.kind, amount: String(entry.amountBrl) })),
    }, dateKey(through));
    return [asset.id, balances] as const;
  }));
  const linked = new Map<string, typeof tx>();
  for (const entry of tx) {
    if (!entry.transferId || entry.occurredOn > end) continue;
    const legs = linked.get(entry.transferId) ?? [];
    legs.push(entry);
    linked.set(entry.transferId, legs);
  }
  const ambiguousTransfers = new Set([...linked].filter(([, legs]) => !custodyTransferPair(legs.map(leg => ({
    ...leg, account: leg.accountId, day: leg.occurredOn,
  })))).map(([id]) => id));
  const cash = await getCashState();
  const cashReceipts = new Map((cash?.movements ?? []).flatMap(row => row.sourceTransactionId ? [[row.sourceTransactionId, row] as const] : []));
  const flowDays=[...tx.filter(t=>t.occurredOn<=end).map(t=>t.occurredOn), ...(cash?.legs.filter(leg => leg.day <= end).map(leg => leg.day) ?? [])];
  const firstDay=[tx[0]?.occurredOn, cash?.legs[0]?.day].filter((value): value is string => Boolean(value)).sort()[0]??[...snapshots.keys()].sort()[0];
  const treasuryDays=assets.flatMap(a=>readInternationalBond(a.fixedIncomeContract)?.treasuryMarket?.observations.map(p=>p.date)??[]).filter(day=>day>=firstDay&&day<=end);
  const days=[...new Set([...snapshots.keys(),...flowDays,...treasuryDays,...quotes.map(q=>q.quoteDate.toISOString().slice(0,10)).filter(day=>day>=firstDay&&day<=end)])].sort();
  const assetMap=new Map(assets.map(a=>[a.id,a]));
  const bonds=new Map(assets.flatMap(asset=>{const bond=readInternationalBond(asset.fixedIncomeContract);return bond?[[asset.id,bond] as const]:[];}));
  const eur=quotes.filter(q=>q.symbol==="EUR").map(q=>({day:q.quoteDate.toISOString().slice(0,10),rate:q.valueBrl.toNumber()}));
  const priceAt = new Map([...prices].map(([symbol, points]) => [symbol, datedObservationLookup(points)]));
  const fxAt = { USD: datedObservationLookup(usd.filter(point => point.rate > 0)), EUR: datedObservationLookup(eur.filter(point => point.rate > 0)) };
  const readFx = (day: string, selected: "USD" | "EUR" | "BRL") => selected === "BRL" ? { rate: 1 } : fxAt[selected](day);
  const bankValue = (id: string, day: string) => {
    const maturity = assetMap.get(id)?.maturityDate?.toISOString().slice(0, 10);
    const balance = bankBalances.get(id)?.get(cash && maturity && day > maturity ? maturity : day);
    const fx = readFx(day, currency);
    return balance !== undefined && fx ? balance / fx.rate : null;
  };
  const readUnitReporting=(id:string,on:string)=>{
    const asset=assetMap.get(id),symbol=asset?.quoteSymbol;
    const bond=bonds.get(id);
    if(bond){
      const nativeFx=readFx(on,bond.currency);
      const reportingFx=readFx(on,currency);
      return bondReportingUnitPrice(bond,on,nativeFx?.rate??null,reportingFx?.rate??null);
    }
    const price=symbol?priceAt.get(symbol)?.(on):null;
    if(!price)return null;
    const nativeCurrency=asset?.assetType==="crypto"?"USD":price.currency;
    if(!["USD","EUR","BRL"].includes(nativeCurrency))return null;
    const native=nativeCurrency as "USD"|"EUR"|"BRL";
    const observed=readFx(price.day,native);
    const current=readFx(on,native);
    const reporting=readFx(on,currency);
    return observed&&current&&reporting?price.rate/observed.rate*current.rate/reporting.rate:null;
  };
  // Keep only the current and previous valuation dates. They are shared by
  // the portfolio value, daily gain and the next observation.
  const unitPricesByDay = new Map<string, Map<string, number | null>>();
  const unitReporting = (id: string, day: string) => {
    let byAsset = unitPricesByDay.get(day);
    if (!byAsset) {
      byAsset = new Map();
      unitPricesByDay.set(day, byAsset);
    }
    if (!byAsset.has(id)) byAsset.set(id, readUnitReporting(id, day));
    return byAsset.get(id) ?? null;
  };
  const holdings=new Map<string,number>();
  const observations:TwrObservation[]=[];
  const assetObservations:Record<string,TwrObservation[]>=Object.fromEntries(includeAssets?overview.holdingResults.filter(asset=>!asset.sold).map(asset=>[asset.assetId,[]]):[]);
  let cursor=0;
  for (const day of days) {
    const before=new Map(holdings);
    const assetFlows=new Map<string,{flow:number|null;inflow:number|null;outflow:number|null}>();
    const assetFlow=(id:string|null|undefined,signed:number|null)=>{
      if(!id||!Object.hasOwn(assetObservations,id))return;
      const previous=assetFlows.get(id)??{flow:0,inflow:0,outflow:0};
      assetFlows.set(id,signed===null||previous.flow===null?{flow:null,inflow:null,outflow:null}:{flow:previous.flow+signed,inflow:previous.inflow!+Math.max(signed,0),outflow:previous.outflow!+Math.max(-signed,0)});
    };
    const bought=new Map<string,{units:number;principal:number|null}>();
    const sold=new Map<string,number>();
    let flow:number|null=0;
    let inflow:number|null=0;
    let outflow:number|null=0;
    const distributions=new Map<string,number>();
    while(cursor<tx.length && tx[cursor].occurredOn<=day){
      const entry=tx[cursor++];
      const id=entry.assetId;
      const stored = { ...entry, quantity:new Prisma.Decimal(entry.quantity), amountBrl:new Prisma.Decimal(entry.amountBrl), unitPriceBrl:entry.unitPriceBrl===null?null:new Prisma.Decimal(entry.unitPriceBrl) };
      const exact = recordedTradeAmounts(stored);
      const acquisition = id && bonds.has(id) ? recordedBondAcquisition(stored) : null;
      const netWithdrawal = /^Net withdrawal: BRL (\d+(?:\.\d+)?);/.exec(entry.note ?? "")?.[1];
      const paid = new Prisma.Decimal(netWithdrawal ?? exact?.amountBrl ?? acquisition?.amountBrl ?? recordedCashReceiptBrl(stored) ?? entry.amountBrl);
      if (id) holdings.set(id,(holdings.get(id)??0)+(entry.kind==="WITHDRAWAL"||(entry.kind==="INCOME"&&entry.amountBrl<0)?-1:1)*entry.quantity);
      if (entry.occurredOn !== day) continue;
      if (entry.transferId) {
        if (ambiguousTransfers.has(entry.transferId)) {
          assetFlow(id,null);
          flow = null;
          inflow = null;
          outflow = null;
        }
        continue;
      }
      if(id && entry.kind==="WITHDRAWAL")sold.set(id,(sold.get(id)??0)+entry.quantity);
      if(id && (entry.kind==="CONTRIBUTION"||entry.kind==="OPENING")){
        const previous=bought.get(id)??{units:0,principal:0};
        const fx=tradeReportingFx(day, entry.note, currency, operationRates);
        const principal=id&&bonds.has(id)?paid:exact?exact.amountBrl.minus(exact.feeBrl):entry.unitPriceBrl===null?null:new Prisma.Decimal(entry.unitPriceBrl).mul(entry.quantity);
        bought.set(id,{units:previous.units+entry.quantity,principal:previous.principal!==null&&principal!==null&&fx?previous.principal+principal.div(fx.divisor).toNumber():null});
      }
      const receipt = cashReceipts.get(entry.id);
      if(entry.moneyUnavailable && !receipt){assetFlow(id,null);flow=null;inflow=null;outflow=null;continue;}
      const paidIncome=entry.kind==="INCOME"&&entry.quantity===0;
      if(entry.kind==="INCOME"&&!paidIncome)continue;
      const fx=tradeReportingFx(day, entry.note, currency, operationRates);
      const divisor = receipt ? cashReceiptDivisor(receipt, currency) : fx?.divisor;
      if(!divisor){assetFlow(id,null);flow=null;inflow=null;outflow=null;continue;}
      if(paidIncome&&id)distributions.set(id,(distributions.get(id)??0)+paid.div(divisor).toNumber());
      const outward=entry.kind==="WITHDRAWAL"||paidIncome;
      const signed=paid.div(divisor).mul(outward ? -1 : 1).toNumber();
      assetFlow(id,signed);
      if(flow!==null && inflow!==null && outflow!==null){
        flow+=signed;
        inflow+=Math.max(signed,0);outflow+=Math.max(-signed,0);
      }
    }
    // Independent asset TWR uses the same dated fills, fees, FX and valuation sources.
    // Never use an aggregate portfolio snapshot to fill an individual asset's missing price.
    for(const [id,series] of Object.entries(assetObservations)){
      if(!holdings.has(id))continue;
      const units=holdings.get(id)!;
      let assetValue:number|null=0;
      if(Math.abs(units)>=1e-8){
        const price=unitReporting(id,day);
        assetValue=units<0?null:bankBalances.has(id)?bankValue(id,day):price===null?null:units*price;
        const asset=assetMap.get(id);
        if(assetValue===null&&asset&&!asset.autoIncome&&['brl-cash','usd-balance','eur-balance'].includes(asset.assetType??'')){
          const native=readFx(day,asset.baseCurrency as 'USD'|'EUR'|'BRL'),reporting=readFx(day,currency);
          assetValue=native&&reporting?units*native.rate/reporting.rate:null;
        }
      }
      if(assetValue===null&&bonds.get(id)?.treasuryMarket&&!assetFlows.has(id)&&!snapshots.has(day))continue;
      if(invalidAssetMonths.has(`${id}:${day.slice(0,7)}`))assetValue=null;
      series.push({day,value:assetValue,...(assetFlows.get(id)??{flow:0,inflow:0,outflow:0})});
    }
    // Reconciled daily closes take precedence over older monthly valuation snapshots.
    let value:number|null=0;
    {
      for(const [id,units] of holdings){
        if(Math.abs(units)<1e-8)continue;
        if (bankBalances.has(id)) {
          const balance = bankValue(id, day);
          if (balance === null) { value = null; break; }
          value += balance;
          continue;
        }
        const price=unitReporting(id,day);
        if(price===null||units<0){value=null;break;}
        if(value!==null)value+=units*price;
      }
    }
    const treasuryGap=[...holdings].some(([id,units])=>units>1e-8&&bonds.get(id)?.treasuryMarket&&unitReporting(id,day)===null);
    if(value===null && snapshots.has(day)&&!treasuryGap)value=snapshots.get(day)??null;
    if(treasuryGap&&!flowDays.includes(day)&&!snapshots.has(day)){
      unitPricesByDay.delete(day);
      continue;
    }
    if(invalidMonths.has(day.slice(0,7)))value=null;
    const previousDay=new Date(Date.parse(day)-86400000).toISOString().slice(0,10);
    const daily=dailyOpenGain([...holdings].map(([id,units])=>{
      if (bankBalances.has(id)) {
        const opening = before.get(id) ?? 0;
        const purchase = bought.get(id);
        const current = bankValue(id, day);
        const adjusted = current === null || sold.has(id) || (purchase && purchase.principal === null)
          ? null : current - (purchase?.principal ?? 0);
        return opening > 0
          ? { units: units > 0 ? 1 : 0, oldUnits: 1, currentPrice: adjusted, previousPrice: bankValue(id, previousDay), newUnits: 0, newPrincipal: null }
          : { units: units > 0 ? 1 : 0, oldUnits: 0, currentPrice: current, previousPrice: null, newUnits: purchase ? 1 : 0, newPrincipal: purchase?.principal ?? null };
      }
      return {distribution:distributions.get(id)??0,units,oldUnits:Math.max(0,(before.get(id)??0)-(sold.get(id)??0)),currentPrice:unitReporting(id,day),previousPrice:unitReporting(id,previousDay),newUnits:bought.get(id)?.units??0,newPrincipal:bought.get(id)?.principal??null};
    }));
    for (const cachedDay of unitPricesByDay.keys()) {
      if (cachedDay !== day) unitPricesByDay.delete(cachedDay);
    }
    observations.push({day,value,flow,inflow,outflow,dailyGainUsd:invalidMonths.has(day.slice(0,7))?null:daily.amount,dailyGainPercent:invalidMonths.has(day.slice(0,7))?null:daily.percent});
  }
  return {portfolio:cash ? portfolioWithCash(observations, cash.legs, currency, await getCashFx(), pensionFundingLegs(cash.sources)) : observations,assets:assetObservations};
}
