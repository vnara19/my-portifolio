import type { MonthPosition } from '../application/get-month-positions';
import type { HoldingAnalytics } from '../application/get-holdings-analytics';
import type { PositionMoneyMetrics } from './holding-currency-metrics';
import { englishLabel } from '@/lib/english-labels';

type Cell=string|number|null|undefined;
/** Text is formula-neutralized; numeric negatives remain numbers. RFC 4180 with UTF-8 BOM. */
export function csvCell(value:Cell):string {
 if(value===null||value===undefined||typeof value==='number'&&!Number.isFinite(value))return '""';
 let text=String(value);
 if(typeof value==='string'&&/^[\s\uFEFF]*[=+\-@]/u.test(text))text="'"+text;
 return `"${text.replaceAll('"','""')}"`;
}
const moneyFields=[['Value','value'],['Last Price','last'],['Average Price','average'],['Cost Basis','invested'],['Unrealized Gain','unrealized'],['Unrealized Gain %','unrealizedPercent'],['Total Gain','totalGain'],['Total Gain %','totalPercent'],['Daily Gain','daily'],['Daily Gain %','dailyPercent'],['Annualized Yield %','annualized']] as const;
export const POSITIONS_CSV_HEADERS=[
 'Date','Account','Asset','Symbol','Product Type','Asset Class','Market','Exchange','Status','First Purchase Date','Maturity Date','Quantity','Allocation %','Asset Currency','Reporting Currency',
 ...moneyFields.map(([name])=>`Asset ${name}`),...moneyFields.map(([name])=>`Reporting ${name}`),
 'Daily Gain Date','Price Change','Price Change %','Volume','Average Volume','Market Capitalization',
 ...['1w','1m','3m','ytd','1y','5y','all'].map(period=>`Asset Price Return ${period.toUpperCase()} %`),
 ...['1','3','5'].map(years=>`Asset Beta ${years}Y`),...['1d','1w','1m'].map(period=>`Asset Volatility ${period.toUpperCase()} %`),
 'Strategy','Allocations','Valuation Date','Income Calculated Through',
];
export type PositionExport={position:MonthPosition;analytics?:HoldingAnalytics;firstPurchase?:string|null;accountName?:string};
/** Export existing audited position figures, never recalculate currency gains in the serializer. */
export function positionsCsv(rows:PositionExport[],asOf:string,currency:PositionMoneyMetrics['currency']){
 const values=(metrics:PositionMoneyMetrics|undefined)=>moneyFields.map(([,key])=>metrics?.[key]);
 const records=rows.map(({position:p,analytics:a,firstPurchase,accountName})=>{
  const native=a?.positionMoney?.native,reporting=a?.positionMoney?.USD;
  if(reporting&&reporting.currency!==currency)throw new Error('Reporting currency mismatch');
  if(native&&native.currency!==p.valueCurrency)throw new Error('Asset currency mismatch');
  return [asOf,accountName,p.assetName,p.ticker??p.quoteSymbol,p.productType,
   [...new Set(p.allocations.map(item=>englishLabel(item.assetClass)))].join(' / '),p.market,a?.exchange,p.liquidated?'Closed':'Open',firstPurchase??p.appliedOn,p.maturityDate,
   p.securityQuantity??p.quantityText,p.share,p.valueCurrency,currency,...values(native),...values(reporting),
   reporting?.dailyDate??a?.dailyDate,a?.change,a?.changePercent,a?.volume,a?.averageVolume,a?.marketCap,
   ...['1w','1m','3m','ytd','1y','5y','all'].map(period=>a?.performance[period]),
   ...['1','3','5'].map(years=>a?.beta[years]),...['1d','1w','1m'].map(period=>a?.volatility[period]),p.strategy,
   p.allocations.map(item=>`${englishLabel(item.assetClass)} / ${englishLabel(item.subclass)} / ${englishLabel(item.duration)} (${item.weight}%)`).join('; '),
   p.bondValuationDate,p.incomeCalculatedThrough,
  ] satisfies Cell[];
 });
 return '\uFEFF'+[POSITIONS_CSV_HEADERS,...records].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
