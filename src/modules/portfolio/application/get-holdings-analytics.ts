import {listingVenue} from '@/modules/quotes/domain/listing-venue';
import { getPortfolioBenchmark } from "@/modules/quotes/application/portfolio-benchmark";
import { getOverviewBenchmark } from "./get-overview-benchmark";
import { readInternationalBond } from "../domain/international-bond";
import { treasuryMarketValue, treasuryDistributionDates, treasuryCouponAmount, treasuryDailyWindowCovered } from "../domain/us-treasury-market";
import { isCashKind } from "../domain/asset-kinds";
import { reportingFlowsComplete } from "../domain/reporting-flows-complete";
import { Prisma } from "@/generated/prisma/client";
import type { ReportingCurrency } from "../domain/reporting-preference";
import { datedObservationLookup } from "../domain/dated-observation-lookup";
import { fixedIncomeBalanceHistory } from "../domain/fixed-income-balance-history";
import { holdingCurrencyMetrics, holdingObservationFlows, type PositionMoneyMetrics, type HoldingFlow } from "../domain/holding-currency-metrics";
import { fixedIncomePerformance } from "../domain/fixed-income-performance";
import { fixedIncomeDailyGain } from "../domain/fixed-income-daily-gain";
import { indexerOfSubclass } from "../domain/fixed-income-policy";
import { isAutomaticAccrualNote } from "@/lib/transaction-notes";
import { readTreasuryBook } from "@/modules/quotes/infrastructure/treasury";
import { unstable_cache } from "next/cache";
import { getUserDb } from "@/lib/user-db";
import { getPortfolioGains } from "./get-portfolio-gains";
import { fetchCoinGeckoMarketCap, resolveCoinGeckoCoin } from "@/modules/quotes/infrastructure/coingecko";
import { getPublicListingHistory, type Listing } from '@/modules/quotes/application/public-listing-history';
import { portfolioGains } from '../domain/portfolio-gains';
import { timeWeightedReturns, type TwrObservation } from '../domain/time-weighted-return';
import { xirr } from '../domain/overview-performance-metrics';
import { allTimePriceChange, holdingMarketMetrics, type HoldingMarketMetrics, type MarketPoint } from '../domain/holding-market-metrics';
import { getMonthPositions, type MonthPositions } from './get-month-positions';
import type { PortfolioLedger } from './get-portfolio-ledger';
export type HoldingAnalytics=HoldingMarketMetrics&{invested:number|null;average:number|null;unrealized:number|null;unrealizedPercent:number|null;daily:number|null;dailyPercent:number|null;dailyDate?:string;totalGain:number|null;totalPercent:number|null;annualized:number|null;positionMoney?:{USD:PositionMoneyMetrics;native:PositionMoneyMetrics}};
const capCache=new Map<string,{until:number;value:Promise<number|null>}>();
function cryptoCap(symbol:string,currency:"USD"|"EUR"|"BRL"){const key=`${symbol}:${currency}`,cached=capCache.get(key);if(cached&&cached.until>Date.now())return cached.value;const value=resolveCoinGeckoCoin(symbol).then(coin=>coin?fetchCoinGeckoMarketCap(coin.id,currency):null).catch(()=>null);if(capCache.size>100)capCache.delete(capCache.keys().next().value!);capCache.set(key,{until:Date.now()+300000,value});return value;}
// Cache only public security origins, without portfolio identifiers or private balances.
async function loadTreasuryOrigins(): Promise<Record<string, MarketPoint>> {
 const book = await readTreasuryBook();
 return Object.fromEntries([...book.series.values()].flatMap(series => series.points[0] ? [[series.symbol, series.points[0]]] : []));
}
const cachedTreasuryOrigins = unstable_cache(loadTreasuryOrigins, ["public-treasury-origins-v1"], { revalidate: 3600 });
async function readTreasuryOrigins(): Promise<Record<string, MarketPoint> | null> {
 let timer: ReturnType<typeof setTimeout> | undefined;
 try {
  const load = process.env.NEXT_RUNTIME ? cachedTreasuryOrigins() : loadTreasuryOrigins();
  return await Promise.race([
   load.catch(() => null),
   new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 8_000); }),
  ]);
 } finally {
  clearTimeout(timer);
 }
}
/** Read-only enrichment. Public requests contain listing symbols only, never balances or trades. */
export async function getHoldingsAnalytics(month:MonthPositions,ledger:PortfolioLedger|null,currency:ReportingCurrency="USD", listingReader:typeof getPublicListingHistory=getPublicListingHistory,options:{dailyOnly?:boolean}={}){
 const asOf=month.referenceDay;
 const treasuryDb=month.positions.some(p=>p.assetType==='international-bond'&&!p.bondAtCost)?await getUserDb():null;
 const usContracts=new Map((treasuryDb?await treasuryDb.asset.findMany({where:{id:{in:month.positions.filter(p=>p.assetType==='international-bond').map(p=>p.assetId)}},select:{id:true,fixedIncomeContract:true}}):[]).flatMap(a=>{const b=readInternationalBond(a.fixedIncomeContract);return b?.treasuryMarket?[[a.id,b] as const]:[];}));
 const symbolFor=(p:MonthPositions["positions"][number])=>p.assetType==='crypto'?`${(p.ticker??p.quoteSymbol??'').replace(/(?:-?USD|-?EUR|-?BRL)$/,'')}-${p.valueCurrency}`:p.quoteSymbol;
 const positions=[...month.positions];
 if(ledger&&!options.dailyOnly){
  const current=new Set(positions.map(p=>`${p.accountId}:${p.assetId}`));
  const groups=new Map<string,typeof ledger.originals>();
  for(const t of ledger.originals.filter(t=>t.occurredOn<=asOf)){const id=`${t.accountId}:${t.assetId}`;groups.set(id,[...(groups.get(id)??[]),t]);}
  const missing=[...groups].filter(([id,entries])=>!current.has(id)&&entries.some(t=>t.kind==='WITHDRAWAL')&&Math.abs(entries.reduce((q,t)=>q+(t.kind==='WITHDRAWAL'?-1:1)*t.quantity,0))<1e-8);
  const dates=[...new Set(missing.map(([,entries])=>entries.map(t=>t.month).sort().at(-1)!))];
  for(const date of dates){const old=await getMonthPositions(new Date(`${date}-01T00:00:00Z`));for(const [id] of missing){const p=old?.positions.find(p=>`${p.accountId}:${p.assetId}`===id);if(p&&!positions.some(row=>row.accountId===p.accountId&&row.assetId===p.assetId))positions.push({...p,historicalSold:true,liquidated:true,quantity:0,quantityText:'0',securityQuantity:p.securityQuantity===null?null:'0',nativeValue:0,totalBrl:0,totalUsd:0,share:0});}}
 }
 const referenceRate = currency === "BRL" ? 1 : currency === "EUR" ? month.eurRate ?? null : month.usdRate;
 const referenceValue = (p:MonthPositions["positions"][number]) => referenceRate && referenceRate > 0 ? p.totalBrl/referenceRate : null;
 const reportingGains = getPortfolioGains(month.referenceDate, referenceRate, currency, undefined, positions);
 const accrualPositions = positions.filter(p => p.autoIncome && p.fixedIncomeBasis && p.appliedOn &&
  p.incomeCalculatedThrough && !p.incomeCalculationError && !p.liquidated);
 const accrualRates = (async () => {
  if (!accrualPositions.length) return { rates: [], ipcaRates: [], verifiedCoverage: [] };
  const db = await getUserDb();
  if (!db) return { rates: [], ipcaRates: [], verifiedCoverage: [] };
  const earliest = accrualPositions.map(p => p.appliedOn!).sort()[0];
  const [rates, coverage] = await Promise.all([
   db.rateObservation.findMany({
    where: { indexer: { in: ["CDI", "IPCA"] }, date: { gte: new Date(earliest.slice(0, 7) + "-01"), lte: new Date(asOf) } },
    select: { indexer: true, date: true, dailyPercent: true },
   }),
   db.rateCoverage.findMany({ where: { indexer: "CDI" }, select: { fromDate: true, throughDate: true } }),
  ]);
  const key = (date: Date) => date.toISOString().slice(0, 10);
  const series = (indexer: string) => rates.filter(r => r.indexer === indexer)
   .map(r => ({ date: key(r.date), dailyPercent: r.dailyPercent.toString() }));
  return { rates: series("CDI"), ipcaRates: series("IPCA"),
   verifiedCoverage: coverage.map(w => ({ from: key(w.fromDate), through: key(w.throughDate) })) };
 })();
 const treasurySymbols = [...new Set(positions.flatMap(p =>
  p.quoteSymbol?.startsWith("TD:") ? [p.quoteSymbol] : [],
 ))];
 const treasuryOrigins = treasurySymbols.length && !options.dailyOnly ? readTreasuryOrigins() : null;
 const treasuryHistory = new Map<string, MarketPoint[]>();
 const db = treasurySymbols.length ? await getUserDb() : null;
 const treasuryFilter = { symbol: { in: treasurySymbols }, baseCurrency: "BRL", instrumentType: "TESOURO" };
 const [treasuryQuotes, latestTreasuryQuotes] = db ? await Promise.all([
  db.dailyQuote.findMany({
   where: { ...treasuryFilter, quoteDate: { lte: new Date(asOf) } },
   orderBy: { quoteDate: "asc" },
   select: { symbol: true, quoteDate: true, valueBrl: true },
  }),
  month.isCurrent ? db.marketQuote.findMany({
   where: { ...treasuryFilter, referenceDate: month.referenceDate, carriedFrom: null, quoteDate: { lte: new Date(asOf) } },
   select: { symbol: true, quoteDate: true, valueBrl: true },
  }) : [],
 ]) : [[], []];
 for (const quote of [...treasuryQuotes, ...latestTreasuryQuotes]) {
  const points = treasuryHistory.get(quote.symbol) ?? [];
  const value = quote.valueBrl.toNumber();
  if (!quote.quoteDate || value <= 0) continue;
  const day = quote.quoteDate.toISOString().slice(0, 10);
  const existing = points.findIndex(point => point.day === day);
  if (existing === -1) points.push({ day, value });
  else points[existing] = { day, value };
  treasuryHistory.set(quote.symbol, points);
 }
 for (const points of treasuryHistory.values()) points.sort((a, b) => a.day.localeCompare(b.day));
 const symbols=[...new Set(positions.flatMap(p=>p.quoteSymbol&&p.assetType!=="pension"&&!isCashKind(p.assetType)&&!p.quoteSymbol.startsWith("TD:")?[symbolFor(p)!]:[]))];
 const results=new Map<string,Listing|null>();
 const publicSymbols = [...new Set([...symbols])];
 for (let index = 0; index < publicSymbols.length; index += 4) {
  await Promise.all(publicSymbols.slice(index, index + 4).map(async symbol => {
   results.set(symbol, await listingReader(symbol));
  }));
 }
 const benchmark=options.dailyOnly?null:await getPortfolioBenchmark();
 const benchmarkByCurrency=new Map(await Promise.all((["USD","EUR","BRL"] as const).filter(code=>benchmark!==null&&positions.some(p=>p.valueCurrency===code)).map(async code=>[code,(await getOverviewBenchmark(benchmark!,benchmark!.points[0]?.day,asOf,code)).points] as const)));
 const treasuryBook = await treasuryOrigins;
 const rateAt=(rows:MarketPoint[],day:string)=>{let lo=0,hi=rows.length-1,index=-1;while(lo<=hi){const mid=(lo+hi)>>>1;if(rows[mid].day<=day){index=mid;lo=mid+1;}else hi=mid-1;}const p=rows[index];return p&&Date.parse(day)-Date.parse(p.day)<=7*86400000?p.value:null;};
 const [{ holdingCompositions, nativeHoldingCompositions, byHolding, byHoldingNative, remainingCosts, nativeRemainingCosts, fundedCosts, nativeFundedCosts, recordedTotals, nativeRecordedTotals, fxHistory, reportingMovements }, accrualInputs] = await Promise.all([reportingGains, accrualRates]);
 const fxLookups = {USD:datedObservationLookup(fxHistory.filter(p=>p.currency==="USD")),BRL:datedObservationLookup(fxHistory.filter(p=>p.currency==="BRL")),EUR:datedObservationLookup(fxHistory.filter(p=>p.currency==="EUR"))};
 const data:Record<string,HoldingAnalytics>={};
 for(const p of positions){
  const source=p.quoteSymbol?results.get(symbolFor(p)!):null;
  const usBond=usContracts.get(p.assetId);
  const treasury = p.quoteSymbol?.startsWith("TD:") ?? false;
  const cash = isCashKind(p.assetType);
  const history:MarketPoint[] = usBond ? usBond.treasuryMarket!.observations.filter(point=>point.date<=asOf).map(point=>({day:point.date,value:treasuryMarketValue(usBond,point.date,'1').total.toNumber()})) : cash
   ? [...new Set([...fxHistory.map(point=>point.day),asOf])].filter(day=>day<=asOf).sort().map(day=>({day,value:1}))
   : treasury && p.valueCurrency === "BRL"
   ? treasuryHistory.get(p.quoteSymbol!) ?? []
   : source?.currency===p.valueCurrency?source.points.filter(point=>point.day<=asOf):[];
  // Public market comparisons must not mix a manual portfolio valuation into provider history.
  const marketHistory=history.map(point=>({...point}));
  // Reuse the app's current native quote, so price changes and held value share one terminal price.
  if(!usBond&&!cash&&!treasury&&!p.liquidated&&p.unitPriceNative!=null&&history.length){const index=history.length-1;history[index]={...history[index],value:p.unitPriceNative};}
  const nativeBenchmark=benchmarkByCurrency.get(p.valueCurrency as ReportingCurrency)??[];
  const market=holdingMarketMetrics(marketHistory,asOf,nativeBenchmark,treasury || usBond ? "close" : "range");
  if(usBond){
    let index=1;
    const totalReturn=history.map((point,i)=>{
      if(i){const paid=treasuryDistributionDates(usBond,point.day).filter(day=>day>history[i-1].day).reduce((sum,day)=>sum+treasuryCouponAmount(usBond,'1',day).toNumber(),0);index*=(point.value+paid)/history[i-1].value;}
      return {day:point.day,value:index};
    });
    const risk=holdingMarketMetrics(totalReturn,asOf,nativeBenchmark,'close');
    market.beta=risk.beta;
    market.volatility=Object.fromEntries(([['1d',1],['1w',7],['1m',30]] as const).map(([key,days])=>[key,treasuryDailyWindowCovered(history,days)?risk.volatility[key]:null]));
  }
  if (treasury) {
   const firstQuote = treasuryBook?.[p.quoteSymbol!];
   market.performance.all = allTimePriceChange(firstQuote, history.at(-1), market.last);
  } else if (!usBond&&!source?.allTimeAvailable) {
   market.performance.all = null;
  }
  market.exchange=p.quoteSymbol?listingVenue(p.quoteSymbol,source?.exchange)?.exchange??null:null;
  market.marketCap=month.isCurrent&&source?.currency===p.valueCurrency?source.marketCap??null:null;
  if(!options.dailyOnly&&month.isCurrent&&p.assetType==='crypto'&&market.marketCap===null&&p.ticker)market.marketCap=await cryptoCap(p.ticker,p.valueCurrency);
  // Native cost and income use the same recorded transaction amounts as the existing asset pages.
  const entries=(ledger?.editEntries??[]).filter(t=>t.accountId===p.accountId&&t.assetId===p.assetId&&t.occurredOn<=asOf).sort((a,b)=>a.occurredOn.localeCompare(b.occurredOn));
  const valid=entries.length>0&&entries.every(t=>!t.moneyUnavailable&&!t.transferId);
  const gains=valid?portfolioGains(entries.map(t=>({holding:p.id,kind:t.kind,quantity:t.quantity,amountBrl:t.amountBrl,usdRate:1,transferId:t.transferId,feeBrl:t.kind==='CONTRIBUTION'?Number(/commission (?:USD|EUR|BRL) (\d+(?:\.\d+)?);/.exec(t.note??'')?.[1]??0):0})),p.liquidated?[]:[{holding:p.id,quantity:p.quantity,valueUsd:p.nativeValue}]):null;
  const invested=gains?.unrealizedUsd!=null&&p.nativeValue!==null?p.nativeValue-gains.unrealizedUsd:null;
  const lastDay=history.at(-1)?.day,previous=history.filter(t=>lastDay&&t.day<lastDay).at(-1);
  const same=entries.filter(t=>t.occurredOn===lastDay);
  const treasuryDailyAvailable = (!usBond || (previous!==undefined && lastDay!==undefined && Date.parse(lastDay)-Date.parse(previous.day)<=5*86400000)) && (!treasury || (
   market.last !== null && market.last === p.unitPriceNative &&
   lastDay !== undefined && entries.every(entry => entry.occurredOn <= lastDay) &&
   previous !== undefined && entries.every(entry => entry.occurredOn <= previous.day || entry.occurredOn === lastDay)
  ));
  const todayUnits=same.reduce((q,t)=>q+(t.kind==='WITHDRAWAL'?-t.quantity:t.quantity),0);
  const todayFlow=same.reduce((q,t)=>q+(t.kind==='WITHDRAWAL'?-t.amountBrl:t.kind==='INCOME'?0:t.amountBrl),0);
  const daily=treasuryDailyAvailable&&valid&&gains?.unrealizedUsd!=null&&!p.liquidated&&previous&&p.nativeValue!==null?p.nativeValue-(p.quantity-todayUnits)*previous.value-todayFlow+same.filter(t=>t.kind==='INCOME'&&t.quantity===0).reduce((s,t)=>s+t.amountBrl,0):null;
  const dailyBase=previous?(p.quantity-todayUnits)*previous.value+same.filter(t=>t.kind==='CONTRIBUTION').reduce((s,t)=>s+t.amountBrl,0):0;
  const flows=entries.filter(t=>t.kind!=='INCOME'||t.quantity===0).map(t=>({day:t.occurredOn,amount:t.kind==='WITHDRAWAL'||t.kind==='INCOME'?t.amountBrl:-t.amountBrl}));
  const observations:TwrObservation[]=[];let quantity=0,index=0;
  const days=[...new Set([...history.map(t=>t.day),...entries.map(t=>t.occurredOn)])].filter(day=>day>=entries[0]?.occurredOn&&day<=asOf).sort();
  for(const day of days){let inflow=0,outflow=0;while(index<entries.length&&entries[index].occurredOn<=day){const t=entries[index++];quantity+=(t.kind==='WITHDRAWAL'?-1:1)*t.quantity;if(t.kind==='CONTRIBUTION'||t.kind==='OPENING')inflow+=t.amountBrl;else if(t.kind==='WITHDRAWAL'||t.kind==='INCOME'&&t.quantity===0)outflow+=t.amountBrl;}const price=rateAt(history,day);observations.push({day,value:Math.abs(quantity)<1e-8?0:price===null?null:quantity*price,flow:inflow-outflow,inflow,outflow});}
  const accrualEntries = entries.filter(t => !t.automatic && !isAutomaticAccrualNote(t.note));
  const parts = p.allocations.flatMap(a => {
   const indexer = indexerOfSubclass(a.subclass);
   return indexer && a.ratePercent != null ? [{ indexer, weight: String(a.weight), ratePercent: String(a.ratePercent) }] : [];
  });
  if(accrualPositions.includes(p)&&p.valueCurrency==="BRL"&&parts.length===p.allocations.length){
   market.performance=fixedIncomePerformance({...accrualInputs,startDate:p.appliedOn!,maturityDate:p.maturityDate,annualBasis:p.fixedIncomeBasis!,parts},asOf);
  }
  const accrual = accrualPositions.includes(p) && p.valueCurrency === "BRL" && p.nativeValue !== null &&
   accrualEntries.length > 0 && accrualEntries.every(t => !t.moneyUnavailable && !t.transferId) &&
   parts.length === p.allocations.length
   ? fixedIncomeDailyGain({
    ...accrualInputs, startDate: p.appliedOn!, maturityDate: p.maturityDate, annualBasis: p.fixedIncomeBasis, parts,
    movements: accrualEntries.map(t => ({ date: t.occurredOn, kind: t.kind, amount: String(t.amountBrl) })),
   }, p.incomeCalculatedThrough!, asOf, p.nativeValue)
   : null;
  const units = Number(p.securityQuantity ?? p.quantity);
  const reporting = byHolding.get(`${p.accountId}:${p.assetId}`);
  const nativeReporting = byHoldingNative.get(`${p.accountId}:${p.assetId}`);
  const nativeFlows:HoldingFlow[] = entries.map(t=>({day:t.occurredOn,kind:t.kind,quantity:t.quantity,amount:t.moneyUnavailable?null:t.amountBrl}));
  const usdFlows:HoldingFlow[] = reportingMovements.filter(t=>t.holding===`${p.accountId}:${p.assetId}` && t.day!<=asOf).map(t=>({day:t.day!,kind:t.kind,quantity:Number(t.quantity),amount:t.usdRate!==null&&Number(t.usdRate)>0?new Prisma.Decimal(t.amountBrl).div(t.usdRate).toNumber():null}));
  const fxAt = (day:string) => p.valueCurrency===currency?1:fxLookups[p.valueCurrency](day)?.usdPerUnit??null;
  let replayTerminal:number|null=null;
  let nativeObservations:TwrObservation[] = observations.map(point=>({...point,...holdingObservationFlows(point.day,nativeFlows)}));
  if(accrualPositions.includes(p)&&p.valueCurrency==="BRL"&&parts.length===p.allocations.length&&accrualEntries.length){
   const balances=fixedIncomeBalanceHistory({...accrualInputs,startDate:p.appliedOn!,openingBalance:"0",
    asOf:new Date(Date.parse(asOf)+86400000).toISOString().slice(0,10),maturityDate:p.maturityDate,annualBasis:p.fixedIncomeBasis!,parts,
    movements:accrualEntries.map(t=>({date:t.occurredOn,kind:t.kind,amount:String(t.amountBrl)}))},p.incomeCalculatedThrough!);
   const terminal=balances?.get(asOf);
   if(terminal!=null&&p.nativeValue!==null&&Math.abs(terminal-p.nativeValue)<=0.01){
    replayTerminal=terminal;
    nativeObservations=[...balances!].filter(([day])=>day<=asOf).sort(([a],[b])=>a.localeCompare(b))
     .map(([day,value])=>({day,value,...holdingObservationFlows(day,nativeFlows)}));
   }
  }
  if(nativeObservations.length && nativeObservations.at(-1)!.day<asOf){
   nativeObservations.push({day:asOf,value:p.nativeValue,...holdingObservationFlows(asOf,nativeFlows)});
  }else if(nativeObservations.length){nativeObservations[nativeObservations.length-1]={...nativeObservations.at(-1)!,value:p.nativeValue};}
  const usdObservations=nativeObservations.map(point=>{
   const fx=fxAt(point.day);
   return {...point,value:point.day===asOf?referenceValue(p):point.value!==null&&fx!==null?point.value*fx:null,...holdingObservationFlows(point.day,usdFlows)};
  });
  const usdLast = p.bondAtCost?null:p.liquidated?(market.last!==null&&fxAt(asOf)!==null?market.last*fxAt(asOf)!:null):p.unitPriceBrl!=null&&referenceRate? p.unitPriceBrl/referenceRate*(usBond?.faceValuePerBond?Number(usBond.faceValuePerBond):1)
   :market.last!==null&&fxAt(asOf)!==null?market.last*fxAt(asOf)!:null;
  const contractDaily = accrual?.amount != null;
  const dailyStartDay = contractDaily ? nativeObservations.filter(point=>point.day<p.incomeCalculatedThrough!).at(-1)?.day : previous?.day;
  const quantitySinceStart = dailyStartDay ? entries.filter(t=>t.occurredOn>dailyStartDay).reduce((sum,t)=>sum+(t.kind==='WITHDRAWAL'?-t.quantity:t.quantity),0) : 0;
  const dailyStartValue = contractDaily ? nativeObservations.find(point=>point.day===dailyStartDay)?.value??null
   : treasuryDailyAvailable&&previous ? (p.quantity-quantitySinceStart)*previous.value : null;
  const dailySeries = (target:'native'|'USD') => {
   if(p.liquidated||!dailyStartDay||dailyStartValue===null)return [];
   const flows=target==='USD'?usdFlows:nativeFlows;
   const intervalFlows=flows.filter(flow=>flow.day>dailyStartDay&&flow.day<=asOf).map(flow=>({...flow,day:asOf}));
   const rate=target==='native'?1:fxAt(dailyStartDay);
   return [{day:dailyStartDay,value:rate===null?null:dailyStartValue*rate,flow:0,inflow:0,outflow:0},
    {day:asOf,value:target==='native'?(replayTerminal??p.nativeValue):referenceValue(p),...holdingObservationFlows(asOf,intervalFlows)}];
  };
  const positionMoney={
   native:{...nativeRecordedTotals.get(`${p.accountId}:${p.assetId}`),priceGain:nativeHoldingCompositions.get(`${p.accountId}:${p.assetId}`)?.priceUsd??null,fxGain:nativeHoldingCompositions.get(`${p.accountId}:${p.assetId}`)?.fxUsd??null,...holdingCurrencyMetrics({currency:p.valueCurrency,value:p.nativeValue,last:p.bondAtCost?null:p.liquidated?market.last:p.unitPriceNative??null,
    units:p.securityQuantity===null?null:units,funded:nativeFundedCosts.get(`${p.accountId}:${p.assetId}`),cost:nativeRemainingCosts.get(`${p.accountId}:${p.assetId}`),gains:nativeReporting,observations:nativeObservations,dailyObservations:dailySeries("native"),flows:nativeFlows,asOf,complete:valid})},
   USD:{...recordedTotals.get(`${p.accountId}:${p.assetId}`),priceGain:holdingCompositions.get(`${p.accountId}:${p.assetId}`)?.priceUsd??null,fxGain:holdingCompositions.get(`${p.accountId}:${p.assetId}`)?.fxUsd??null,...holdingCurrencyMetrics({currency,value:referenceValue(p),last:usdLast,units:p.securityQuantity===null?null:units,
    funded:fundedCosts.get(`${p.accountId}:${p.assetId}`),cost:remainingCosts.get(`${p.accountId}:${p.assetId}`),gains:reporting,observations:usdObservations,dailyObservations:dailySeries("USD"),flows:usdFlows,asOf,complete:valid&&reportingFlowsComplete(entries,usdFlows)})},
  };
  if(p.valueCurrency===currency)positionMoney.native=positionMoney.USD;
  if(usBond?.faceValuePerBond){const face=Number(usBond.faceValuePerBond);market.last=market.last===null?null:market.last*face;market.change=market.change===null?null:market.change*face;}
  data[p.id]={...market,positionMoney,invested,average:invested!==null&&units>0&&p.securityQuantity!==null?invested/units:null,unrealized:reporting?.unrealizedUsd??null,unrealizedPercent:reporting?.unrealizedPercent??null,daily:accrual?.amount??daily,dailyPercent:accrual?.percent??(daily!==null&&dailyBase>0?daily/dailyBase*100:null),dailyDate:accrual?.amount!=null?p.incomeCalculatedThrough!:undefined,totalGain:reporting?.totalUsd??null,totalPercent:valid&&gains?.unrealizedUsd!=null&&history.length?timeWeightedReturns(observations).at(-1)?.percent??null:null,annualized:valid&&gains?.unrealizedUsd!=null&&p.nativeValue!==null?xirr([...flows,{day:asOf,amount:p.nativeValue}]):null};
 }
 return {positions,data};
}
