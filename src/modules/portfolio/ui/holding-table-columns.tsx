export { DEFAULT_POSITION_COLUMNS } from '../domain/position-column-preferences';
import type { PositionCurrency, PositionMoneyMetrics } from '../domain/holding-currency-metrics';
import {listingVenue} from '@/modules/quotes/domain/listing-venue';
import { englishLabel } from '@/lib/english-labels';
import { typeOf, countryOf, primaryClassOf } from '../presentation/position-filters';
import type { MonthPosition } from '../application/get-month-positions';
import type { HoldingAnalytics } from '../application/get-holdings-analytics';
import { formatCurrency } from '../presentation/portfolio-format';
export type HoldingView='position'|'price'|'performance'|'risk';
export type HoldingColumn={id:string;label:string;format:'money'|'percent'|'number'|'text';get:(p:MonthPosition,m:HoldingAnalytics|undefined)=>number|string|null;description?:string};
const metric=(id:string,label:string,field:keyof HoldingAnalytics,format:HoldingColumn['format']='money',description?:string):HoldingColumn=>({id,label,format,get:(_p,m)=>typeof m?.[field]==='number'||typeof m?.[field]==='string'?m[field] as number|string:null,description});
export const POSITION_COLUMNS:HoldingColumn[]=[
 {id:'exchange',label:'Exchange',format:'text',get:(p,m)=>{
  if(p.assetType==='treasury')return 'Tesouro Direto';
  if(p.assetType==='crypto')return 'Crypto';
  if(['brl-cash','usd-balance','eur-balance'].includes(p.assetType))return 'Cash';
  if(p.assetType==='international-bond')return p.bondFamily==='Sovereign'&&['US','United States'].includes(p.issuerCountry??'')?'US Treasury':null;
  if(p.assetType==='fixed-income')return null;
  return p.quoteSymbol?listingVenue(p.quoteSymbol,m?.exchange)?.exchange??null:null;
 }},
 {id:'productType',label:'Product Type',format:'text',get:p=>typeOf(p)},
 {id:'country',label:'Country',format:'text',get:p=>countryOf(p)},
 {id:'currency',label:'Currency',format:'text',get:p=>p.valueCurrency},
 {id:'assetClass',label:'Asset Class',format:'text',get:p=>englishLabel(primaryClassOf(p))},
 {id:'share',label:'Weight',format:'percent',get:p=>p.share},
 {id:'quantity',label:'Quantity',format:'number',get:p=>p.securityQuantity===null?null:Number(p.securityQuantity)},
 metric('average','Average Price','average'),
 {id:'last',label:'Last Price',format:'money',get:(p,m)=>p.bondAtCost?null:p.liquidated?m?.last??null:p.unitPriceNative??null},
 metric('invested','Invested','invested'),
 {id:'totalBrl',label:'Value',format:'money',get:p=>p.nativeValue},
 metric('unrealized','Unrealized Gain (USD)','unrealized'),metric('unrealizedPercent','Unrealized Gain %','unrealizedPercent','percent'),
 metric('daily','Daily Gain','daily'),metric('dailyPercent','Daily Gain %','dailyPercent','percent'),
 {id:'totalDividends',label:'Total Dividends',format:'money',get:(_p,m)=>m?.positionMoney?.USD.totalDividends??null},
 {id:'commission',label:'Commission',format:'money',get:(_p,m)=>m?.positionMoney?.USD.commission??null},
 metric('totalGain','Total Gain (USD)','totalGain'),metric('totalPercent','Total Gain %','totalPercent','percent','Total gain divided by all recorded investment costs, including closed purchases.'),metric('annualized','Annualized Yield','annualized','percent','XIRR from dated investments and redemptions.'),
 {id:'priceGain',label:'Price Gain',format:'money',get:()=>null,description:'Unrealized gain from asset price changes at purchase exchange rates, before purchase-cost adjustments.'},
 {id:'fxGain',label:'FX Gain',format:'money',get:()=>null,description:'Unrealized gain or loss from exchange rate changes on the units still held. Purchase costs are separate.'},
 {id:'maturityDate',label:'Maturity Date',format:'text',get:p=>p.maturityDate},
];
export const VIEW_COLUMNS:Record<HoldingView,HoldingColumn[]>={
 position:POSITION_COLUMNS,
 price:[{id:'last',label:'Last Price',format:'money',get:(p,m)=>p.bondAtCost?null:m?.last??p.unitPriceNative??null},metric('changePercent','Price Change %','changePercent','percent'),metric('change','Price Change','change'),metric('volume','Volume','volume','number'),metric('averageVolume','Average Volume (10 Days)','averageVolume','number'),metric('marketCap','Market Capitalization','marketCap','money')],
 performance:[['1w','1 Week'],['1m','1 Month'],['3m','3 Months'],['ytd','Year to Date'],['1y','1 Year'],['5y','5 Years'],['all','All Time']].map(([key,label])=>({id:`perf-${key}`,label,format:'percent',get:(_p,m)=>m?.performance[key]??null})),
 risk:[...[1,3,5].map(y=>({id:`beta-${y}`,label:`Beta (${y} ${y===1?"Year":"Years"})`,format:'number' as const,get:(_p:MonthPosition,m:HoldingAnalytics|undefined)=>m?.beta[String(y)]??null,description:`${y} years of completed monthly returns against S&P 500 in the same currency.`})),...[['1d','1 Day'],['1w','1 Week'],['1m','1 Month']].map(([key,label])=>({id:`vol-${key}`,label:`Volatility ${label}`,format:'percent' as const,get:(_p:MonthPosition,m:HoldingAnalytics|undefined)=>m?.volatility[key]??null,description:key==='1d'?'Daily true range divided by the low.':'Average daily high–low range divided by the low, over this period.'}))],
};
export function holdingMetricDescription(column: HoldingColumn, position: MonthPosition, value: number | string | null, analytics?: HoldingAnalytics, benchmarkLabel="S&P 500") {
 if(column.id.startsWith("beta-")) return `${column.id.slice(5)} years of completed monthly returns against ${benchmarkLabel} in the same currency.`;
 if (["daily", "dailyPercent"].includes(column.id) && analytics?.dailyDate) {
  return `Gross accrual on ${new Intl.DateTimeFormat("en-GB", {timeZone:"UTC"}).format(new Date(analytics.dailyDate))}.`;
 }
 if (value === null && position.bondAtCost && ["daily", "dailyPercent", "last", "change", "changePercent", "volume", "averageVolume", "marketCap", "exchange"].includes(column.id)) {
  return "This bond is held at cost and has no market quote.";
 }
 if (value === null && position.fixedIncomeBasis && !position.quoteSymbol && ["daily", "dailyPercent"].includes(column.id)) {
  return "The latest daily accrual could not be reconciled with the recorded balance.";
 }
 if(position.fixedIncomeBasis&&!position.quoteSymbol&&column.id.startsWith("perf-"))return value===null
  ? "Contract terms or official rates do not cover this full period, or it starts before the investment."
  : "Gross contracted accrual in BRL, before taxes and fees. Purchases and withdrawals are excluded; All Time starts at the investment date.";
 if(column.id.startsWith("perf-")&&value!==null)return `Price change in ${position.valueCurrency}, without conversion to the portfolio currency. All Time follows available instrument price history.`;
 if (value === null && position.fixedIncomeBasis && !position.quoteSymbol && (column.id.startsWith("perf-") || column.id.startsWith("vol-") || column.id.startsWith("beta-") || ["last", "change", "changePercent", "volume", "averageVolume", "marketCap", "exchange"].includes(column.id))) {
  return "This instrument accrues at its contracted rate and has no market price series.";
 }
 if (value === null && column.id.startsWith("perf-")) return "Price history is insufficient for this period.";
 if (value === null && column.id.startsWith("vol-")) return "Insufficient pricing observations for this period.";
 if (value === null && ["volume", "averageVolume"].includes(column.id) && !position.quoteSymbol?.startsWith("TD:")) {
  return "The quote source does not provide enough volume observations.";
 }
 const treasury = position.quoteSymbol?.startsWith("TD:");
 if (treasury && column.id.startsWith("vol-")) {
  return column.id === "vol-1d" ? "Absolute change between the last two published redemption prices."
   : "Average absolute change between consecutive published redemption prices over this period.";
 }
 if (treasury && ["volume", "averageVolume", "marketCap"].includes(column.id)) {
  return "Tesouro Direto price history does not provide this exchange-trading metric.";
 }
 if (value === null && column.id === "marketCap" && /^(ETF|ETC|ETN)$/.test(position.productType ?? "")) {
  return "Market capitalization is unavailable for this listing. Fund net assets are a separate metric.";
 }
 if (value === null) {
  if (column.id === "maturityDate") return "No maturity date is recorded for this asset.";
  if (column.id === "exchange") return "The source did not identify a listing exchange.";
  if (column.id === "quantity") return "No security quantity is recorded for this position.";
  if (column.id === "marketCap") return "The source does not provide market capitalization for this valuation date.";
  if (["last", "change", "changePercent", "daily", "dailyPercent"].includes(column.id)) return "Comparable valuation or price observations are unavailable.";
  if (["average", "invested", "unrealized", "unrealizedPercent", "totalGain"].includes(column.id)) return "The recorded cost or valuation could not be established for this metric.";
 }
 if (column.description) return column.description;
 if (["volume", "averageVolume", "marketCap"].includes(column.id) && typeof value === "number") {
  return value.toLocaleString("en-GB", { maximumFractionDigits: 2 });
 }
}
export function holdingCellText(column:HoldingColumn,p:MonthPosition,m:HoldingAnalytics|undefined,locale="en-GB"){const value=holdingDisplayValue(column,p,m);if(value===null)return p.assetType==='pension'||column.format==='text'||column.id==='marketCap'?'—':holdingZeroText(column,p.valueCurrency,locale);if(typeof value==='string'){if(column.id==='maturityDate')return new Intl.DateTimeFormat(locale,{timeZone:'UTC'}).format(new Date(value));return value;}if(column.id==='marketCap'&&Math.abs(value)>=1000)return `${p.valueCurrency} ${compactHoldingNumber(value,locale)}`;if(column.format==='money')return formatCurrency(value,column.id==='unrealized'||column.id==='totalGain'?'USD':p.valueCurrency,['unrealized','daily','totalGain','change'].includes(column.id),2,locale);if(['volume','averageVolume'].includes(column.id)&&Math.abs(value)>=10000)return compactHoldingNumber(value,locale);if(column.format==='percent')return `${value>0&&column.id!=='share'&&!column.id.startsWith('vol-')?'+':''}${value.toLocaleString(locale,{minimumFractionDigits:2,maximumFractionDigits:2})}%`;return (Math.abs(value)<0.005&&column.id.startsWith('beta-')?0:value).toLocaleString(locale,{minimumFractionDigits:column.id.startsWith('beta-')?2:0,maximumFractionDigits:column.id==='quantity'?8:2});}

/** Compact only display text; numeric values remain unchanged for sorting and calculations. */
export function compactHoldingNumber(value:number,locale="en-US"){return new Intl.NumberFormat(locale,{notation:'compact',compactDisplay:'short',maximumFractionDigits:2}).format(value);}

export function holdingDisplayValue(column: HoldingColumn, position: MonthPosition, analytics?: HoldingAnalytics) {
 if(position.assetType==='pension'&&['quantity','average','last'].includes(column.id))return null;
 const value = column.get(position, analytics);
 return typeof value === "number" && (column.format === "money" || column.format === "percent" || column.id.startsWith("beta-"))
  && Math.abs(value) < 0.005 ? 0 : value;
}

const POSITION_MONEY_FIELDS:Record<string,keyof PositionMoneyMetrics>={commission:'commission',totalDividends:'totalDividends',priceGain:'priceGain',fxGain:'fxGain',totalBrl:'value',last:'last',invested:'invested',average:'average',unrealized:'unrealized',unrealizedPercent:'unrealizedPercent',totalGain:'totalGain',totalPercent:'totalPercent',daily:'daily',dailyPercent:'dailyPercent',annualized:'annualized'};
/** Position-only projection: other views retain native market data and their existing semantics. */
export function positionColumns(currency:PositionCurrency,reportingCurrency:"USD"|"EUR"|"BRL"="USD"):HoldingColumn[]{
 return POSITION_COLUMNS.map(column=>{
  const field=POSITION_MONEY_FIELDS[column.id];
  const label=column.label.replace(' (USD)','');
  return {...column,label,description:column.id==='totalPercent'
   ? `Total gain divided by all investment costs, including closed purchases, in ${currency==='USD'?reportingCurrency:'the asset currency'}.`
   : column.description,get:field?(_p,m)=>{
    const value=m?.positionMoney?.[currency]?.[field];
    return typeof value==='number'?value:null;
   }:column.get};
 });
}
export function positionColumnCurrency(mode:PositionCurrency,p:MonthPosition,reportingCurrency:"USD"|"EUR"|"BRL"="USD"){return mode==='USD'?reportingCurrency:p.valueCurrency;}
export function positionCellText(column:HoldingColumn,p:MonthPosition,m:HoldingAnalytics|undefined,mode:PositionCurrency,locale="en-GB"){
 const value=holdingDisplayValue(column,p,m);
 if(value===null)return p.assetType==='pension'||column.format==='text'?'—':holdingZeroText(column,positionColumnCurrency(mode,p,m?.positionMoney?.USD.currency),locale);
 if(column.format==='money'&&typeof value==='number')return formatCurrency(value,positionColumnCurrency(mode,p,m?.positionMoney?.USD.currency),['priceGain','fxGain','unrealized','daily','totalGain'].includes(column.id),2,locale);
 return holdingCellText(column,p,m,locale);
}

/** A requested display placeholder only; missing data stays null for calculations. */
export function holdingZeroText(column:HoldingColumn,currency:"USD"|"EUR"|"BRL",locale="en-GB") {
 if(column.format==='money')return formatCurrency(0,currency,false,2,locale);
 return new Intl.NumberFormat(locale,{minimumFractionDigits:column.format==='percent'?2:0,maximumFractionDigits:column.format==='percent'?2:8}).format(0)+(column.format==='percent'?'%':'');
}
